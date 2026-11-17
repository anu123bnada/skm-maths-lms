-- Student onboarding, batches, enrolment review, access expiry and enrolment history.
--
-- Earlier migrations are not edited. Everything here is additive, except:
--   * two column-guard triggers are recreated with more protected columns
--   * the students insert policy is tightened (consent, grade and batch now required)
--   * the direct enrolment insert policy is replaced by the request_enrollment() RPC
--   * private.student_is_enrolled() now also honours access expiry
--
-- NOTE ON GRANTS: Supabase grants new tables and functions to anon/authenticated by
-- default. Every object created here revokes those and grants explicitly.

-- ---------------------------------------------------------------------------
-- 1. profiles.email — copied from auth.users so staff can contact students
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column email text check (email is null or char_length(email) <= 254);

update public.profiles p set email = u.email from auth.users u where u.id = p.id;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120),
    left(new.email, 254)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Email comes from the sign-in provider; users cannot change it through the API.
drop trigger profiles_protect_columns on public.profiles;
create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function private.protect_columns('admin', 'role', 'is_active', 'email');

-- ---------------------------------------------------------------------------
-- 2. students: batch (academic year) and consent record
-- ---------------------------------------------------------------------------
alter table public.students
  add column academic_year_id uuid references public.academic_years (id) on delete set null,
  add column privacy_version text check (char_length(privacy_version) <= 40),
  add column privacy_accepted_at timestamptz,
  add column guardian_consent_at timestamptz,
  add column onboarded_at timestamptz;

create index students_academic_year_idx on public.students (academic_year_id);

comment on column public.students.academic_year_id is
  'The student''s batch. Grade + academic year identify a batch, e.g. Grade 10 / 2027.';
comment on column public.students.guardian_consent_at is
  'When the student confirmed a parent or guardian agreed to registration (all Grade 6-11 students are minors).';

-- After registration, grade, batch and the consent record are managed by staff only.
drop trigger students_protect_columns on public.students;
create trigger students_protect_columns
  before update on public.students
  for each row execute function private.protect_columns(
    'staff', 'admission_no', 'status', 'grade_id', 'academic_year_id',
    'privacy_version', 'privacy_accepted_at', 'guardian_consent_at', 'onboarded_at');

-- A student row can only be created together with the consent record.
drop policy students_insert_own on public.students;
create policy students_insert_own on public.students
  for insert to authenticated
  with check (
    id = (select auth.uid())
    and status = 'pending'
    and admission_no is null
    and grade_id is not null
    and academic_year_id is not null
    and privacy_version is not null
    and privacy_accepted_at is not null
    and guardian_consent_at is not null
  );

-- ---------------------------------------------------------------------------
-- 3. Onboarding RPC. SECURITY INVOKER: it runs with the caller's RLS rights, but
--    the profile update, student row and guardian are written in one transaction.
-- ---------------------------------------------------------------------------
create function public.complete_student_onboarding(
  p_full_name text,
  p_phone text,
  p_whatsapp text,
  p_grade_id uuid,
  p_academic_year_id uuid,
  p_school text,
  p_district text,
  p_guardian_name text,
  p_guardian_relationship text,
  p_guardian_phone text,
  p_guardian_email text,
  p_privacy_version text,
  p_privacy_accepted boolean,
  p_guardian_consent boolean
)
returns public.students
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_student public.students%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if private.current_app_role() is distinct from 'student' then
    raise exception 'only student accounts can register' using errcode = '42501';
  end if;
  if exists (select 1 from public.students where id = v_uid) then
    raise exception 'registration already completed' using errcode = 'P0001';
  end if;
  if not coalesce(p_privacy_accepted, false) or not coalesce(p_guardian_consent, false) then
    raise exception 'privacy notice and guardian consent must both be accepted' using errcode = '22023';
  end if;
  if coalesce(btrim(p_full_name), '') = '' or coalesce(btrim(p_guardian_name), '') = '' then
    raise exception 'names are required' using errcode = '22023';
  end if;

  update public.profiles
    set full_name = left(btrim(p_full_name), 120), phone = p_phone
    where id = v_uid;

  insert into public.students (
    id, grade_id, academic_year_id, school, district, whatsapp_phone,
    privacy_version, privacy_accepted_at, guardian_consent_at, onboarded_at
  )
  values (
    v_uid, p_grade_id, p_academic_year_id, nullif(btrim(p_school), ''), nullif(btrim(p_district), ''),
    nullif(p_whatsapp, ''), p_privacy_version, now(), now(), now()
  )
  returning * into v_student;

  insert into public.guardians (student_id, full_name, relationship, phone, email, is_primary)
  values (v_uid, left(btrim(p_guardian_name), 120), coalesce(nullif(btrim(p_guardian_relationship), ''), 'parent'),
          p_guardian_phone, nullif(p_guardian_email, ''), true);

  return v_student;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Enrolments: review metadata, request note and access expiry
