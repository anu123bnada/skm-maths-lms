-- Notification worker support and teacher-facing settings.
--  * delivery_status gains: sending (claimed by the worker), expired (not sent in time),
--    unconfirmed (a send may or may not have happened: never retried automatically).
--  * notification_outbox gains: locked_until, expires_at, max_attempts, resend_of.
--  * claim_due_notifications(): lets one worker run claim a batch safely (SKIP LOCKED), expire stale
--    messages and mark interrupted sends "unconfirmed" instead of sending them twice. Service role only.
--  * notification_settings: one row, edited by admins; staff can read it.
alter type public.delivery_status add value if not exists 'sending';
alter type public.delivery_status add value if not exists 'expired';
alter type public.delivery_status add value if not exists 'unconfirmed';

alter table public.notification_outbox
  add column locked_until timestamptz,
  add column expires_at timestamptz,
  add column max_attempts integer not null default 5 check (max_attempts between 1 and 10),
  add column resend_of uuid references public.notification_outbox (id) on delete set null;
create index notification_outbox_resend_idx on public.notification_outbox (resend_of);

create function public.claim_due_notifications(p_limit integer default 20)
returns setof public.notification_outbox
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Anything past its expiry is never sent (for example a late one-time-code message).
  update public.notification_outbox
     set status = 'expired', last_error = coalesce(last_error, 'expired_before_delivery')
   where status = 'queued' and expires_at is not null and expires_at < now();

  -- A worker that died mid-send: we cannot know whether the provider delivered it.
  update public.notification_outbox
     set status = 'unconfirmed', last_error = 'worker_interrupted_during_send', locked_until = null
   where status = 'sending' and locked_until is not null and locked_until < now();

  return query
  update public.notification_outbox o
     set status = 'sending', locked_until = now() + interval '2 minutes'
   where o.id in (
     select id from public.notification_outbox
      where status = 'queued' and next_attempt_at <= now()
      order by next_attempt_at
      limit greatest(1, least(coalesce(p_limit, 20), 100))
      for update skip locked
   )
  returning o.*;
end;
$$;
revoke all on function public.claim_due_notifications(integer) from public, anon, authenticated;
grant execute on function public.claim_due_notifications(integer) to service_role;

create table public.notification_settings (
  id boolean primary key default true check (id),
  sms_enabled boolean not null default true,
  whatsapp_enabled boolean not null default true,
  email_enabled boolean not null default true,
  notify_daily boolean not null default true,
  notify_weekly boolean not null default true,
  notify_monthly boolean not null default true,
  notify_term boolean not null default true,
  notify_corrections boolean not null default true,
  default_language text not null default 'si' check (default_language in ('si', 'en')),
  quiet_hours_enabled boolean not null default false,
  quiet_start time not null default '21:00',
  quiet_end time not null default '07:00',
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index notification_settings_updated_by_idx on public.notification_settings (updated_by);
insert into public.notification_settings (id) values (true);

create trigger notification_settings_set_updated_at
  before update on public.notification_settings
  for each row execute function private.set_updated_at();
create trigger notification_settings_audit
  after insert or update or delete on public.notification_settings
  for each row execute function private.write_audit_log();

alter table public.notification_settings enable row level security;
revoke all on public.notification_settings from anon, authenticated;
grant select on public.notification_settings to authenticated;
grant update (sms_enabled, whatsapp_enabled, email_enabled, notify_daily, notify_weekly,
  notify_monthly, notify_term, notify_corrections, default_language, quiet_hours_enabled,
  quiet_start, quiet_end, updated_by) on public.notification_settings to authenticated;
create policy notification_settings_staff_select on public.notification_settings
  for select to authenticated using ((select private.is_staff()));
create policy notification_settings_admin_update on public.notification_settings
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
