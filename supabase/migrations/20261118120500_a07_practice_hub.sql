-- Mathematics Practice Hub (Agent 07): grade-wise question bank, past-paper records,
-- timed MCQ quizzes with server-side scoring, attempt history and progress.
--
-- Only NEW objects, all prefixed practice_. No existing table is altered.
--
-- Design rules
--   * Question content is entered by staff. Nothing here ships any official paper content.
--   * Students never read the answer key tables. Keys come back only through
--     practice_attempt_review(), and only after the attempt is finished.
--   * Students never write attempt tables directly. Every write goes through a SECURITY
--     DEFINER function that checks ownership, status and the time limit.
--   * MCQ questions are scored automatically. Written questions are NOT: the answer is
--     stored, counted as "awaiting marking", and a teacher marks it with practice_mark_answer().
--   * Who may use the bank is decided in ONE place: private.practice_can_access().
--
-- NOTE ON GRANTS: Supabase grants new tables and functions to anon/authenticated by default.
-- Every object here revokes that and grants explicitly.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.practice_difficulty as enum ('easy', 'medium', 'hard');
create type public.practice_question_kind as enum ('mcq', 'written');
create type public.practice_paper_kind as enum ('past_paper', 'model_paper', 'teacher_set');
-- submitted = finished but some written answers still await a teacher; graded = fully marked.
create type public.practice_attempt_status as enum ('in_progress', 'submitted', 'graded');

-- ---------------------------------------------------------------------------
-- The single place that decides who may use the Practice Hub for a grade.
-- Current rule (release plan decision 2, revised): an ACTIVE student practises the bank for
-- their OWN grade. No payment check. Change this function to change the rule everywhere.
-- ---------------------------------------------------------------------------
create function private.practice_can_access(p_student_id uuid, p_grade_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_student_id is not null and exists (
    select 1
    from public.students s
    join public.profiles p on p.id = s.id
    where s.id = p_student_id
      and s.status = 'active'
      and p.is_active
      and s.grade_id = p_grade_id
  )
$$;

-- ---------------------------------------------------------------------------
-- Content tables (staff manage; students read published topics/papers of their grade)
-- ---------------------------------------------------------------------------
create table public.practice_topics (
  id uuid primary key default gen_random_uuid(),
  grade_id uuid not null references public.grades (id) on delete restrict,
  name_en text not null check (char_length(name_en) between 1 and 120),
  name_si text not null check (char_length(name_si) between 1 and 120),
  sort_order integer not null default 0,
  status public.publish_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (grade_id, name_en),
  unique (id, grade_id)
);
create index practice_topics_grade_idx on public.practice_topics (grade_id, sort_order);

-- A paper is a named set of questions. Staff enter the questions themselves; the row only
-- records where the paper came from. source_note is free text typed by staff.
create table public.practice_papers (
  id uuid primary key default gen_random_uuid(),
  grade_id uuid not null references public.grades (id) on delete restrict,
  kind public.practice_paper_kind not null default 'past_paper',
  exam_year smallint check (exam_year is null or exam_year between 1990 and 2100),
  title_en text not null check (char_length(title_en) between 1 and 160),
  title_si text not null check (char_length(title_si) between 1 and 160),
  source_note text check (source_note is null or char_length(source_note) <= 300),
  duration_minutes integer check (duration_minutes is null or duration_minutes between 1 and 300),
  status public.publish_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'past_paper' or exam_year is not null),
  unique (id, grade_id)
);
create index practice_papers_grade_idx on public.practice_papers (grade_id, exam_year desc);

create table public.practice_questions (
  id uuid primary key default gen_random_uuid(),
  grade_id uuid not null references public.grades (id) on delete restrict,
  topic_id uuid not null,
  paper_id uuid,
  paper_question_no smallint check (paper_question_no is null or paper_question_no > 0),
  kind public.practice_question_kind not null default 'mcq',
  difficulty public.practice_difficulty not null default 'medium',
  body_en text check (body_en is null or char_length(body_en) <= 4000),
  body_si text check (body_si is null or char_length(body_si) <= 4000),
  image_path text check (image_path is null or char_length(image_path) <= 300),
  marks numeric(5, 2) not null default 1 check (marks > 0 and marks <= 100),
  source_note text check (source_note is null or char_length(source_note) <= 300),
  status public.publish_status not null default 'draft',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (body_en is not null or body_si is not null or image_path is not null),
  check (paper_id is not null or paper_question_no is null),
  -- Topic and paper must belong to the same grade as the question.
  foreign key (topic_id, grade_id) references public.practice_topics (id, grade_id) on delete restrict,
  foreign key (paper_id, grade_id) references public.practice_papers (id, grade_id) on delete restrict,
  unique (paper_id, paper_question_no)
);
create index practice_questions_topic_idx on public.practice_questions (topic_id, status, difficulty);
create index practice_questions_paper_idx on public.practice_questions (paper_id, paper_question_no);
create index practice_questions_paper_grade_idx on public.practice_questions (paper_id, grade_id);
create index practice_questions_grade_idx on public.practice_questions (grade_id, topic_id);
create index practice_questions_created_by_idx on public.practice_questions (created_by);

