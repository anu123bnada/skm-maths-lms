-- Agent 02 (Authentication): admin safety rails on public.profiles.
--
-- 1. The last active admin can never be demoted, deactivated or deleted, whoever
--    tries (an admin through the API, the SQL editor, or a cascade from
--    auth.users). Without this an admin could lock everyone out of /admin.
-- 2. private.bootstrap_first_admin(email): the documented way to create the very
--    first admin (docs/staging.md section 5). It works only while no active admin
--    exists, and only from a privileged connection (SQL editor), never the API.
--
-- Roles are still changed only through profiles.role, which the existing
-- profiles_protect_columns trigger restricts to admins. Nothing here reads JWT
-- user metadata, so a user can never grant themselves a role.

-- ---------------------------------------------------------------------------
-- 1. Last-admin guard
-- ---------------------------------------------------------------------------
create function private.guard_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  remaining int;
begin
  -- Only changes that take an active admin out of the active-admin set matter.
  if not (old.role = 'admin' and old.is_active) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'UPDATE' and new.role = 'admin' and new.is_active then
    return new;
  end if;

  -- Serialise these checks so two admins demoting each other at the same time
  -- cannot both succeed: the second waits, then sees the first one's commit.
  perform pg_advisory_xact_lock(hashtext('skm.profiles.last_admin'));

  select count(*) into remaining
  from public.profiles p
  where p.role = 'admin' and p.is_active and p.id <> old.id;

  if remaining = 0 then
    raise exception 'last_active_admin: at least one active admin must remain'
      using errcode = 'P0001',
            hint = 'Promote another account to admin first.';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke all on function private.guard_last_admin() from public, anon, authenticated;

create trigger profiles_guard_last_admin
  before update of role, is_active or delete on public.profiles
  for each row execute function private.guard_last_admin();

-- ---------------------------------------------------------------------------
-- 2. First-admin bootstrap
-- ---------------------------------------------------------------------------
-- Run once, in the Supabase SQL editor, after the owner has signed in with
-- Google one time:
--     select private.bootstrap_first_admin('owner@example.com');
-- Refuses when an active admin already exists: later admins are promoted by an
-- admin on /admin/staff, where every change is audited.
create function private.bootstrap_first_admin(p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid;
  matches int;
begin
  if p_email is null or btrim(p_email) = '' then
    raise exception 'bootstrap_email_required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('skm.profiles.last_admin'));

  if exists (select 1 from public.profiles where role = 'admin' and is_active) then
    raise exception 'bootstrap_admin_exists: an active admin already exists; promote further admins on /admin/staff'
      using errcode = 'P0001';
  end if;

  select count(*), min(p.id::text)::uuid into matches, target
  from public.profiles p
  where lower(p.email) = lower(btrim(p_email));

  if matches = 0 then
    raise exception 'bootstrap_user_not_found: sign in with Google once with this email, then retry'
      using errcode = 'P0002';
  elsif matches > 1 then
    raise exception 'bootstrap_email_ambiguous: more than one account has this email'
      using errcode = 'P0001';
  end if;

  update public.profiles
     set role = 'admin', is_active = true
   where id = target;

  return target;
end;
$$;

-- Never callable through the API (PostgREST does not expose `private`, and this
-- removes the default PUBLIC execute right as well). The SQL editor connects as
-- postgres, which owns the function.
revoke all on function private.bootstrap_first_admin(text) from public, anon, authenticated;

comment on function private.bootstrap_first_admin(text) is
  'Creates the first admin from an existing signed-in account. Works only while no active admin exists. SQL editor only.';
