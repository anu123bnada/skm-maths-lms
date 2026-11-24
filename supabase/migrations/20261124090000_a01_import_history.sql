-- Import history and a transactional student import.
--  * import_batches: one row per CSV/XLSX import (who, what kind, how many rows). No file contents.
--  * admin_import_students(): creates every student in ONE transaction (all or nothing), by calling
--    admin_create_student for each row; staff only.
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('marks', 'students')),
  source_format text not null check (source_format in ('csv', 'xlsx', 'paste')),
  file_name text check (file_name is null or char_length(file_name) <= 200),
  class_id uuid references public.classes (id) on delete set null,
  rows_read integer not null check (rows_read >= 0),
  rows_applied integer not null check (rows_applied >= 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index import_batches_created_idx on public.import_batches (created_at desc);
create index import_batches_created_by_idx on public.import_batches (created_by);
create index import_batches_class_idx on public.import_batches (class_id);

alter table public.import_batches enable row level security;
revoke all on public.import_batches from anon, authenticated;
grant select, insert on public.import_batches to authenticated;
create policy import_batches_staff_select on public.import_batches
  for select to authenticated using ((select private.is_staff()));
create policy import_batches_staff_insert on public.import_batches
  for insert to authenticated
  with check ((select private.is_staff()) and created_by = (select auth.uid()));

create function public.admin_import_students(p_rows jsonb, p_academic_year_id uuid)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := '{}';
  v_row jsonb;
  v_index integer := 0;
begin
  if not private.is_staff() then
    raise exception 'only staff can import students' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0
     or jsonb_array_length(p_rows) > 1000 then
    raise exception 'between 1 and 1000 rows are required' using errcode = '22023';
  end if;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_index := v_index + 1;
    begin
      v_ids := v_ids || public.admin_create_student(
        v_row ->> 'full_name',
        nullif(v_row ->> 'admission_no', ''),
        (v_row ->> 'grade_id')::uuid,
        p_academic_year_id,
        nullif(v_row ->> 'school', ''),
        nullif(v_row ->> 'student_phone', ''),
        v_row ->> 'guardian_name',
        nullif(v_row ->> 'guardian_relationship', ''),
        v_row ->> 'guardian_phone',
        nullif(v_row ->> 'guardian_whatsapp', ''),
        nullif(v_row ->> 'guardian_email', ''),
        false
      );
    exception when others then
      -- Abort the whole import and say which row failed.
      raise exception 'row %: %', v_index, sqlerrm using errcode = sqlstate;
    end;
  end loop;
  return v_ids;
end;
$$;
revoke all on function public.admin_import_students(jsonb, uuid) from public, anon;
grant execute on function public.admin_import_students(jsonb, uuid) to authenticated;