-- ---------------------------------------------------------------------------
alter table public.enrollments
  add column access_expires_on date,
  add column request_note text check (char_length(request_note) <= 500),
  add column reviewed_by uuid references public.profiles (id) on delete set null,
  add column reviewed_at timestamptz,
  add column review_note text check (char_length(review_note) <= 500),
  add constraint enrollments_expiry_after_start
    check (access_expires_on is null or access_expires_on >= enrolled_on);

create index enrollments_reviewed_by_idx on public.enrollments (reviewed_by);

-- Students may only cancel their own pending request; nothing else on the row.
create trigger enrollments_protect_columns
  before update on public.enrollments
  for each row execute function private.protect_columns(
    'staff', 'student_id', 'class_id', 'enrolled_on', 'ended_on', 'access_expires_on',
    'request_note', 'reviewed_by', 'reviewed_at', 'review_note');

create policy enrollments_cancel_own_request on public.enrollments
  for update to authenticated
  using (student_id = (select auth.uid()) and status = 'pending')
  with check (student_id = (select auth.uid()) and status = 'cancelled');

-- Requests go through request_enrollment() so eligibility is checked in one place.
drop policy enrollments_insert_own on public.enrollments;

create function public.request_enrollment(p_class_id uuid, p_note text default null)
returns public.enrollments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_student_status public.student_status;
  v_existing public.enrollments%rowtype;
  v_result public.enrollments%rowtype;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select status into v_student_status from public.students where id = v_uid;
  if not found then
    raise exception 'complete registration first' using errcode = 'P0002';
  end if;
  if v_student_status not in ('pending', 'active') then
    raise exception 'this account cannot request classes' using errcode = '42501';
  end if;

  if not exists (select 1 from public.classes where id = p_class_id and status = 'published') then
    raise exception 'class not available' using errcode = 'P0002';
  end if;

  select * into v_existing
  from public.enrollments
  where student_id = v_uid and class_id = p_class_id
  for update;

  if found then
    if v_existing.status in ('pending', 'active', 'paused') then
      raise exception 'already requested or enrolled' using errcode = 'P0001';
    end if;
    -- Re-request after a cancellation or completion: reopen the same row so history stays together.
    update public.enrollments
      set status = 'pending', request_note = v_note, enrolled_on = current_date, ended_on = null,
          access_expires_on = null, reviewed_by = null, reviewed_at = null, review_note = null
      where id = v_existing.id
      returning * into v_result;
  else
    insert into public.enrollments (student_id, class_id, status, request_note)
    values (v_uid, p_class_id, 'pending', v_note)
    returning * into v_result;
  end if;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Enrolment history (append-only, written by trigger)
