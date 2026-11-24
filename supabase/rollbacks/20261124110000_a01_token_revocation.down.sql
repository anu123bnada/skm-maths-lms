-- Rollback for 20261124110000_a01_token_revocation.sql. NOT part of the migration chain.
do $$
declare
  t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('drop policy if exists token_not_revoked on public.%I', t);
  end loop;
end;
$$;
drop policy if exists token_not_revoked on storage.objects;
create or replace function private.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid()) and p.is_active
$$;
create or replace function public.revoke_user_sessions(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from auth.sessions where user_id = p_user_id;
  get diagnostics v_count = row_count;
  delete from auth.refresh_tokens where user_id = p_user_id::text;
  insert into public.security_events (user_id, kind, detail)
  values (p_user_id, 'sessions_revoked', jsonb_build_object('sessions', v_count));
  return v_count;
end;
$$;
drop function if exists private.token_revoked();
drop table if exists public.credential_resets;
