-- Agent 01: a student's identity no longer has to be a login.
--
-- Before: students.id = profiles.id = auth.users.id, so a student could not exist without a
-- Supabase Auth user, and Auth cannot hold a user with neither email nor phone (proven on
-- staging, 22 Nov 2026). Many students have no Gmail or phone of their own.
--
-- After (additive, existing ids and rows untouched):
--   * A student may exist as an UNCLAIMED profile + students row with a permanent uuid and no
--     auth user. Staff create them with admin_create_student().
--   * Claiming later creates the Auth user WITH THAT SAME ID (the Auth Admin API accepts a
--     chosen id, proven on staging), so profiles.id = auth.users.id again and every foreign key
--     and every RLS policy that uses auth.uid() keeps working unchanged. Nothing is re-pointed.
--   * claim_status: unclaimed -> claim_pending -> claimed. All existing students are 'claimed'.
--
-- What changes in a core table: profiles.id no longer has a foreign key to auth.users. In its
-- place:
--   (a) a deferred constraint trigger: a profile with no auth user is allowed only while its
--       students row is unclaimed/claim_pending (so staff and admin profiles always have a login);
--   (b) an AFTER DELETE trigger on auth.users that deletes the profile, reproducing the old
--       "on delete cascade" behaviour for claimed students.
-- Rollback: supabase/rollbacks/20261122014700_a01_student_identity.down.sql (only valid while no
-- unclaimed student exists; the file refuses otherwise).

-- ---------------------------------------------------------------------------
-- 1. Claim state
-- ---------------------------------------------------------------------------
create type public.claim_status as enum ('unclaimed', 'claim_pending', 'claimed');

alter table public.students
  add column claim_status public.claim_status not null default 'claimed',
  add column claimed_at timestamptz;

update public.students set claimed_at = coalesce(onboarded_at, created_at) where claimed_at is null;

create index students_claim_status_idx on public.students (claim_status)
  where claim_status <> 'claimed';

-- Claim state changes ONLY through the SECURITY DEFINER functions below (called with the service
-- role). Nobody connecting as a signed-in or anonymous user, staff and admins included, may edit it.
create function private.lock_claim_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.claim_status is distinct from old.claim_status
          or new.claimed_at is distinct from old.claimed_at) then
    raise exception 'claim state cannot be changed directly' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger students_lock_claim
  before update on public.students
  for each row execute function private.lock_claim_columns();

-- Guardians can be reached on WhatsApp at a number different from the voice/SMS one.
alter table public.guardians
  add column whatsapp_phone text check (whatsapp_phone is null or whatsapp_phone ~ '^\+?[0-9]{9,15}$');

-- ---------------------------------------------------------------------------
-- 2. profiles.id may exist without an auth user, but only for an unclaimed student
-- ---------------------------------------------------------------------------
alter table public.profiles drop constraint profiles_id_fkey;

create function private.profile_requires_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from auth.users u where u.id = new.id) then
    return null;
  end if;
  if exists (
    select 1 from public.students s
    where s.id = new.id and s.claim_status in ('unclaimed', 'claim_pending')
  ) then
    return null;
  end if;
  raise exception 'profile % has no login and is not an unclaimed student', new.id
    using errcode = '23503';
end;
$$;

create constraint trigger profiles_identity_guard
  after insert or update of id on public.profiles
  deferrable initially deferred
  for each row execute function private.profile_requires_identity();

-- A student can only be marked claimed when a login with that id exists.
create function private.claimed_requires_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.claim_status = 'claimed'
     and not exists (select 1 from auth.users u where u.id = new.id) then
    raise exception 'student % cannot be claimed: no login exists with that id', new.id
      using errcode = '23503';
  end if;
  return null;
end;
$$;

create constraint trigger students_claimed_guard
  after insert or update of claim_status on public.students
  deferrable initially deferred
  for each row execute function private.claimed_requires_identity();

