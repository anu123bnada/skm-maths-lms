-- Academic structure: years, grades, venues, classes, schedules, students, guardians, enrollments.

-- 2. academic_years
create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  label text not null unique check (char_length(label) between 1 and 40),
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on > starts_on)
);
-- At most one current year.
create unique index academic_years_one_current_idx on public.academic_years (is_current) where is_current;

-- 3. grades (Grade 6 - 11)
create table public.grades (
  id uuid primary key default gen_random_uuid(),
  level smallint not null unique check (level between 6 and 11),
  name_en text not null,
  name_si text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Supporting: venues for physical classes
create table public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  town text not null,
  address text,
  map_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. classes: a teachable group, e.g. "Grade 10 - 2027 - Online"
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years (id) on delete restrict,
  grade_id uuid not null references public.grades (id) on delete restrict,
  venue_id uuid references public.venues (id) on delete set null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_en text not null,
  title_si text not null,
  description_en text,
  description_si text,
  mode public.class_mode not null,
  medium public.locale_code not null default 'si',
  capacity integer check (capacity is null or capacity > 0),
  status public.publish_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Physical and hybrid classes need a venue.
  check (mode = 'online' or venue_id is not null)
);
create index classes_grade_idx on public.classes (grade_id);
create index classes_year_idx on public.classes (academic_year_id);
create index classes_venue_idx on public.classes (venue_id);

-- 5. class_schedules: the recurring weekly timetable
create table public.class_schedules (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6), -- 0 = Sunday
  starts_at time not null,
  ends_at time not null,
  note_en text,
  note_si text,
  effective_from date,
  effective_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (effective_until is null or effective_from is null or effective_until >= effective_from),
  unique (class_id, day_of_week, starts_at)
);

-- 6. students: 1:1 extension of a profile (students.id = profiles.id = auth.users.id)
create table public.students (
  id uuid primary key references public.profiles (id) on delete cascade,
  admission_no text unique,
  grade_id uuid references public.grades (id) on delete set null,
  school text check (char_length(school) <= 160),
  date_of_birth date check (date_of_birth is null or date_of_birth > date '1990-01-01'),
  district text,
  address text,
  whatsapp_phone text check (whatsapp_phone is null or whatsapp_phone ~ '^\+?[0-9]{9,15}$'),
  status public.student_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index students_grade_idx on public.students (grade_id);
create index students_status_idx on public.students (status);

create trigger students_protect_columns
  before update on public.students
  for each row execute function private.protect_columns('staff', 'admission_no', 'status');

-- Supporting: staff-only notes about a student. A separate table because RLS cannot
-- hide a single column, and the student can read their own students row.
create table public.student_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index student_notes_student_idx on public.student_notes (student_id);
create index student_notes_author_idx on public.student_notes (author_id);

-- 7. guardians: parent / guardian contacts (no login)
create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 120),
  relationship text not null default 'parent',
  phone text not null check (phone ~ '^\+?[0-9]{9,15}$'),
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index guardians_student_idx on public.guardians (student_id);
create unique index guardians_one_primary_idx on public.guardians (student_id) where is_primary;

-- 8. enrollments
create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete restrict,
  status public.enrollment_status not null default 'pending',
  enrolled_on date not null default current_date,
  ended_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, class_id),
  check (ended_on is null or ended_on >= enrolled_on)
);
create index enrollments_class_idx on public.enrollments (class_id);
create index enrollments_student_status_idx on public.enrollments (student_id, status);

do $$
declare t text;
begin
  foreach t in array array['academic_years','grades','venues','classes','class_schedules','students','student_notes','guardians','enrollments']
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function private.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end;
$$;
