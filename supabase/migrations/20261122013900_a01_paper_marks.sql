-- Paper-class marks: extends public.results (no parallel table).
--   * assessment type (daily, weekly, monthly, term, custom), optional topic, pass mark
--   * total mark = max_marks (already present)
--   * mark_status distinguishes graded (incl. a real zero) from absent and not submitted
--   * published_at / published_by recorded when a result becomes visible
--   * result_revisions: append-only trail of every change to a PUBLISHED mark
-- Additive only. Existing rows keep their meaning: status 'graded', type derived from exam_kind.

create type public.paper_assessment_type as enum ('daily', 'weekly', 'monthly', 'term', 'custom');
create type public.mark_status as enum ('graded', 'absent', 'not_submitted');

alter table public.results
  add column assessment_type public.paper_assessment_type not null default 'custom',
  add column pass_marks numeric(6, 2),
  add column topic text,
  add column mark_status public.mark_status not null default 'graded',
  add column published_at timestamptz,
  add column published_by uuid references public.profiles (id) on delete set null;

alter table public.results alter column marks drop not null;

alter table public.results
  add constraint results_status_marks_check check (
    (mark_status = 'graded' and marks is not null)
    or (mark_status <> 'graded' and marks is null)
  ),
  add constraint results_pass_marks_check check (
    pass_marks is null or (pass_marks >= 0 and pass_marks <= max_marks)
  ),
  add constraint results_topic_check check (
    topic is null or (length(btrim(topic)) between 1 and 200)
  );

create index results_published_by_idx on public.results (published_by);

-- Backfill without writing hundreds of audit rows for a data-shape change.
alter table public.results disable trigger user;
update public.results
set assessment_type = case exam_kind
      when 'monthly_paper' then 'monthly'::public.paper_assessment_type
      when 'term_test' then 'term'::public.paper_assessment_type
      else 'custom'::public.paper_assessment_type
    end,
    published_at = case when is_published then updated_at end;
alter table public.results enable trigger user;

-- Stamp who published and when.
create function private.results_stamp_publish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not old.is_published) then
    new.published_at := now();
    new.published_by := (select p.id from public.profiles p where p.id = (select auth.uid()));
  elsif not new.is_published then
    new.published_at := null;
    new.published_by := null;
  end if;
  return new;
end;
$$;
revoke all on function private.results_stamp_publish() from public, anon, authenticated;

create trigger results_stamp_publish
  before insert or update on public.results
  for each row execute function private.results_stamp_publish();

-- Trail for edits to published marks.
create table public.result_revisions (
  id bigint generated always as identity primary key,
  result_id uuid not null,
  student_id uuid not null,
  class_id uuid not null,
  title text not null,
  exam_date date not null,
  action text not null check (action in ('UPDATE', 'DELETE')),
  old_marks numeric(6, 2),
  new_marks numeric(6, 2),
  old_status public.mark_status not null,
  new_status public.mark_status,
  old_max_marks numeric(6, 2) not null,
  new_max_marks numeric(6, 2),
  old_pass_marks numeric(6, 2),
  new_pass_marks numeric(6, 2),
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz not null default now()
);
create index result_revisions_result_idx on public.result_revisions (result_id, changed_at desc);
create index result_revisions_class_idx on public.result_revisions (class_id, exam_date);
create index result_revisions_student_idx on public.result_revisions (student_id);
create index result_revisions_changed_by_idx on public.result_revisions (changed_by);

alter table public.result_revisions enable row level security;
revoke all on public.result_revisions from anon, authenticated;
grant select on public.result_revisions to authenticated;
create policy result_revisions_staff_select on public.result_revisions
  for select to authenticated using ((select private.is_staff()));

create function private.results_record_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select p.id from public.profiles p where p.id = (select auth.uid()));
begin
  if tg_op = 'DELETE' then
    if old.is_published then
      insert into public.result_revisions (
        result_id, student_id, class_id, title, exam_date, action,
        old_marks, old_status, old_max_marks, old_pass_marks, changed_by)
      values (old.id, old.student_id, old.class_id, old.title, old.exam_date, 'DELETE',
        old.marks, old.mark_status, old.max_marks, old.pass_marks, actor);
    end if;
    return null;
  end if;

  if old.is_published and (
       old.marks is distinct from new.marks
    or old.mark_status is distinct from new.mark_status
    or old.max_marks is distinct from new.max_marks
    or old.pass_marks is distinct from new.pass_marks
  ) then
    insert into public.result_revisions (
      result_id, student_id, class_id, title, exam_date, action,
      old_marks, new_marks, old_status, new_status,
      old_max_marks, new_max_marks, old_pass_marks, new_pass_marks, changed_by)
    values (old.id, old.student_id, old.class_id, old.title, old.exam_date, 'UPDATE',
      old.marks, new.marks, old.mark_status, new.mark_status,
      old.max_marks, new.max_marks, old.pass_marks, new.pass_marks, actor);
  end if;
  return null;
end;
$$;
revoke all on function private.results_record_revision() from public, anon, authenticated;

create trigger results_record_revision
  after update or delete on public.results
  for each row execute function private.results_record_revision();

-- Students see only real marks for now: absent / not-submitted rows stay staff-side
-- until the guardian-report phase defines how those are shown.
drop policy results_select_own_published on public.results;
create policy results_select_own_published on public.results
  for select to authenticated
  using (student_id = (select auth.uid()) and is_published and mark_status = 'graded');
