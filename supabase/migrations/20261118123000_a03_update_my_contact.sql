-- Agent 03 (Student LMS): let a student change their own phone numbers.
--
-- SECURITY INVOKER, like complete_student_onboarding: it runs with the caller's RLS rights and
-- the column guards on profiles / students, so a student can still never touch grade, batch,
-- status or consent. The three updates (own phone, WhatsApp, primary guardian phone) commit or
-- fail together. profiles has an audit trigger, so the phone change is recorded in audit_logs.

create function public.update_my_contact(
  p_phone text,
  p_whatsapp text,
  p_guardian_phone text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rows integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if private.current_app_role() is distinct from 'student' then
    raise exception 'only student accounts can use this' using errcode = '42501';
  end if;
  if p_phone is null or p_phone !~ '^\+?[0-9]{9,15}$'
     or p_guardian_phone is null or p_guardian_phone !~ '^\+?[0-9]{9,15}$'
     or (nullif(p_whatsapp, '') is not null and p_whatsapp !~ '^\+?[0-9]{9,15}$') then
    raise exception 'invalid phone number' using errcode = '22023';
  end if;

  update public.students
     set whatsapp_phone = nullif(p_whatsapp, '')
   where id = v_uid;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'student record not found' using errcode = 'P0002';
  end if;

  update public.profiles set phone = p_phone where id = v_uid;

  update public.guardians
     set phone = p_guardian_phone
   where student_id = v_uid and is_primary;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'guardian record not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.update_my_contact(text, text, text) from public, anon, authenticated;
grant execute on function public.update_my_contact(text, text, text) to authenticated, service_role;
