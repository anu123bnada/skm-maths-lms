-- Row Level Security and privileges.
--
-- Model
--   anon           visitors: published public-site content only
--   authenticated  students, staff and admins; the app role comes from profiles.role
--   service_role   server-side jobs; bypasses RLS and must never reach the browser
--
-- Conventions
--   * Every public table has RLS enabled. No policy = no access.
--   * Helper calls are wrapped in (select ...) so Postgres evaluates them once per statement.
--   * "<table>_staff_all" gives staff full access; admin-only tables are listed separately.

-- ---------------------------------------------------------------------------
-- Privileges. Explicit, so behaviour does not depend on project-level defaults.
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema private to anon, authenticated, service_role;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema private to service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;

grant select on
  public.academic_years, public.grades, public.venues, public.classes, public.class_schedules,
  public.units, public.fee_plans, public.announcements, public.testimonials, public.faqs,
  public.gallery_items, public.site_settings
to anon;

grant execute on function
  private.current_app_role(), private.is_admin(), private.is_staff(),
  private.is_enrolled(uuid), private.has_class_access(uuid, date),
  private.can_access_lesson(uuid), private.try_uuid(text), private.billing_month_of(timestamptz)
to anon, authenticated;

grant execute on function public.start_attempt(uuid), public.submit_attempt(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere, and create the staff / admin management policies.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  admin_managed text[] := array['fee_plans', 'site_settings'];
  no_staff_policy text[] := array['profiles', 'audit_logs'];
begin
  for t in select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);

    if t = any (no_staff_policy) then
      continue;
    elsif t = any (admin_managed) then
      execute format(
        'create policy %I on public.%I for all to authenticated
           using ((select private.is_admin())) with check ((select private.is_admin()))',
        t || '_admin_all', t);
      execute format(
        'create policy %I on public.%I for select to authenticated using ((select private.is_staff()))',
        t || '_staff_select', t);
    else
      execute format(
        'create policy %I on public.%I for all to authenticated
           using ((select private.is_staff())) with check ((select private.is_staff()))',
        t || '_staff_all', t);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy profiles_select_own_or_staff on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_staff()));

-- Own row, or staff editing a student's profile, or admin editing anyone.
-- The profiles_protect_columns trigger stops non-admins changing role / is_active.
create policy profiles_update on public.profiles
  for update to authenticated
  using (
    id = (select auth.uid())
    or (select private.is_admin())
    or ((select private.is_staff()) and role = 'student')
  )
  with check (
    id = (select auth.uid())
    or (select private.is_admin())
    or ((select private.is_staff()) and role = 'student')
  );
-- No insert policy (rows come from the auth trigger) and no delete policy (cascade from auth.users).

-- ---------------------------------------------------------------------------
-- audit_logs: admins read; nobody writes through the API
-- ---------------------------------------------------------------------------
create policy audit_logs_admin_select on public.audit_logs
  for select to authenticated
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Public catalogue
-- ---------------------------------------------------------------------------
create policy academic_years_public_select on public.academic_years
  for select to anon, authenticated using (true);

create policy grades_public_select on public.grades
  for select to anon, authenticated using (is_active);

create policy venues_public_select on public.venues
  for select to anon, authenticated using (is_active);

create policy classes_public_select on public.classes
  for select to anon, authenticated using (status = 'published');

create policy class_schedules_public_select on public.class_schedules
  for select to anon, authenticated
  using (exists (select 1 from public.classes c where c.id = class_id and c.status = 'published'));

create policy units_public_select on public.units
  for select to anon, authenticated using (true);

create policy fee_plans_public_select on public.fee_plans
  for select to anon, authenticated
  using (
    is_active
    and exists (select 1 from public.classes c where c.id = class_id and c.status = 'published')
  );

create policy testimonials_public_select on public.testimonials
  for select to anon, authenticated using (is_published);

create policy faqs_public_select on public.faqs
  for select to anon, authenticated using (is_published);

create policy gallery_items_public_select on public.gallery_items
  for select to anon, authenticated using (is_published);

create policy site_settings_public_select on public.site_settings
  for select to anon, authenticated using (is_public);

-- contact_messages: no anon policy on purpose. The public contact form must go through
-- a server action (rate limiting / bot checks) that inserts with the service role.

-- ---------------------------------------------------------------------------
-- students, guardians, enrollments
-- ---------------------------------------------------------------------------
create policy students_select_own on public.students
  for select to authenticated using (id = (select auth.uid()));

-- Self-registration: always starts 'pending' without an admission number.
create policy students_insert_own on public.students
  for insert to authenticated
  with check (id = (select auth.uid()) and status = 'pending' and admission_no is null);

-- students_protect_columns stops the student changing status / admission_no.
create policy students_update_own on public.students
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy guardians_select_own on public.guardians
  for select to authenticated using (student_id = (select auth.uid()));
create policy guardians_insert_own on public.guardians
  for insert to authenticated with check (student_id = (select auth.uid()));
create policy guardians_update_own on public.guardians
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));
create policy guardians_delete_own on public.guardians
  for delete to authenticated using (student_id = (select auth.uid()));

create policy enrollments_select_own on public.enrollments
  for select to authenticated using (student_id = (select auth.uid()));

-- A student may request enrollment in a published class; staff activate it.
create policy enrollments_insert_own on public.enrollments
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and status = 'pending'
    and ended_on is null
    and exists (select 1 from public.classes c where c.id = class_id and c.status = 'published')
  );

