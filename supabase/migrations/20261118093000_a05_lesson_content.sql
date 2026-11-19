-- Agent 05 (learning content): tighter rules for lesson resources, a publish timestamp,
-- and one function that records lesson progress so it can only move forward.
-- Alters only tables this module owns (lessons, lesson_resources, lesson_progress).

-- 1. A file resource must live in its own lesson's folder of the private `lesson-files` bucket
--    (path convention `<lesson_id>/<file>`). Stops a resource pointing at another lesson's file
--    or at a path with `..`. NOT VALID: new and changed rows are checked, old rows are left alone.
alter table public.lesson_resources
  add constraint lesson_resources_path_in_lesson_folder
  check (
    storage_path is null
    or (storage_path like (lesson_id::text || '/%') and storage_path !~ '(^|/)\.\.(/|$)')
  ) not valid;

-- 2. Videos are links to an approved external host, never files in our own storage.
--    The app also checks the host; this is the database-side backstop.
alter table public.lesson_resources
  add constraint lesson_resources_video_is_external
  check (kind <> 'video' or (storage_path is null and external_url is not null)) not valid;

alter table public.lesson_resources
  add constraint lesson_resources_video_provider_allowed
  check (video_provider is null or video_provider in ('youtube', 'vimeo')) not valid;

-- 3. published_at is set when a lesson is first published, and never by the client.
create function private.lessons_set_published_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' then
    if tg_op = 'INSERT' then
      new.published_at := coalesce(new.published_at, now());
    else
      new.published_at := coalesce(old.published_at, now());
    end if;
  elsif tg_op = 'UPDATE' then
    new.published_at := old.published_at;
  end if;
  return new;
end;
$$;

-- Postgres grants EXECUTE to PUBLIC by default; a trigger function needs no caller grant.
revoke all on function private.lessons_set_published_at() from public, anon, authenticated;

create trigger lessons_set_published_at
  before insert or update on public.lessons
  for each row execute function private.lessons_set_published_at();

-- 4. Progress only moves forward. SECURITY INVOKER on purpose: the caller's RLS decides, so a
--    student can record progress only for a lesson they can access (enrolled, paid month, or free).
create function public.record_lesson_progress(
  p_lesson_id uuid,
  p_percent integer,
  p_position_seconds integer,
  p_complete boolean default false
)
returns public.lesson_progress
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_percent smallint := least(greatest(coalesce(p_percent, 0), 0), 100);
  v_position integer := greatest(coalesce(p_position_seconds, 0), 0);
  v_row public.lesson_progress;
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_complete then
    v_percent := 100;
  end if;

  insert into public.lesson_progress as lp
    (student_id, lesson_id, progress_percent, last_position_seconds, completed_at)
  values
    ((select auth.uid()), p_lesson_id, v_percent, v_position,
     case when p_complete then now() else null end)
  on conflict (student_id, lesson_id) do update
    set progress_percent = greatest(lp.progress_percent, excluded.progress_percent),
        last_position_seconds = excluded.last_position_seconds,
        completed_at = coalesce(lp.completed_at, excluded.completed_at)
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.record_lesson_progress(uuid, integer, integer, boolean) from public, anon;
grant execute on function public.record_lesson_progress(uuid, integer, integer, boolean) to authenticated;
