-- Learning content and delivery: units, lessons, resources, progress, live sessions, attendance.

-- 9. units: syllabus units per grade
create table public.units (
  id uuid primary key default gen_random_uuid(),
  grade_id uuid not null references public.grades (id) on delete restrict,
  unit_no smallint not null check (unit_no > 0),
  title_en text not null,
  title_si text not null,
  term smallint check (term between 1 and 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (grade_id, unit_no)
);

-- 10. lessons: belong to a class; billing_month decides which monthly fee unlocks them
create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  unit_id uuid references public.units (id) on delete set null,
  title_en text not null,
  title_si text not null,
  summary_en text,
  summary_si text,
  billing_month date not null check (extract(day from billing_month) = 1),
  is_free_preview boolean not null default false,
  sort_order integer not null default 0,
  status public.publish_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lessons_class_month_idx on public.lessons (class_id, billing_month);
create index lessons_unit_idx on public.lessons (unit_id);

-- 11. lesson_resources: videos, PDFs, worksheets, links
create table public.lesson_resources (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  kind public.resource_kind not null,
  title text not null,
  -- Exactly one of storage_path (private bucket object) or external_url is set.
  storage_path text,
  external_url text check (external_url is null or external_url ~ '^https://'),
  video_provider text, -- e.g. 'youtube', 'vimeo', 'bunny'; provider choice is not yet decided
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((storage_path is null) <> (external_url is null))
);
create index lesson_resources_lesson_idx on public.lesson_resources (lesson_id);

-- 12. lesson_progress
create table public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  progress_percent smallint not null default 0 check (progress_percent between 0 and 100),
  last_position_seconds integer not null default 0 check (last_position_seconds >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, lesson_id)
);
create index lesson_progress_lesson_idx on public.lesson_progress (lesson_id);

-- 13. live_sessions: a dated occurrence of a class (online link or physical session)
create table public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  join_url text check (join_url is null or join_url ~ '^https://'),
  recording_lesson_id uuid references public.lessons (id) on delete set null,
  status public.live_session_status not null default 'scheduled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index live_sessions_class_start_idx on public.live_sessions (class_id, starts_at);
create index live_sessions_recording_idx on public.live_sessions (recording_lesson_id);

-- 14. attendance
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  live_session_id uuid references public.live_sessions (id) on delete set null,
  session_date date not null,
  status public.attendance_status not null,
  marked_by uuid references public.profiles (id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, student_id, session_date)
);
create index attendance_student_idx on public.attendance (student_id, session_date);
create index attendance_session_idx on public.attendance (live_session_id);
create index attendance_marked_by_idx on public.attendance (marked_by);

do $$
declare t text;
begin
  foreach t in array array['units','lessons','lesson_resources','lesson_progress','live_sessions','attendance']
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function private.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end;
$$;
