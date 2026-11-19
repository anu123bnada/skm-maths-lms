-- Agent 01 (integration): security fixes found by Agent 09's review and at integration.
--
-- 1. DEFECT-001: a deactivated account (profiles.is_active = false) kept database-level
--    paid access until its JWT expired, because student_is_enrolled() checked only
--    students.status. Every paid-content check (lessons, lesson files, live sessions,
--    assessments) goes through student_is_enrolled(), via student_has_class_access(),
--    is_enrolled() and has_class_access(), so fixing it here closes all of them.
--    Free-preview lessons stay open to any signed-in account by design; the app refuses
--    deactivated sessions before they reach a page.
--
-- 2. Functions created after migration 0800's blanket revoke keep PostgreSQL's default
--    EXECUTE for PUBLIC. Five such private functions (from a05 and a07) were callable by
--    anon. Revoke it; grant back only what RLS policies need.

-- ---------------------------------------------------------------------------
-- 1. DEFECT-001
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
    join public.profiles p on p.id = s.id
    where e.student_id = p_student_id
      and e.class_id = p_class_id
      and e.status = 'active'
      and s.status = 'active'
      and p.is_active
      and (e.access_expires_on is null
           or e.access_expires_on >= (now() at time zone 'Asia/Colombo')::date)
  )
$$;

-- create or replace keeps the existing grants; restate them so this file is self-describing.
revoke all on function private.student_is_enrolled(uuid, uuid) from public, anon, authenticated;
grant execute on function private.student_is_enrolled(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 2. Default PUBLIC execute on functions added after migration 0800
-- ---------------------------------------------------------------------------
-- Trigger functions: privilege is checked only when the trigger is created, not when it
-- fires, so nobody needs EXECUTE on them.
revoke all on function private.lessons_set_published_at() from public, anon, authenticated;
revoke all on function private.practice_question_publish_guard() from public, anon, authenticated;
revoke all on function private.practice_live_question_guard() from public, anon, authenticated;

-- Used by practice RLS policies, which apply to `authenticated` only (a07 grants these).
revoke all on function private.practice_can_access(uuid, uuid) from public, anon;
revoke all on function private.practice_in_own_attempt(uuid) from public, anon;
grant execute on function private.practice_can_access(uuid, uuid) to authenticated;
grant execute on function private.practice_in_own_attempt(uuid) to authenticated;