-- MCQ choices. No "is correct" column: the key lives in practice_answer_keys.
create table public.practice_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.practice_questions (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 4),
  body_en text check (body_en is null or char_length(body_en) <= 1000),
  body_si text check (body_si is null or char_length(body_si) <= 1000),
  image_path text check (image_path is null or char_length(image_path) <= 300),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (body_en is not null or body_si is not null or image_path is not null),
  unique (question_id, label),
  unique (question_id, id)
);

-- Staff only. Deleting the option that is the key clears correct_option_id (and the live-question
-- guard below refuses that for a published question).
create table public.practice_answer_keys (
  question_id uuid primary key references public.practice_questions (id) on delete cascade,
  correct_option_id uuid,
  explanation_en text check (explanation_en is null or char_length(explanation_en) <= 4000),
  explanation_si text check (explanation_si is null or char_length(explanation_si) <= 4000),
  model_answer_en text check (model_answer_en is null or char_length(model_answer_en) <= 4000),
  model_answer_si text check (model_answer_si is null or char_length(model_answer_si) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (question_id, correct_option_id)
    references public.practice_options (question_id, id) on delete set null (correct_option_id)
);
create index practice_answer_keys_option_idx on public.practice_answer_keys (question_id, correct_option_id);

-- ---------------------------------------------------------------------------
-- Attempt tables (written only by the functions below)
-- ---------------------------------------------------------------------------
create table public.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  grade_id uuid not null references public.grades (id) on delete restrict,
  scope text not null check (scope in ('topic', 'paper')),
  topic_id uuid references public.practice_topics (id) on delete restrict,
  paper_id uuid references public.practice_papers (id) on delete restrict,
  difficulty public.practice_difficulty, -- topic quizzes may be limited to one level
  status public.practice_attempt_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  expires_at timestamptz,                 -- null = untimed
  submitted_at timestamptz,
  timed_out boolean not null default false,
  -- Automatic part (MCQ) and manual part (written) are kept apart on purpose.
  auto_score numeric(8, 2) not null default 0,
  auto_max numeric(8, 2) not null default 0,
  manual_score numeric(8, 2) not null default 0,
  manual_max numeric(8, 2) not null default 0,
  manual_pending integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope = 'topic' and topic_id is not null and paper_id is null)
      or (scope = 'paper' and paper_id is not null and topic_id is null)),
  check (expires_at is null or expires_at > started_at)
);
create index practice_attempts_student_idx on public.practice_attempts (student_id, started_at desc);
create index practice_attempts_topic_idx on public.practice_attempts (topic_id);
create index practice_attempts_paper_idx on public.practice_attempts (paper_id);
create index practice_attempts_grade_idx on public.practice_attempts (grade_id);
create index practice_attempts_pending_idx on public.practice_attempts (status) where status = 'submitted';
-- One open attempt per student keeps resume behaviour simple and unambiguous.
create unique index practice_attempts_one_open_idx
  on public.practice_attempts (student_id) where status = 'in_progress';

-- The frozen question set of an attempt, with the marks as they were when it started.
create table public.practice_attempt_questions (
  attempt_id uuid not null references public.practice_attempts (id) on delete cascade,
  question_id uuid not null references public.practice_questions (id) on delete restrict,
  position smallint not null check (position > 0),
  marks numeric(5, 2) not null check (marks > 0),
  primary key (attempt_id, question_id),
  unique (attempt_id, position)
);
create index practice_attempt_questions_question_idx on public.practice_attempt_questions (question_id);

