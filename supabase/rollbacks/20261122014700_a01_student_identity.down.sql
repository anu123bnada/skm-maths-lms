-- Rollback for 20261122014700_a01_student_identity.sql. NOT part of the migration chain.
-- It refuses to run while any student is not 'claimed', because those profiles have no login and
-- restoring the foreign key would fail or delete data. Back up first; run inside one transaction.
do $$
begin
  if exists (select 1 from public.students where claim_status <> 'claimed') then
    raise exception 'rollback refused: unclaimed or pending students exist; claim or export them first';
  end if;
  if exists (select 1 from public.profiles p where not exists (select 1 from auth.users u where u.id = p.id)) then
    raise exception 'rollback refused: profiles without a login exist';
  end if;
end;
$$;

drop function if exists public.complete_student_claim(uuid);
drop function if exists public.cancel_student_claim(uuid);
drop function if exists public.begin_student_claim(uuid);
drop function if exists public.admin_create_student(text, text, uuid, uuid, text, text, text, text, text, text, text, boolean);
drop trigger if exists on_auth_user_deleted on auth.users;
drop function if exists private.delete_profile_with_login();
drop trigger if exists students_claimed_guard on public.students;
drop function if exists private.claimed_requires_identity();
drop trigger if exists profiles_identity_guard on public.profiles;
drop function if exists private.profile_requires_identity();
alter table public.profiles
  add constraint profiles_id_fkey foreign key (id) references auth.users (id) on delete cascade;
alter table public.guardians drop column if exists whatsapp_phone;
drop trigger if exists students_lock_claim on public.students;
drop function if exists private.lock_claim_columns();
drop index if exists public.students_claim_status_idx;
alter table public.students drop column if exists claimed_at, drop column if exists claim_status;
drop type if exists public.claim_status;
