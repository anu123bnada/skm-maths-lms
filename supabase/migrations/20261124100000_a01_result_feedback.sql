-- Teacher feedback on a paper result: a short note the student (and guardian report) can read once
-- the result is published. Nullable, 500 characters at most.
alter table public.results
  add column teacher_feedback text check (teacher_feedback is null or char_length(teacher_feedback) <= 500);
