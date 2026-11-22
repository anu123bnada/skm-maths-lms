-- Rollback for 20261122120000_a01_guardian_reports.sql. NOT part of the migration chain.
-- Drops the two server-only tables (disposable access state) and restores the narrower kind list;
-- refuses if outbox rows of the new kinds exist (export them first).
do $$
begin
  if exists (select 1 from public.notification_outbox where kind in ('report_link', 'report_code')) then
    raise exception 'rollback refused: report_link / report_code notifications exist; export them first';
  end if;
end;
$$;
alter table public.notification_outbox drop constraint notification_outbox_kind_check;
alter table public.notification_outbox add constraint notification_outbox_kind_check
  check (kind in ('claim_invitation', 'claim_code', 'marks_published', 'marks_corrected', 'test'));
drop table if exists public.guardian_sessions;
drop table if exists public.guardian_report_links;
