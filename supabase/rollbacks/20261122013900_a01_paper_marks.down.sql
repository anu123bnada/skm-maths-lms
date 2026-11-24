-- Rollback for 20261122013900_a01_paper_marks.sql. NOT part of the migration chain.
-- Refuses while data would be lost: absent / not-submitted rows (marks is null) or any revision
-- history. Export those first. Run in ONE transaction, AFTER rolling back the later migrations.
do $$
begin
  if exists (select 1 from public.results where marks is null) then
    raise exception 'rollback refused: absent or not-submitted results exist (marks is null)';
  end if;
  if exists (select 1 from public.result_revisions) then
    raise exception 'rollback refused: result_revisions holds an audit trail; export it first';
  end if;
end;
$$;

drop policy results_select_own_published on public.results;
create policy results_select_own_published on public.results
  for select to authenticated
  using (student_id = (select auth.uid()) and is_published);

drop trigger results_record_revision on public.results;
drop function private.results_record_revision();
drop trigger results_stamp_publish on public.results;
drop function private.results_stamp_publish();
drop table public.result_revisions;

alter table public.results
  drop constraint results_status_marks_check,
  drop constraint results_pass_marks_check,
  drop constraint results_topic_check;
drop index public.results_published_by_idx;
alter table public.results
  drop column published_by,
  drop column published_at,
  drop column mark_status,
  drop column topic,
  drop column pass_marks,
  drop column assessment_type;
alter table public.results alter column marks set not null;
drop type public.mark_status;
drop type public.paper_assessment_type;