create table public.practice_attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null,
  question_id uuid not null,
  selected_option_id uuid,
  answer_text text check (answer_text is null or char_length(answer_text) <= 5000),
  is_correct boolean,                       -- MCQ: set when the attempt is submitted. Written: set by the marker.
  marks_awarded numeric(5, 2) check (marks_awarded is null or marks_awarded >= 0),
  graded_by uuid references public.profiles (id) on delete set null, -- null = automatic
  graded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (attempt_id, question_id),
  foreign key (attempt_id, question_id)
    references public.practice_attempt_questions (attempt_id, question_id) on delete cascade,
  foreign key (question_id, selected_option_id)
    references public.practice_options (question_id, id) on delete set null (selected_option_id)
);
create index practice_attempt_answers_question_idx
  on public.practice_attempt_answers (question_id, selected_option_id);
create index practice_attempt_answers_graded_by_idx on public.practice_attempt_answers (graded_by);

do $$
declare t text;
begin
  foreach t in array array['practice_topics','practice_papers','practice_questions','practice_options',
                           'practice_answer_keys','practice_attempts','practice_attempt_answers']
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function private.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
  -- Audit the content a student is marked against. Attempt tables are too chatty to audit.
  foreach t in array array['practice_topics','practice_papers','practice_questions','practice_answer_keys']
  loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function private.write_audit_log()',
      t || '_audit', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Content integrity: a published MCQ must be answerable, and stay answerable.
-- ---------------------------------------------------------------------------
create function private.practice_question_is_ready(p_question_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select q.kind = 'written'
      or (
        (select count(*) from public.practice_options o where o.question_id = q.id) >= 2
        and exists (select 1 from public.practice_answer_keys k
                    where k.question_id = q.id and k.correct_option_id is not null)
      )
  from public.practice_questions q
  where q.id = p_question_id
$$;

create function private.practice_question_publish_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A written question needs nothing more. On INSERT the row does not exist yet, so an MCQ
  -- inserted as published is never ready (it cannot have options yet): create it as a draft.
  if new.status = 'published' and new.kind = 'mcq'
     and not coalesce(private.practice_question_is_ready(new.id), false) then
    raise exception 'practice_question_not_ready' using errcode = 'P0001',
      detail = 'A published multiple-choice question needs at least two options and a correct answer.';
  end if;
  return new;
end;
$$;

create trigger practice_questions_publish_guard
  before insert or update of status, kind on public.practice_questions
  for each row execute function private.practice_question_publish_guard();

-- Removing an option or the key from a live question must not leave it unanswerable.
create function private.practice_live_question_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_question_id uuid := coalesce(old.question_id, new.question_id);
begin
  if exists (select 1 from public.practice_questions q where q.id = v_question_id and q.status = 'published') then
    if tg_op = 'DELETE' then
      -- The question row still exists, so this is a direct delete, not a cascade from the question.
      if tg_table_name = 'practice_answer_keys' then
        raise exception 'practice_question_live' using errcode = 'P0001',
          detail = 'Unpublish the question before removing its answer key.';
      end if;
      if (select count(*) from public.practice_options o where o.question_id = v_question_id) <= 2 then
        raise exception 'practice_question_live' using errcode = 'P0001',
          detail = 'A published question keeps at least two options. Unpublish it first.';
      end if;
    elsif new.correct_option_id is null and exists (
      select 1 from public.practice_questions q where q.id = new.question_id and q.kind = 'mcq') then
      raise exception 'practice_question_live' using errcode = 'P0001',
        detail = 'A published multiple-choice question needs a correct answer.';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger practice_options_live_guard
  before delete on public.practice_options
  for each row execute function private.practice_live_question_guard();
create trigger practice_answer_keys_live_guard
  before delete or update on public.practice_answer_keys
  for each row execute function private.practice_live_question_guard();

-- ---------------------------------------------------------------------------
-- RLS and privileges
-- ---------------------------------------------------------------------------
revoke all on
  public.practice_topics, public.practice_papers, public.practice_questions, public.practice_options,
  public.practice_answer_keys, public.practice_attempts, public.practice_attempt_questions,
  public.practice_attempt_answers
from anon, authenticated;

-- Staff manage content through RLS; everyone else is limited by the policies below.
grant select, insert, update, delete on
  public.practice_topics, public.practice_papers, public.practice_questions, public.practice_options,
  public.practice_answer_keys
to authenticated;
-- Attempt tables are read-only for every API caller; the functions below write them.
grant select on
  public.practice_attempts, public.practice_attempt_questions, public.practice_attempt_answers
to authenticated;
grant all on
  public.practice_topics, public.practice_papers, public.practice_questions, public.practice_options,
  public.practice_answer_keys, public.practice_attempts, public.practice_attempt_questions,
  public.practice_attempt_answers
to service_role;

alter table public.practice_topics enable row level security;
alter table public.practice_papers enable row level security;
alter table public.practice_questions enable row level security;
alter table public.practice_options enable row level security;
alter table public.practice_answer_keys enable row level security;
alter table public.practice_attempts enable row level security;
alter table public.practice_attempt_questions enable row level security;
alter table public.practice_attempt_answers enable row level security;

do $$
declare t text;
begin
  foreach t in array array['practice_topics','practice_papers','practice_questions','practice_options',
                           'practice_answer_keys','practice_attempts','practice_attempt_questions',
                           'practice_attempt_answers']
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using ((select private.is_staff()))',
      t || '_staff_select', t);
  end loop;
  foreach t in array array['practice_topics','practice_papers','practice_questions','practice_options',
                           'practice_answer_keys']
  loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using ((select private.is_staff())) with check ((select private.is_staff()))',
      t || '_staff_write', t);
  end loop;
