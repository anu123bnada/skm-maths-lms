-- Database-level revocation of access tokens issued before a credential reset.
--
-- Deleting a user's Auth sessions (migration 6) stops refreshing and makes the Auth server reject the
-- old access token, but PostgREST and Storage only check the token signature and expiry, so an old
-- access token would keep working against the database until it expires. This closes that gap at the
-- database boundary, using only supported mechanisms (the JWT claims PostgREST exposes, ordinary
-- RLS):
--   * credential_resets records when a user's credentials were reset (written only by
--     revoke_user_sessions, service role);
--   * private.token_revoked() is true when the CURRENT token was issued (iat) before that moment;
--   * a RESTRICTIVE policy on every public table and on storage.objects, and the role helper that
--     every staff/admin/student check goes through, deny a revoked token. A token issued after the
--     reset (a new login) is unaffected, and so is every user with no reset on record.
-- A token without an iat claim is treated as revoked for a user who has a reset on record.
create table public.credential_resets (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  reset_at timestamptz not null default now()
);
alter table public.credential_resets enable row level security;
revoke all on public.credential_resets from anon, authenticated;
grant select, insert, update on public.credential_resets to service_role;

create function private.token_revoked()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.credential_resets r
    where r.user_id = (select auth.uid())
      -- iat is whole seconds; two seconds of slack so a login right after a reset is never refused
      and r.reset_at > to_timestamp(coalesce(((select auth.jwt()) ->> 'iat')::bigint, 0)) + interval '2 seconds'
  )
$$;
revoke all on function private.token_revoked() from public, anon;
grant execute on function private.token_revoked() to authenticated, service_role;

-- Every role check (is_staff, is_admin, RPC guards) goes through this helper.
create or replace function private.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid()) and p.is_active and not private.token_revoked()
$$;

do $$
declare
  t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format(
      'create policy token_not_revoked on public.%I as restrictive for all to authenticated
         using ((select not private.token_revoked())) with check ((select not private.token_revoked()))',
      t);
  end loop;
end;
$$;

create policy token_not_revoked on storage.objects as restrictive for all to authenticated
  using ((select not private.token_revoked())) with check ((select not private.token_revoked()));

-- Resetting credentials now also records the moment, which is what invalidates old access tokens.
create or replace function public.revoke_user_sessions(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into public.credential_resets (user_id, reset_at) values (p_user_id, now())
  on conflict (user_id) do update set reset_at = excluded.reset_at;
  delete from auth.sessions where user_id = p_user_id;
  get diagnostics v_count = row_count;
  delete from auth.refresh_tokens where user_id = p_user_id::text;
  insert into public.security_events (user_id, kind, detail)
  values (p_user_id, 'sessions_revoked', jsonb_build_object('sessions', v_count, 'tokens_revoked', true));
  return v_count;
end;
$$;
revoke all on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_sessions(uuid) to service_role;
