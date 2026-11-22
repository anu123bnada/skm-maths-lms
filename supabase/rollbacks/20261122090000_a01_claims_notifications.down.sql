-- Rollback for 20261122090000_a01_claims_notifications.sql. NOT part of the migration chain.
-- Drops only the claim invitations, outbox and consent tables; refuses if the outbox holds rows
-- you may want to keep as an audit trail (export first, then re-run with the guard removed).
do $$
begin
  if exists (select 1 from public.notification_outbox where status in ('sent', 'delivered')) then
    raise exception 'rollback refused: delivered notifications exist; export them first';
  end if;
end;
$$;
drop table if exists public.guardian_notification_prefs;
drop table if exists public.notification_outbox;
drop table if exists public.student_claims;
drop type if exists public.delivery_status;
drop type if exists public.notification_channel;