end;
$$;

create policy practice_topics_student_select on public.practice_topics
  for select to authenticated
  using (status = 'published' and private.practice_can_access((select auth.uid()), grade_id));

create policy practice_papers_student_select on public.practice_papers
  for select to authenticated
  using (status = 'published' and private.practice_can_access((select auth.uid()), grade_id));

-- A student reads a question only as part of one of their own attempts.
create function private.practice_in_own_attempt(p_question_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.practice_attempt_questions aq
    join public.practice_attempts a on a.id = aq.attempt_id
    where aq.question_id = p_question_id and a.student_id = (select auth.uid())
  )
$$;

create policy practice_questions_student_select on public.practice_questions
  for select to authenticated using (private.practice_in_own_attempt(id));
create policy practice_options_student_select on public.practice_options
  for select to authenticated using (private.practice_in_own_attempt(question_id));
-- practice_answer_keys: staff only. There is deliberately no student policy.

create policy practice_attempts_student_select on public.practice_attempts
  for select to authenticated using (student_id = (select auth.uid()));
create policy practice_attempt_questions_student_select on public.practice_attempt_questions
  for select to authenticated
  using (exists (select 1 from public.practice_attempts a
                 where a.id = attempt_id and a.student_id = (select auth.uid())));
create policy practice_attempt_answers_student_select on public.practice_attempt_answers
  for select to authenticated
  using (exists (select 1 from public.practice_attempts a
                 where a.id = attempt_id and a.student_id = (select auth.uid())));

