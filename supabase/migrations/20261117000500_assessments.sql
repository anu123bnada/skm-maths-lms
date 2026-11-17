-- Assessments: online quizzes/papers, questions, attempts, answers, and recorded exam results.

-- 18. assessments
create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  unit_id uuid references public.units (id) on delete set null,
  kind public.assessment_kind not null default 'quiz',
  title_en text not null,
  title_si text not null,
  instructions_en text,
  instructions_si text,
  billing_month date not null check (extract(day from billing_month) = 1),
  duration_minutes integer check (duration_minutes is null or duration_minutes > 0),
  max_attempts smallint not null default 1 check (max_attempts > 0),
  opens_at timestamptz,
  closes_at timestamptz,
  show_answers_after_submit boolean not null default false,
  status public.publish_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (closes_at is null or opens_at is null or closes_at > opens_at)
);
create index assessments_class_idx on public.assessments (class_id, billing_month);
create index assessments_unit_idx on public.assessments (unit_id);

-- 19. questions
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  kind public.question_kind not null default 'mcq',
  body_en text,
  body_si text,
  image_path text,
  marks numeric(6, 2) not null default 1 check (marks > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (body_en is not null or body_si is not null or image_path is not null)
);
create index questions_assessment_idx on public.questions (assessment_id, sort_order);

-- 20. question_options: MCQ choices. Deliberately has NO "is_correct" column:
-- students can read this table, so the key lives in question_answer_keys.
create table public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  label text not null check (char_length(label) <= 4), -- 'A', 'B', '1' ...
  body_en text,
  body_si text,
  image_path text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (question_id, label),
  -- Lets other tables reference (question_id, id) to prove an option belongs to a question.
  unique (question_id, id)
);

-- Supporting: answer keys, readable by staff only (and by grading functions)
create table public.question_answer_keys (
  question_id uuid primary key references public.questions (id) on delete cascade,
  correct_option_id uuid,
  accepted_answers text[], -- for short_answer questions; compared case-insensitively, trimmed
  explanation_en text,
  explanation_si text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (question_id, correct_option_id)
    references public.question_options (question_id, id) on delete cascade
);
create index question_answer_keys_option_idx on public.question_answer_keys (question_id, correct_option_id);

-- 21. assessment_attempts: created and finalised only through RPCs (see functions migration)
create table public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  attempt_no smallint not null check (attempt_no > 0),
  status public.attempt_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  expires_at timestamptz,
  submitted_at timestamptz,
  score numeric(8, 2) check (score is null or score >= 0),
  max_score numeric(8, 2) check (max_score is null or max_score >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assessment_id, student_id, attempt_no)
);
create index assessment_attempts_student_idx on public.assessment_attempts (student_id);
-- Only one open attempt per student per assessment.
create unique index assessment_attempts_one_open_idx
  on public.assessment_attempts (assessment_id, student_id) where status = 'in_progress';

-- 22. attempt_answers
create table public.attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.assessment_attempts (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  selected_option_id uuid,
  answer_text text check (char_length(answer_text) <= 5000),
  is_correct boolean,              -- set by grading only
  marks_awarded numeric(6, 2) check (marks_awarded is null or marks_awarded >= 0),
  graded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (attempt_id, question_id),
  foreign key (question_id, selected_option_id)
    references public.question_options (question_id, id) on delete set null (selected_option_id)
);
create index attempt_answers_question_idx on public.attempt_answers (question_id, selected_option_id);
create index attempt_answers_graded_by_idx on public.attempt_answers (graded_by);

create trigger attempt_answers_protect_columns
  before update on public.attempt_answers
  for each row execute function private.protect_columns(
    'staff', 'attempt_id', 'question_id', 'is_correct', 'marks_awarded', 'graded_by');

-- 23. results: marks for papers/exams held outside the online assessment engine
create table public.results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  assessment_id uuid references public.assessments (id) on delete set null,
  exam_kind public.exam_kind not null,
  title text not null,
  exam_date date not null,
  marks numeric(6, 2) not null check (marks >= 0),
  max_marks numeric(6, 2) not null default 100 check (max_marks > 0),
  grade_letter text check (grade_letter is null or grade_letter in ('A', 'B', 'C', 'S', 'W')),
  class_rank integer check (class_rank is null or class_rank > 0),
  is_published boolean not null default false,
  entered_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (marks <= max_marks),
  unique (student_id, class_id, title, exam_date)
);
create index results_class_idx on public.results (class_id, exam_date);
create index results_assessment_idx on public.results (assessment_id);
create index results_entered_by_idx on public.results (entered_by);

do $$
declare t text;
begin
  foreach t in array array['assessments','questions','question_options','question_answer_keys',
                           'assessment_attempts','attempt_answers','results']
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function private.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end;
$$;