-- Reproduces the old on-delete-cascade: deleting a login deletes its profile (and so, through
-- the existing cascades, the student's rows), exactly as before.
create function private.delete_profile_with_login()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.profiles where id = old.id;
  return old;
end;
$$;

create trigger on_auth_user_deleted
  after delete on auth.users
  for each row execute function private.delete_profile_with_login();

-- ---------------------------------------------------------------------------
-- 3. Staff create a student without any login
-- ---------------------------------------------------------------------------
create function public.admin_create_student(
  p_full_name text,
  p_admission_no text,
  p_grade_id uuid,
  p_academic_year_id uuid,
  p_school text,
  p_student_phone text,
  p_guardian_name text,
  p_guardian_relationship text,
  p_guardian_phone text,
  p_guardian_whatsapp text,
  p_guardian_email text,
  p_confirm_possible_duplicate boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_admission text := nullif(btrim(p_admission_no), '');
begin
  if not private.is_staff() then
    raise exception 'only staff can create students' using errcode = '42501';
  end if;
  if coalesce(btrim(p_full_name), '') = '' or coalesce(btrim(p_guardian_name), '') = '' then
    raise exception 'student and guardian names are required' using errcode = '22023';
  end if;
  if p_grade_id is null or not exists (select 1 from public.grades where id = p_grade_id) then
    raise exception 'a valid grade is required' using errcode = '22023';
  end if;
  if coalesce(btrim(p_guardian_phone), '') = '' then
    raise exception 'a guardian phone number is required' using errcode = '22023';
  end if;

  if v_admission is not null and exists (select 1 from public.students where admission_no = v_admission) then
    raise exception 'duplicate_admission_no' using errcode = '23505';
  end if;

  -- Same name (any case) + same guardian phone + same grade is very likely the same child.
  -- Never merged automatically: staff must confirm it is a different student.
  if not coalesce(p_confirm_possible_duplicate, false) and exists (
    select 1
    from public.students s
    join public.profiles p on p.id = s.id
    join public.guardians g on g.student_id = s.id
    where lower(btrim(p.full_name)) = lower(btrim(p_full_name))
      and g.phone = p_guardian_phone
      and s.grade_id = p_grade_id
  ) then
    raise exception 'possible_duplicate' using errcode = '23505';
  end if;

  insert into public.profiles (id, full_name, phone)
  values (v_id, left(btrim(p_full_name), 120), nullif(btrim(p_student_phone), ''));

  insert into public.students (id, admission_no, grade_id, academic_year_id, school, status, claim_status)
  values (v_id, v_admission, p_grade_id, p_academic_year_id, nullif(btrim(p_school), ''), 'active', 'unclaimed');

  insert into public.guardians (student_id, full_name, relationship, phone, whatsapp_phone, email, is_primary)
  values (v_id, left(btrim(p_guardian_name), 120), coalesce(nullif(btrim(p_guardian_relationship), ''), 'parent'),
          btrim(p_guardian_phone), nullif(btrim(p_guardian_whatsapp), ''), nullif(btrim(p_guardian_email), ''), true);

  return v_id;
end;
$$;

revoke all on function public.admin_create_student(text, text, uuid, uuid, text, text, text, text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_create_student(text, text, uuid, uuid, text, text, text, text, text, text, text, boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Claiming (server side only; the application calls these with the service role)
-- ---------------------------------------------------------------------------
-- begin_student_claim: unclaimed -> claim_pending. The row lock makes concurrent attempts safe:
-- the second caller waits, then sees claim_pending and is refused.
create function public.begin_student_claim(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.claim_status;
begin
  select claim_status into v_status from public.students where id = p_student_id for update;
  if not found then
    raise exception 'student not found' using errcode = 'P0002';
  end if;
  if v_status <> 'unclaimed' then
    raise exception 'claim_not_available' using errcode = 'P0001';
  end if;
  update public.students set claim_status = 'claim_pending' where id = p_student_id;
end;
$$;

-- cancel_student_claim: claim_pending -> unclaimed (expired or abandoned attempt).
create function public.cancel_student_claim(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.students set claim_status = 'unclaimed'
  where id = p_student_id and claim_status = 'claim_pending';
end;
$$;

-- complete_student_claim: claim_pending -> claimed, once the login with THIS id exists.
create function public.complete_student_claim(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.claim_status;
begin
  select claim_status into v_status from public.students where id = p_student_id for update;
  if not found then
    raise exception 'student not found' using errcode = 'P0002';
  end if;
  if v_status <> 'claim_pending' then
    raise exception 'claim_not_pending' using errcode = 'P0001';
  end if;
  if not exists (select 1 from auth.users where id = p_student_id) then
    raise exception 'no login exists with the student id' using errcode = '23503';
  end if;
  update public.students set claim_status = 'claimed', claimed_at = now() where id = p_student_id;
end;
$$;

revoke all on function public.begin_student_claim(uuid) from public, anon, authenticated;
revoke all on function public.cancel_student_claim(uuid) from public, anon, authenticated;
revoke all on function public.complete_student_claim(uuid) from public, anon, authenticated;
grant execute on function public.begin_student_claim(uuid) to service_role;
grant execute on function public.cancel_student_claim(uuid) to service_role;
grant execute on function public.complete_student_claim(uuid) to service_role;