-- ---------------------------------------------------------------------------
-- Lessons and delivery
-- ---------------------------------------------------------------------------
-- Lesson titles are visible to enrolled students (so locked months can be listed);
-- the actual resources are gated by payment in lesson_resources.
create policy lessons_select_student on public.lessons
  for select to authenticated
  using (status = 'published' and (is_free_preview or (select private.is_enrolled(class_id))));

create policy lesson_resources_select_student on public.lesson_resources
  for select to authenticated
  using ((select private.can_access_lesson(lesson_id)));

create policy lesson_progress_select_own on public.lesson_progress
  for select to authenticated using (student_id = (select auth.uid()));
create policy lesson_progress_insert_own on public.lesson_progress
  for insert to authenticated
  with check (student_id = (select auth.uid()) and (select private.can_access_lesson(lesson_id)));
create policy lesson_progress_update_own on public.lesson_progress
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()) and (select private.can_access_lesson(lesson_id)));

-- Rows carry the join link, so they are only visible once the month is paid.
create policy live_sessions_select_student on public.live_sessions
  for select to authenticated
  using ((select private.has_class_access(class_id, private.billing_month_of(starts_at))));

create policy attendance_select_own on public.attendance
  for select to authenticated using (student_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Billing
-- ---------------------------------------------------------------------------
create policy invoices_select_own on public.invoices
  for select to authenticated using (student_id = (select auth.uid()));

create policy payments_select_own on public.payments
  for select to authenticated using (student_id = (select auth.uid()));

-- A student can only submit a pending bank-transfer slip against their own open invoice.
create policy payments_insert_own on public.payments
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and status = 'pending'
    and method = 'bank_transfer'
    and reviewed_by is null
    and reviewed_at is null
    and review_note is null
    and exists (
      select 1 from public.invoices i
      where i.id = invoice_id
        and i.student_id = (select auth.uid())
        and i.status in ('unpaid', 'pending_review')
    )
  );

-- ---------------------------------------------------------------------------
-- Assessments
-- ---------------------------------------------------------------------------
create policy assessments_select_student on public.assessments
  for select to authenticated
  using (status = 'published' and (select private.is_enrolled(class_id)));

-- Questions become visible only once the student has started an attempt (via start_attempt()).
create policy questions_select_student on public.questions
  for select to authenticated
  using (exists (
    select 1 from public.assessment_attempts t
    where t.assessment_id = questions.assessment_id and t.student_id = (select auth.uid())
  ));

create policy question_options_select_student on public.question_options
  for select to authenticated
  using (exists (select 1 from public.questions q where q.id = question_id));
  -- the subquery is itself filtered by the questions policies

-- question_answer_keys: staff only (covered by question_answer_keys_staff_all).

-- Attempts are created and submitted through RPCs; students only read their own.
create policy assessment_attempts_select_own on public.assessment_attempts
  for select to authenticated using (student_id = (select auth.uid()));

create policy attempt_answers_select_own on public.attempt_answers
  for select to authenticated
  using (exists (
    select 1 from public.assessment_attempts t
    where t.id = attempt_id and t.student_id = (select auth.uid())
  ));

create policy attempt_answers_insert_own on public.attempt_answers
  for insert to authenticated
  with check (
    is_correct is null and marks_awarded is null and graded_by is null
    and exists (
      select 1
      from public.assessment_attempts t
      join public.questions q on q.assessment_id = t.assessment_id
      where t.id = attempt_id
        and q.id = question_id
        and t.student_id = (select auth.uid())
        and t.status = 'in_progress'
        and (t.expires_at is null or now() <= t.expires_at)
    )
  );

-- attempt_answers_protect_columns stops the student touching grading columns.
create policy attempt_answers_update_own on public.attempt_answers
  for update to authenticated
  using (exists (
    select 1 from public.assessment_attempts t
    where t.id = attempt_id
      and t.student_id = (select auth.uid())
      and t.status = 'in_progress'
      and (t.expires_at is null or now() <= t.expires_at)
  ))
  with check (exists (
    select 1 from public.assessment_attempts t
    where t.id = attempt_id
      and t.student_id = (select auth.uid())
      and t.status = 'in_progress'
  ));

create policy results_select_own_published on public.results
  for select to authenticated
  using (student_id = (select auth.uid()) and is_published);

-- ---------------------------------------------------------------------------
-- Communication
-- ---------------------------------------------------------------------------
create policy announcements_public_select on public.announcements
  for select to anon, authenticated
  using (
    status = 'published'
    and audience = 'public'
    and (publish_at is null or publish_at <= now())
    and (expires_at is null or expires_at > now())
  );

create policy announcements_select_student on public.announcements
  for select to authenticated
  using (
    status = 'published'
    and (publish_at is null or publish_at <= now())
    and (expires_at is null or expires_at > now())
    and (
      (audience = 'students'
        and exists (select 1 from public.students s where s.id = (select auth.uid()) and s.status = 'active'))
      or (audience = 'class' and (select private.is_enrolled(class_id)))
      or (audience = 'grade'
        and exists (
          select 1 from public.students s
          where s.id = (select auth.uid()) and s.status = 'active' and s.grade_id = announcements.grade_id))
    )
  );

create policy notifications_select_own on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy notifications_delete_own on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()));
