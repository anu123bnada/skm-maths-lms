-- Rollback for 20261124092000_a01_notification_worker.sql. NOT part of the migration chain.
-- Enum values cannot be removed in PostgreSQL: rows must not use them, and the values stay (harmless).
do $$
begin
  if exists (select 1 from public.notification_outbox where status::text in ('sending', 'expired', 'unconfirmed')) then
    raise exception 'rollback refused: notifications with sending/expired/unconfirmed status exist; resolve them first';
  end if;
end;
$$;
drop table if exists public.notification_settings;
drop function if exists public.claim_due_notifications(integer);
alter table public.notification_outbox
  drop column if exists resend_of,
  drop column if exists max_attempts,
  drop column if exists expires_at,
  drop column if exists locked_until;
