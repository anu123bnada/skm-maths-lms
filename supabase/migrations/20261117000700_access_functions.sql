-- Access helpers used by RLS, plus the assessment RPCs.
-- All SECURITY DEFINER functions pin search_path and take the user from auth.uid(),
-- never from an argument.

-- Is the user an active student with an active enrollment in this class?
create function private.student_is_enrolled(p_student_id uuid, p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.enrollments e
    join public.students s on s.id = e.student_id
    where e.student_id = p_student_id
      and e.class_id = p_class_id
      and e.status = 'active'
      and s.status = 'active'
  )
$$;

-- Enrolled AND the month is paid for (or waived).
create function private.student_has_class_access(p_student_id uuid, p_class_id uuid, p_month date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.student_is_enrolled(p_student_id, p_class_id)
    and exists (
      select 1
      from public.invoices i
      where i.student_id = p_student_id
        and i.class_id = p_class_id
        and i.billing_month = date_trunc('month', p_month)::date
        and i.status in ('paid', 'waived')
    )
$$;

create function private.is_enrolled(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.student_is_enrolled((select auth.uid()), p_class_id)
$$;

create function private.has_class_access(p_class_id uuid, p_month date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff()
    or private.student_has_class_access((select auth.uid()), p_class_id, p_month)
$$;

create function private.can_access_lesson(p_lesson_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_staff() or exists (
    select 1
    from public.lessons l
    where l.id = p_lesson_id
      and l.status = 'published'
      and (
        (l.is_free_preview and (select auth.uid()) is not null)
        or private.student_has_class_access((select auth.uid()), l.class_id, l.billing_month)
      )
  )
$$;

-- Safe text -> uuid cast for storage object paths.
create function private.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

-- The billing month a timestamp falls in, in Sri Lanka time.
create function private.billing_month_of(p_ts timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select date_trunc('month', p_ts at time zone 'Asia/Colombo')::date
$$;

-- ---------------------------------------------------------------------------
-- RPC: start (or resume) an attempt
-- ---------------------------------------------------------------------------
create function public.start_attempt(p_assessment_id uuid)
returns public.assessment_attempts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_assessment public.assessments%rowtype;
  v_attempt public.assessment_attempts%rowtype;
  v_used integer;
  v_expires timestamptz;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into v_assessment from public.assessments where id = p_assessment_id;
  if not found or v_assessment.status <> 'published' then
    raise exception 'assessment not available' using errcode = 'P0002';
  end if;

  if not private.student_has_class_access(v_uid, v_assessment.class_id, v_assessment.billing_month) then
    raise exception 'no access to this assessment' using errcode = '42501';
  end if;

  -- Resume an open attempt if there is one.
  select * into v_attempt
  from public.assessment_attempts
  where assessment_id = p_assessment_id and student_id = v_uid and status = 'in_progress'
  for update;

  if found then
    if v_attempt.expires_at is null or v_attempt.expires_at > now() then
      return v_attempt;
    end if;
    update public.assessment_attempts set status = 'expired' where id = v_attempt.id;
  end if;

  if v_assessment.opens_at is not null and now() < v_assessment.opens_at then
    raise exception 'assessment has not opened yet' using errcode = 'P0001';
  end if;
  if v_assessment.closes_at is not null and now() >= v_assessment.closes_at then
    raise exception 'assessment is closed' using errcode = 'P0001';
  end if;

  select count(*) into v_used
  from public.assessment_attempts
  where assessment_id = p_assessment_id and student_id = v_uid;

  if v_used >= v_assessment.max_attempts then
    raise exception 'no attempts remaining' using errcode = 'P0001';
  end if;

  v_expires := v_assessment.closes_at;
  if v_assessment.duration_minutes is not null then
    v_expires := least(
      coalesce(v_expires, 'infinity'::timestamptz),
      now() + make_interval(mins => v_assessment.duration_minutes)
    );
  end if;

  insert into public.assessment_attempts (assessment_id, student_id, attempt_no, expires_at)
  values (p_assessment_id, v_uid, v_used + 1, v_expires)
  returning * into v_attempt;

  return v_attempt;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: submit an attempt. Auto-grades MCQ and short-answer questions; structured
-- questions stay ungraded (marks_awarded is null) until staff mark them.
-- ---------------------------------------------------------------------------
create function public.submit_attempt(p_attempt_id uuid)
returns public.assessment_attempts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_attempt public.assessment_attempts%rowtype;
  v_pending integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into v_attempt
  from public.assessment_attempts
  where id = p_attempt_id and student_id = v_uid
  for update;

  if not found then
    raise exception 'attempt not found' using errcode = 'P0002';
  end if;

  -- Idempotent: submitting twice returns the stored result.
  if v_attempt.status <> 'in_progress' then
    return v_attempt;
  end if;

  update public.attempt_answers aa
  set
    is_correct = g.is_correct,
    marks_awarded = case when g.is_correct then g.marks else 0 end
  from (
    select
      a.id as answer_id,
      q.marks,
      case q.kind
        when 'mcq' then coalesce(a.selected_option_id = k.correct_option_id, false)
        else coalesce(
          lower(btrim(a.answer_text)) in (select lower(btrim(x)) from unnest(k.accepted_answers) as x),
          false)
      end as is_correct
    from public.attempt_answers a
    join public.questions q on q.id = a.question_id
    left join public.question_answer_keys k on k.question_id = q.id
    where a.attempt_id = v_attempt.id and q.kind in ('mcq', 'short_answer')
  ) g
  where aa.id = g.answer_id;

  select count(*) into v_pending
  from public.attempt_answers
  where attempt_id = v_attempt.id and marks_awarded is null;

  update public.assessment_attempts t
  set
    status = case when v_pending = 0 then 'graded' else 'submitted' end::public.attempt_status,
    submitted_at = now(),
    score = (select coalesce(sum(marks_awarded), 0) from public.attempt_answers where attempt_id = t.id),
    max_score = (select coalesce(sum(marks), 0) from public.questions where assessment_id = t.assessment_id)
  where t.id = v_attempt.id
  returning * into v_attempt;

  return v_attempt;
end;
$$;

-- When staff mark a structured answer, keep the attempt's score and status in step.
create function private.attempt_answers_rescore()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.assessment_attempts t
  set
    score = (select coalesce(sum(marks_awarded), 0) from public.attempt_answers where attempt_id = t.id),
    status = case
      when exists (select 1 from public.attempt_answers where attempt_id = t.id and marks_awarded is null)
        then 'submitted'
      else 'graded'
    end::public.attempt_status
  where t.id = new.attempt_id and t.status in ('submitted', 'graded');
  return null;
end;
$$;

create trigger attempt_answers_rescore
  after update of marks_awarded on public.attempt_answers
  for each row execute function private.attempt_answers_rescore();