-- ---------------------------------------------------------------------------
create table public.enrollment_events (
  id bigint generated always as identity primary key,
  enrollment_id uuid not null references public.enrollments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  from_status public.enrollment_status,
  to_status public.enrollment_status not null,
  access_expires_on date,
  note text,
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index enrollment_events_enrollment_idx on public.enrollment_events (enrollment_id, created_at);
create index enrollment_events_student_idx on public.enrollment_events (student_id);
create index enrollment_events_actor_idx on public.enrollment_events (actor_id);

create function private.record_enrollment_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT'
     or new.status is distinct from old.status
     or new.access_expires_on is distinct from old.access_expires_on then
    insert into public.enrollment_events
      (enrollment_id, student_id, from_status, to_status, access_expires_on, note, actor_id)
    values (
      new.id,
      new.student_id,
      case when tg_op = 'UPDATE' then old.status end,
      new.status,
      new.access_expires_on,
      case when new.status = 'pending' then new.request_note else new.review_note end,
      (select p.id from public.profiles p where p.id = (select auth.uid()))
    );
  end if;
  return null;
end;
$$;

create trigger enrollments_record_event
  after insert or update on public.enrollments
  for each row execute function private.record_enrollment_event();

alter table public.enrollment_events enable row level security;

revoke all on public.enrollment_events from anon, authenticated;
grant select on public.enrollment_events to authenticated;
grant all on public.enrollment_events to service_role;

create policy enrollment_events_staff_select on public.enrollment_events
  for select to authenticated using ((select private.is_staff()));
create policy enrollment_events_select_own on public.enrollment_events
  for select to authenticated using (student_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 6. Access now also ends at access_expires_on (Sri Lanka date)
-- ---------------------------------------------------------------------------
create or replace function private.student_is_enrolled(p_student_id uuid, p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.students s on s.id = e.student_id
    where e.student_id = p_student_id
      and e.class_id = p_class_id
      and e.status = 'active'
      and s.status = 'active'
      and (e.access_expires_on is null
           or e.access_expires_on >= (now() at time zone 'Asia/Colombo')::date)
  )
$$;

-- ---------------------------------------------------------------------------
-- 7. Student search for the admin list. SECURITY INVOKER, so RLS decides which
--    rows come back: staff see everyone, a student only themselves.
-- ---------------------------------------------------------------------------
create function public.search_students(
  p_query text default null,
  p_grade smallint default null,
  p_academic_year_id uuid default null,
  p_status public.student_status default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid,
  full_name text,
  email text,
  phone text,
  admission_no text,
  grade_level smallint,
  academic_year text,
  status public.student_status,
  school text,
  created_at timestamptz,
  active_enrollments bigint,
  pending_enrollments bigint,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (
    select '%' || replace(replace(replace(btrim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern,
           btrim(coalesce(p_query, '')) = '' as empty
  )
  select
    s.id, p.full_name, p.email, p.phone, s.admission_no, g.level, y.label, s.status, s.school, s.created_at,
    (select count(*) from public.enrollments e where e.student_id = s.id and e.status = 'active'),
    (select count(*) from public.enrollments e where e.student_id = s.id and e.status = 'pending'),
    count(*) over ()
  from public.students s
  join public.profiles p on p.id = s.id
  left join public.grades g on g.id = s.grade_id
  left join public.academic_years y on y.id = s.academic_year_id
  cross join q
  where (q.empty
         or p.full_name ilike q.pattern
         or p.email ilike q.pattern
         or p.phone ilike q.pattern
         or s.admission_no ilike q.pattern)
    and (p_grade is null or g.level = p_grade)
    and (p_academic_year_id is null or s.academic_year_id = p_academic_year_id)
    and (p_status is null or s.status = p_status)
  order by s.created_at desc, s.id
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

-- ---------------------------------------------------------------------------
-- 8. Audit trail for student records
-- ---------------------------------------------------------------------------
create trigger students_audit
  after insert or update or delete on public.students
  for each row execute function private.write_audit_log();
create trigger guardians_audit
  after insert or update or delete on public.guardians
  for each row execute function private.write_audit_log();
create trigger student_notes_audit
  after insert or update or delete on public.student_notes
  for each row execute function private.write_audit_log();

-- ---------------------------------------------------------------------------
-- 9. Function privileges (PUBLIC can execute new functions by default)
-- ---------------------------------------------------------------------------
revoke all on function public.complete_student_onboarding(text, text, text, uuid, uuid, text, text, text, text, text, text, text, boolean, boolean) from public, anon, authenticated;
revoke all on function public.request_enrollment(uuid, text) from public, anon, authenticated;
revoke all on function public.search_students(text, smallint, uuid, public.student_status, integer, integer) from public, anon, authenticated;
revoke all on function private.record_enrollment_event() from public, anon, authenticated;

grant execute on function public.complete_student_onboarding(text, text, text, uuid, uuid, text, text, text, text, text, text, text, boolean, boolean) to authenticated, service_role;
grant execute on function public.request_enrollment(uuid, text) to authenticated, service_role;
grant execute on function public.search_students(text, smallint, uuid, public.student_status, integer, integer) to authenticated, service_role;