grant execute on function private.practice_in_own_attempt(uuid) to authenticated;
grant execute on function private.practice_can_access(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Scoring. Internal: callers go through practice_submit_attempt / practice_mark_answer.
-- Recomputes every total from the rows, so it is safe to call at any time.
-- ---------------------------------------------------------------------------
create function private.practice_rescore(p_attempt_id uuid)
returns public.practice_attempts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.practice_attempts%rowtype;
begin
  update public.practice_attempts t
  set
    auto_score = coalesce((
      select sum(a.marks_awarded)
      from public.practice_attempt_answers a
      join public.practice_questions q on q.id = a.question_id
      where a.attempt_id = t.id and q.kind = 'mcq'), 0),
    auto_max = coalesce((
      select sum(aq.marks)
      from public.practice_attempt_questions aq
      join public.practice_questions q on q.id = aq.question_id
      where aq.attempt_id = t.id and q.kind = 'mcq'), 0),
    manual_score = coalesce((
      select sum(a.marks_awarded)
      from public.practice_attempt_answers a
      join public.practice_questions q on q.id = a.question_id
      where a.attempt_id = t.id and q.kind = 'written'), 0),
    manual_max = coalesce((
      select sum(aq.marks)
      from public.practice_attempt_questions aq
      join public.practice_questions q on q.id = aq.question_id
      where aq.attempt_id = t.id and q.kind = 'written'), 0),
    manual_pending = (
      select count(*)
      from public.practice_attempt_answers a
      join public.practice_questions q on q.id = a.question_id
      where a.attempt_id = t.id and q.kind = 'written' and a.marks_awarded is null)
  where t.id = p_attempt_id
  returning * into v_attempt;

  update public.practice_attempts t
  set status = case when v_attempt.manual_pending = 0 then 'graded' else 'submitted' end::public.practice_attempt_status
  where t.id = p_attempt_id and t.status <> 'in_progress'
  returning * into v_attempt;

  return v_attempt;
end;
$$;

-- Ends an attempt: marks every MCQ against the key, files blank written answers at zero,
-- leaves non-blank written answers for a teacher, then totals everything.
create function private.practice_finalize(p_attempt_id uuid)
returns public.practice_attempts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.practice_attempts%rowtype;
begin
  select * into v_attempt from public.practice_attempts where id = p_attempt_id for update;
  if not found then
    raise exception 'practice_attempt_not_found' using errcode = 'P0002';
  end if;
  if v_attempt.status <> 'in_progress' then
    return v_attempt; -- idempotent
  end if;

  -- Every MCQ gets a row, so unanswered questions are scored (0) and shown in the review.
  insert into public.practice_attempt_answers (attempt_id, question_id)
  select aq.attempt_id, aq.question_id
  from public.practice_attempt_questions aq
  where aq.attempt_id = p_attempt_id
  on conflict (attempt_id, question_id) do nothing;

  update public.practice_attempt_answers a
  set
    is_correct = g.is_correct,
    marks_awarded = case when g.is_correct then g.marks else 0 end,
    graded_at = now()
  from (
    select
      ans.id as answer_id,
      aq.marks,
      coalesce(ans.selected_option_id is not null and ans.selected_option_id = k.correct_option_id, false) as is_correct
    from public.practice_attempt_answers ans
    join public.practice_attempt_questions aq on aq.attempt_id = ans.attempt_id and aq.question_id = ans.question_id
    join public.practice_questions q on q.id = ans.question_id and q.kind = 'mcq'
    left join public.practice_answer_keys k on k.question_id = q.id
    where ans.attempt_id = p_attempt_id
  ) g
  where a.id = g.answer_id;

  -- A written question left blank has nothing to mark.
  update public.practice_attempt_answers a
  set is_correct = false, marks_awarded = 0, graded_at = now()
  from public.practice_questions q
  where a.attempt_id = p_attempt_id and q.id = a.question_id and q.kind = 'written'
    and btrim(coalesce(a.answer_text, '')) = '';

  update public.practice_attempts
  set status = 'submitted',
      submitted_at = now(),
      timed_out = (expires_at is not null and now() > expires_at)
  where id = p_attempt_id;

  return private.practice_rescore(p_attempt_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: start (or resume) an attempt
-- ---------------------------------------------------------------------------
create function public.practice_start_attempt(
  p_scope text,
  p_topic_id uuid default null,
  p_paper_id uuid default null,
  p_count integer default 10,
  p_difficulty public.practice_difficulty default null,
  p_minutes integer default null
)
returns public.practice_attempts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_grade uuid;
  v_minutes integer;
  v_open public.practice_attempts%rowtype;
  v_attempt public.practice_attempts%rowtype;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_scope not in ('topic', 'paper') then
    raise exception 'practice_bad_request' using errcode = '22023';
  end if;

  if p_scope = 'topic' then
    if p_topic_id is null or p_paper_id is not null then
      raise exception 'practice_bad_request' using errcode = '22023';
    end if;
    select grade_id into v_grade from public.practice_topics where id = p_topic_id and status = 'published';
    v_minutes := p_minutes;
  else
    if p_paper_id is null or p_topic_id is not null then
      raise exception 'practice_bad_request' using errcode = '22023';
    end if;
    select grade_id, duration_minutes into v_grade, v_minutes
    from public.practice_papers where id = p_paper_id and status = 'published';
  end if;

  if v_grade is null then
    raise exception 'practice_not_available' using errcode = 'P0002';
  end if;
  if not private.practice_can_access(v_uid, v_grade) then
    raise exception 'practice_no_access' using errcode = '42501';
  end if;
  if v_minutes is not null and v_minutes not between 1 and 300 then
    raise exception 'practice_bad_request' using errcode = '22023';
  end if;

  -- An open attempt: resume it when it is the same quiz, finish it first if time ran out.
  select * into v_open from public.practice_attempts
  where student_id = v_uid and status = 'in_progress' for update;
  if found then
    if v_open.expires_at is not null and now() > v_open.expires_at then
      perform private.practice_finalize(v_open.id);
    elsif v_open.scope = p_scope
      and v_open.topic_id is not distinct from p_topic_id
      and v_open.paper_id is not distinct from p_paper_id then
      return v_open;
    else
      raise exception 'practice_attempt_open' using errcode = 'P0001';
    end if;
  end if;

  v_count := least(greatest(coalesce(p_count, 10), 1), 40);

  insert into public.practice_attempts (
    student_id, grade_id, scope, topic_id, paper_id, difficulty, expires_at)
  values (
    v_uid, v_grade, p_scope, p_topic_id, p_paper_id,
    case when p_scope = 'topic' then p_difficulty end,
    case when v_minutes is not null then now() + make_interval(mins => v_minutes) end)
  returning * into v_attempt;

  if p_scope = 'topic' then
    insert into public.practice_attempt_questions (attempt_id, question_id, position, marks)
    select v_attempt.id, s.id, (row_number() over (order by s.r))::smallint, s.marks
    from (
      select q.id, q.marks, random() as r
      from public.practice_questions q
      where q.topic_id = p_topic_id and q.status = 'published'
        and (p_difficulty is null or q.difficulty = p_difficulty)
      order by random()
      limit v_count
    ) s;
  else
    insert into public.practice_attempt_questions (attempt_id, question_id, position, marks)
    select v_attempt.id, s.id, (row_number() over (order by s.ord))::smallint, s.marks
    from (
      select q.id, q.marks, row_number() over (order by q.paper_question_no nulls last, q.created_at, q.id) as ord
      from public.practice_questions q
      where q.paper_id = p_paper_id and q.status = 'published'
    ) s;
  end if;

  if not exists (select 1 from public.practice_attempt_questions where attempt_id = v_attempt.id) then
    raise exception 'practice_no_questions' using errcode = 'P0001'; -- rolls the whole call back
  end if;

  return v_attempt;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: save one answer. Rejected once the time limit has passed.
-- ---------------------------------------------------------------------------
create function public.practice_save_answer(
  p_attempt_id uuid,
  p_question_id uuid,
  p_option_id uuid default null,
  p_text text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_attempt public.practice_attempts%rowtype;
  v_kind public.practice_question_kind;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into v_attempt from public.practice_attempts
  where id = p_attempt_id and student_id = v_uid for update;
  if not found then
    raise exception 'practice_attempt_not_found' using errcode = 'P0002';
  end if;
  if v_attempt.status <> 'in_progress' then
    raise exception 'practice_attempt_closed' using errcode = 'P0001';
  end if;
  if v_attempt.expires_at is not null and now() > v_attempt.expires_at then
    raise exception 'practice_time_up' using errcode = 'P0001';
  end if;

  select q.kind into v_kind
  from public.practice_attempt_questions aq
  join public.practice_questions q on q.id = aq.question_id
  where aq.attempt_id = p_attempt_id and aq.question_id = p_question_id;
  if not found then
    raise exception 'practice_question_not_in_attempt' using errcode = 'P0002';
  end if;

  if v_kind = 'mcq' and p_text is not null then
    raise exception 'practice_bad_request' using errcode = '22023';
  end if;
  if v_kind = 'written' and p_option_id is not null then
    raise exception 'practice_bad_request' using errcode = '22023';
  end if;
  if p_text is not null and char_length(p_text) > 5000 then
    raise exception 'practice_bad_request' using errcode = '22023';
  end if;

  -- The composite foreign key rejects an option that belongs to another question.
  insert into public.practice_attempt_answers (attempt_id, question_id, selected_option_id, answer_text)
  values (p_attempt_id, p_question_id, p_option_id, p_text)
  on conflict (attempt_id, question_id)
  do update set selected_option_id = excluded.selected_option_id, answer_text = excluded.answer_text;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: submit. Idempotent. Also the way a timed-out attempt is closed.
-- ---------------------------------------------------------------------------
create function public.practice_submit_attempt(p_attempt_id uuid)
returns public.practice_attempts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.practice_attempts where id = p_attempt_id and student_id = v_uid) then
    raise exception 'practice_attempt_not_found' using errcode = 'P0002';
  end if;
  return private.practice_finalize(p_attempt_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: the review of a finished attempt (keys and explanations). Owner or staff only.
-- ---------------------------------------------------------------------------
create function public.practice_attempt_review(p_attempt_id uuid)
returns table (
  question_id uuid,
  correct_option_id uuid,
  explanation_en text,
  explanation_si text,
  model_answer_en text,
  model_answer_si text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_attempt public.practice_attempts%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select * into v_attempt from public.practice_attempts where id = p_attempt_id;
  if not found or (v_attempt.student_id <> v_uid and not private.is_staff()) then
    raise exception 'practice_attempt_not_found' using errcode = 'P0002';
  end if;
  if v_attempt.status = 'in_progress' then
    raise exception 'practice_attempt_open' using errcode = 'P0001';
  end if;

  return query
  select aq.question_id, k.correct_option_id, k.explanation_en, k.explanation_si,
         k.model_answer_en, k.model_answer_si
  from public.practice_attempt_questions aq
  left join public.practice_answer_keys k on k.question_id = aq.question_id
  where aq.attempt_id = p_attempt_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: a teacher marks one written answer. The only way written answers get marks.
-- ---------------------------------------------------------------------------
create function public.practice_mark_answer(p_answer_id uuid, p_marks numeric)
returns public.practice_attempts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_answer public.practice_attempt_answers%rowtype;
  v_marks numeric(5, 2);
  v_kind public.practice_question_kind;
  v_status public.practice_attempt_status;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if not private.is_staff() then
    raise exception 'practice_no_access' using errcode = '42501';
  end if;

  select * into v_answer from public.practice_attempt_answers where id = p_answer_id for update;
  if not found then
    raise exception 'practice_answer_not_found' using errcode = 'P0002';
  end if;

  select a.status into v_status from public.practice_attempts a where a.id = v_answer.attempt_id;
  if v_status = 'in_progress' then
    raise exception 'practice_attempt_open' using errcode = 'P0001';
  end if;

  select q.kind, aq.marks into v_kind, v_marks
  from public.practice_attempt_questions aq
  join public.practice_questions q on q.id = aq.question_id
  where aq.attempt_id = v_answer.attempt_id and aq.question_id = v_answer.question_id;

  if v_kind <> 'written' then
    raise exception 'practice_not_manual' using errcode = 'P0001'; -- MCQs are never hand-marked
  end if;
  if p_marks is null or p_marks < 0 or p_marks > v_marks then
    raise exception 'practice_bad_marks' using errcode = '22023';
  end if;

  update public.practice_attempt_answers
  set marks_awarded = p_marks, is_correct = (p_marks = v_marks), graded_by = v_uid, graded_at = now()
  where id = p_answer_id;

  return private.practice_rescore(v_answer.attempt_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Overviews. The student's own topic progress and paper list, computed server-side so
-- students never need to read the question table directly.
-- ---------------------------------------------------------------------------
create function public.practice_topic_overview()
returns table (
  topic_id uuid,
  name_en text,
  name_si text,
  sort_order integer,
  question_count bigint,
  easy_count bigint,
  medium_count bigint,
  hard_count bigint,
  answered bigint,
  correct bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id, t.name_en, t.name_si, t.sort_order,
    count(distinct q.id),
    count(distinct q.id) filter (where q.difficulty = 'easy'),
    count(distinct q.id) filter (where q.difficulty = 'medium'),
    count(distinct q.id) filter (where q.difficulty = 'hard'),
    (select count(distinct a.question_id)
       from public.practice_attempt_answers a
       join public.practice_attempts p on p.id = a.attempt_id
       join public.practice_questions pq on pq.id = a.question_id
      where p.student_id = (select auth.uid()) and p.status <> 'in_progress' and pq.topic_id = t.id
        and (a.selected_option_id is not null or btrim(coalesce(a.answer_text, '')) <> '')),
    (select count(distinct a.question_id)
       from public.practice_attempt_answers a
       join public.practice_attempts p on p.id = a.attempt_id
       join public.practice_questions pq on pq.id = a.question_id
      where p.student_id = (select auth.uid()) and p.status <> 'in_progress' and pq.topic_id = t.id
        and a.is_correct)
  from public.practice_topics t
  left join public.practice_questions q on q.topic_id = t.id and q.status = 'published'
  where t.status = 'published'
    and private.practice_can_access((select auth.uid()), t.grade_id)
  group by t.id
  order by t.sort_order, t.name_en
$$;

create function public.practice_paper_overview()
returns table (
  paper_id uuid,
  kind public.practice_paper_kind,
  exam_year smallint,
  title_en text,
  title_si text,
  source_note text,
  duration_minutes integer,
  question_count bigint,
  attempts bigint,
  best_auto_pct numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.kind, p.exam_year, p.title_en, p.title_si, p.source_note, p.duration_minutes,
    (select count(*) from public.practice_questions q where q.paper_id = p.id and q.status = 'published'),
    (select count(*) from public.practice_attempts a
      where a.paper_id = p.id and a.student_id = (select auth.uid()) and a.status <> 'in_progress'),
    (select max(round(100 * a.auto_score / nullif(a.auto_max, 0), 1))
       from public.practice_attempts a
      where a.paper_id = p.id and a.student_id = (select auth.uid()) and a.status <> 'in_progress')
  from public.practice_papers p
  where p.status = 'published'
    and private.practice_can_access((select auth.uid()), p.grade_id)
  order by p.exam_year desc nulls last, p.title_en
$$;

-- Staff result summary: one row per topic, optionally for one grade.
create function public.practice_staff_summary(p_grade_id uuid default null)
returns table (
  topic_id uuid,
  grade_id uuid,
  name_en text,
  total_questions bigint,
  published_questions bigint,
  attempts bigint,
  answers bigint,
  correct bigint,
  awaiting_marking bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_staff() then
    raise exception 'practice_no_access' using errcode = '42501';
  end if;
  return query
  select
    t.id, t.grade_id, t.name_en,
    (select count(*) from public.practice_questions q where q.topic_id = t.id),
    (select count(*) from public.practice_questions q where q.topic_id = t.id and q.status = 'published'),
    (select count(distinct a.attempt_id)
       from public.practice_attempt_answers a
       join public.practice_questions q on q.id = a.question_id
       join public.practice_attempts p on p.id = a.attempt_id
      where q.topic_id = t.id and p.status <> 'in_progress'),
    (select count(*)
       from public.practice_attempt_answers a
       join public.practice_questions q on q.id = a.question_id
       join public.practice_attempts p on p.id = a.attempt_id
      where q.topic_id = t.id and p.status <> 'in_progress'
        and (a.selected_option_id is not null or btrim(coalesce(a.answer_text, '')) <> '')),
    (select count(*)
       from public.practice_attempt_answers a
       join public.practice_questions q on q.id = a.question_id
       join public.practice_attempts p on p.id = a.attempt_id
      where q.topic_id = t.id and p.status <> 'in_progress' and a.is_correct),
    (select count(*)
       from public.practice_attempt_answers a
       join public.practice_questions q on q.id = a.question_id
       join public.practice_attempts p on p.id = a.attempt_id
      where q.topic_id = t.id and p.status <> 'in_progress' and q.kind = 'written' and a.marks_awarded is null)
  from public.practice_topics t
  where p_grade_id is null or t.grade_id = p_grade_id
  order by t.grade_id, t.sort_order, t.name_en;
end;
$$;

-- Function privileges: nothing for anon, the public RPCs for signed-in users only.
revoke all on function
  private.practice_rescore(uuid), private.practice_finalize(uuid),
  private.practice_question_is_ready(uuid)
from public, anon, authenticated;
-- Called by the publish-guard trigger, which runs as the staff member editing the question.
grant execute on function private.practice_question_is_ready(uuid) to authenticated;
revoke all on function
  public.practice_start_attempt(text, uuid, uuid, integer, public.practice_difficulty, integer),
  public.practice_save_answer(uuid, uuid, uuid, text),
  public.practice_submit_attempt(uuid),
  public.practice_attempt_review(uuid),
  public.practice_mark_answer(uuid, numeric),
  public.practice_topic_overview(),
  public.practice_paper_overview(),
  public.practice_staff_summary(uuid)
from public, anon, authenticated;
grant execute on function
  public.practice_start_attempt(text, uuid, uuid, integer, public.practice_difficulty, integer),
  public.practice_save_answer(uuid, uuid, uuid, text),
  public.practice_submit_attempt(uuid),
  public.practice_attempt_review(uuid),
  public.practice_mark_answer(uuid, numeric),
  public.practice_topic_overview(),
  public.practice_paper_overview(),
  public.practice_staff_summary(uuid)
to authenticated;
grant execute on function
  private.practice_rescore(uuid), private.practice_finalize(uuid),
  private.practice_question_is_ready(uuid)
to service_role;
