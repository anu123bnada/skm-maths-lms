-- A student whose record was created by staff finishes their own profile after claiming the login:
-- optional phone numbers, school and district, and the privacy notice + guardian-consent
-- confirmation that registration normally records. Until then (onboarded_at is null) the app sends
-- the student to this step. Runs as the definer ONLY for the caller's own row, ONLY once, and ONLY
-- for a claimed, not-yet-onboarded student (the consent columns are staff-managed otherwise).
create function public.complete_claimed_profile(
  p_phone text,
  p_whatsapp text,
  p_school text,
  p_district text,
  p_privacy_version text,
  p_privacy_accepted boolean,
  p_guardian_consent boolean
)
returns void
language plpgsql
security definer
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
  if not coalesce(p_privacy_accepted, false) or not coalesce(p_guardian_consent, false) then
    raise exception 'privacy notice and guardian consent must both be accepted' using errcode = '22023';
  end if;
  if coalesce(btrim(p_privacy_version), '') = '' then
    raise exception 'privacy version is required' using errcode = '22023';
  end if;
  if (nullif(p_phone, '') is not null and p_phone !~ '^\+?[0-9]{9,15}$')
     or (nullif(p_whatsapp, '') is not null and p_whatsapp !~ '^\+?[0-9]{9,15}$') then
    raise exception 'invalid phone number' using errcode = '22023';
  end if;

  update public.students
     set whatsapp_phone = nullif(p_whatsapp, ''),
         school = coalesce(nullif(left(btrim(p_school), 160), ''), school),
         district = nullif(left(btrim(p_district), 60), ''),
         privacy_version = left(btrim(p_privacy_version), 40),
         privacy_accepted_at = now(),
         guardian_consent_at = now(),
         onboarded_at = now()
   where id = v_uid and claim_status = 'claimed' and onboarded_at is null;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'nothing to complete' using errcode = 'P0002';
  end if;

  if nullif(p_phone, '') is not null then
    update public.profiles set phone = p_phone where id = v_uid;
  end if;
end;
$$;

revoke all on function public.complete_claimed_profile(text, text, text, text, text, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.complete_claimed_profile(text, text, text, text, text, boolean, boolean)
  to authenticated, service_role;
