-- Rollback for 20261124100000_a01_result_feedback.sql. NOT part of the migration chain.
-- Refuses if any feedback exists (export it first).
do $$
begin
  if exists (select 1 from public.results where teacher_feedback is not null) then
    raise exception 'rollback refused: teacher feedback exists; export it first';
  end if;
end;
$$;
alter table public.results drop column if exists teacher_feedback;
