-- Security events and refresh-session revocation after a password reset.
--  * security_events: append-only record of sensitive account events (no secrets). Admin read only.
--  * revoke_user_sessions(): deletes the user's Auth sessions (and with them their refresh tokens),
--    so the old sessions cannot be refreshed and the Auth server rejects their access tokens at once.
--    Service role only. NOTE: an already issued access token still verifies cryptographically until
--    its expiry for any caller that checks only the signature; this application always validates
--    tokens with the Auth server (getUser), which rejects a deleted session immediately.
create table public.security_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('password_reset', 'sessions_revoked', 'reset_link_created')),
  detail jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index security_events_user_idx on public.security_events (user_id, created_at desc);
create index security_events_created_by_idx on public.security_events (created_by);

alter table public.security_events enable row level security;
revoke all on public.security_events from anon, authenticated;
grant select on public.security_events to authenticated;
create policy security_events_admin_select on public.security_events
  for select to authenticated using ((select private.is_admin()));

create function public.revoke_user_sessions(p_user_id uuid)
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
  -- Belt and braces: refresh tokens normally cascade from the session.
  delete from auth.refresh_tokens where user_id = p_user_id::text;
  insert into public.security_events (user_id, kind, detail)
  values (p_user_id, 'sessions_revoked', jsonb_build_object('sessions', v_count));
  return v_count;
end;
$$;
revoke all on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_sessions(uuid) to service_role;
grant insert on public.security_events to service_role;
