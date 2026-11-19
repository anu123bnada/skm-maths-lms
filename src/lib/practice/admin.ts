import "server-only";

import { createClient } from "@/lib/supabase/server";

import type { AttemptTotals } from "./scoring";
import type { Difficulty, PaperKind, QuestionKind, Status } from "./validation";

/**
 * Read models for the staff Practice Hub screens. They run as the signed-in staff member, so the
 * `practice_*_staff_*` policies return every row, drafts included. They throw on failure: an
 * editor must not be shown an empty list that looks real.
 */

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const one = (v: unknown): Row | null =>
  Array.isArray(v)
    ? ((v[0] as Row | undefined) ?? null)
    : v && typeof v === "object"
      ? (v as Row)
      : null;
const list = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);

function fail(what: string, error: unknown): never {
  console.error(`[practice-admin] could not load ${what}`, error);
  throw new Error(`Could not load ${what}.`);
}

export type GradeOption = { id: string; level: number };

export async function listGrades(): Promise<GradeOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("grades").select("id, level").order("level");
  if (error) fail("grades", error);
  return list(data).map((g) => ({ id: str(g.id), level: n(g.level) }));
}

export type TopicRow = {
  id: string;
  gradeId: string;
  gradeLevel: number;
  nameEn: string;
  nameSi: string;
  sortOrder: number;
  status: Status;
};

export async function listTopics(gradeId?: string | null): Promise<TopicRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("practice_topics")
    .select("id, grade_id, name_en, name_si, sort_order, status, grades ( level )");
  if (gradeId) query = query.eq("grade_id", gradeId);
  const { data, error } = await query.order("grade_id").order("sort_order").order("name_en");
  if (error) fail("topics", error);
  return list(data)
    .map((t) => ({
      id: str(t.id),
      gradeId: str(t.grade_id),
      gradeLevel: n(one(t.grades)?.level),
      nameEn: str(t.name_en),
      nameSi: str(t.name_si),
      sortOrder: n(t.sort_order),
      status: str(t.status) as Status,
    }))
    .sort(
      (a, b) =>
        a.gradeLevel - b.gradeLevel ||
        a.sortOrder - b.sortOrder ||
        a.nameEn.localeCompare(b.nameEn),
    );
}

export type PaperRow = {
  id: string;
  gradeId: string;
  gradeLevel: number;
  kind: PaperKind;
  examYear: number | null;
  titleEn: string;
  titleSi: string;
  sourceNote: string | null;
  durationMinutes: number | null;
  status: Status;
  questionCount: number;
};

export async function listPapers(gradeId?: string | null): Promise<PaperRow[]> {
  const supabase = await createClient();
  let query = supabase.from("practice_papers").select(
    `id, grade_id, kind, exam_year, title_en, title_si, source_note, duration_minutes, status,
       grades ( level ), practice_questions ( id )`,
  );
  if (gradeId) query = query.eq("grade_id", gradeId);
  const { data, error } = await query.order("exam_year", { ascending: false, nullsFirst: false });
  if (error) fail("papers", error);
  return list(data).map((p) => ({
    id: str(p.id),
    gradeId: str(p.grade_id),
    gradeLevel: n(one(p.grades)?.level),
    kind: str(p.kind) as PaperKind,
    examYear: p.exam_year === null ? null : n(p.exam_year),
    titleEn: str(p.title_en),
    titleSi: str(p.title_si),
    sourceNote: s(p.source_note),
    durationMinutes: p.duration_minutes === null ? null : n(p.duration_minutes),
    status: str(p.status) as Status,
    questionCount: list(p.practice_questions).length,
  }));
}

export type QuestionFilters = {
  gradeId?: string | null;
  topicId?: string | null;
  paperId?: string | null;
  status?: Status | null;
  kind?: QuestionKind | null;
  difficulty?: Difficulty | null;
};

export type QuestionRow = {
  id: string;
  gradeLevel: number;
  topicName: string;
  paperTitle: string | null;
  paperNo: number | null;
  kind: QuestionKind;
  difficulty: Difficulty;
  marks: number;
  status: Status;
  bodyEn: string | null;
  bodySi: string | null;
};

export const QUESTION_PAGE_SIZE = 50;

export async function listQuestions(
  filters: QuestionFilters,
  page = 1,
): Promise<{ rows: QuestionRow[]; total: number }> {
  const supabase = await createClient();
  let query = supabase.from("practice_questions").select(
    `id, kind, difficulty, marks, status, body_en, body_si, paper_question_no,
       grades ( level ), practice_topics ( name_en ), practice_papers ( title_en, exam_year )`,
    { count: "exact" },
  );
  if (filters.gradeId) query = query.eq("grade_id", filters.gradeId);
  if (filters.topicId) query = query.eq("topic_id", filters.topicId);
  if (filters.paperId) query = query.eq("paper_id", filters.paperId);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.kind) query = query.eq("kind", filters.kind);
  if (filters.difficulty) query = query.eq("difficulty", filters.difficulty);
  const from = (Math.max(page, 1) - 1) * QUESTION_PAGE_SIZE;
  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range(from, from + QUESTION_PAGE_SIZE - 1);
  if (error) fail("questions", error);
  return {
    total: count ?? 0,
    rows: list(data).map((q) => {
      const paper = one(q.practice_papers);
      return {
        id: str(q.id),
        gradeLevel: n(one(q.grades)?.level),
        topicName: str(one(q.practice_topics)?.name_en),
        paperTitle: paper
          ? `${str(paper.title_en)}${paper.exam_year ? ` (${paper.exam_year})` : ""}`
          : null,
        paperNo: q.paper_question_no === null ? null : n(q.paper_question_no),
        kind: str(q.kind) as QuestionKind,
        difficulty: str(q.difficulty) as Difficulty,
        marks: n(q.marks),
        status: str(q.status) as Status,
        bodyEn: s(q.body_en),
        bodySi: s(q.body_si),
      };
    }),
  };
}

export type QuestionDetail = {
  id: string;
  gradeId: string;
  topicId: string;
  paperId: string | null;
  paperNo: number | null;
  kind: QuestionKind;
  difficulty: Difficulty;
  marks: number;
  status: Status;
  bodyEn: string | null;
  bodySi: string | null;
  sourceNote: string | null;
  options: { id: string; label: string; en: string | null; si: string | null }[];
  correctLabel: string | null;
  explanationEn: string | null;
  explanationSi: string | null;
  modelAnswerEn: string | null;
  modelAnswerSi: string | null;
  /** Finished attempts that include this question (editing a used question affects past results). */
  timesUsed: number;
};

export async function getQuestion(id: string): Promise<QuestionDetail | null> {
  const supabase = await createClient();
  const [questionRes, usedRes] = await Promise.all([
    supabase
      .from("practice_questions")
      .select(
        `id, grade_id, topic_id, paper_id, paper_question_no, kind, difficulty, marks, status,
         body_en, body_si, source_note,
         practice_options ( id, label, body_en, body_si, sort_order ),
         practice_answer_keys ( correct_option_id, explanation_en, explanation_si, model_answer_en, model_answer_si )`,
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("practice_attempt_questions")
      .select("attempt_id", { count: "exact", head: true })
      .eq("question_id", id),
  ]);
  if (questionRes.error) fail("the question", questionRes.error);
  if (usedRes.error) fail("the question", usedRes.error);
  const q = questionRes.data as Row | null;
  if (!q) return null;

  const options = list(q.practice_options).sort((a, b) => n(a.sort_order) - n(b.sort_order));
  const key = one(q.practice_answer_keys);
  const correctId = s(key?.correct_option_id);
  return {
    id: str(q.id),
    gradeId: str(q.grade_id),
    topicId: str(q.topic_id),
    paperId: s(q.paper_id),
    paperNo: q.paper_question_no === null ? null : n(q.paper_question_no),
    kind: str(q.kind) as QuestionKind,
    difficulty: str(q.difficulty) as Difficulty,
    marks: n(q.marks),
    status: str(q.status) as Status,
    bodyEn: s(q.body_en),
    bodySi: s(q.body_si),
    sourceNote: s(q.source_note),
    options: options.map((o) => ({
      id: str(o.id),
      label: str(o.label),
      en: s(o.body_en),
      si: s(o.body_si),
    })),
    correctLabel: (options.find((o) => str(o.id) === correctId)?.label as string | null) ?? null,
    explanationEn: s(key?.explanation_en),
    explanationSi: s(key?.explanation_si),
    modelAnswerEn: s(key?.model_answer_en),
    modelAnswerSi: s(key?.model_answer_si),
    timesUsed: usedRes.count ?? 0,
  };
}

// ----------------------------------------------------------------- summaries

export type TopicSummary = {
  topicId: string;
  gradeId: string;
  name: string;
  totalQuestions: number;
  publishedQuestions: number;
  attempts: number;
  answers: number;
  correct: number;
  awaitingMarking: number;
};

export async function getSummary(gradeId?: string | null): Promise<TopicSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("practice_staff_summary", {
    p_grade_id: gradeId ?? null,
  });
  if (error) fail("the summary", error);
  return list(data).map((r) => ({
    topicId: str(r.topic_id),
    gradeId: str(r.grade_id),
    name: str(r.name_en),
    totalQuestions: n(r.total_questions),
    publishedQuestions: n(r.published_questions),
    attempts: n(r.attempts),
    answers: n(r.answers),
    correct: n(r.correct),
    awaitingMarking: n(r.awaiting_marking),
  }));
}

// ------------------------------------------------------------------- marking

export type PendingAnswer = {
  answerId: string;
  attemptId: string;
  studentName: string;
  scope: string;
  submittedAt: string | null;
  questionBody: string;
  maxMarks: number;
  answerText: string;
  modelAnswer: string | null;
};

/** Written answers from finished attempts that no teacher has marked yet, oldest first. */
export async function listPendingMarking(limit = 100): Promise<PendingAnswer[]> {
  const supabase = await createClient();
  const answersRes = await supabase
    .from("practice_attempt_answers")
    .select("id, attempt_id, question_id, answer_text")
    .is("marks_awarded", null)
    .order("created_at")
    .limit(limit * 3);
  if (answersRes.error) fail("answers to mark", answersRes.error);
  const answers = list(answersRes.data).filter((a) => str(a.answer_text).trim() !== "");
  if (answers.length === 0) return [];

  const attemptIds = [...new Set(answers.map((a) => str(a.attempt_id)))];
  const questionIds = [...new Set(answers.map((a) => str(a.question_id)))];
  const [attemptsRes, questionsRes, linksRes, keysRes] = await Promise.all([
    supabase
      .from("practice_attempts")
      .select(
        `id, status, scope, submitted_at, students ( profiles ( full_name ) ),
         practice_topics ( name_en ), practice_papers ( title_en )`,
      )
      .in("id", attemptIds),
    supabase.from("practice_questions").select("id, kind, body_en, body_si").in("id", questionIds),
    supabase
      .from("practice_attempt_questions")
      .select("attempt_id, question_id, marks")
      .in("attempt_id", attemptIds),
    supabase
      .from("practice_answer_keys")
      .select("question_id, model_answer_en, model_answer_si")
      .in("question_id", questionIds),
  ]);
  for (const res of [attemptsRes, questionsRes, linksRes, keysRes]) {
    if (res.error) fail("answers to mark", res.error);
  }
  const attempts = new Map(list(attemptsRes.data).map((a) => [str(a.id), a]));
  const questions = new Map(list(questionsRes.data).map((q) => [str(q.id), q]));
  const marks = new Map(
    list(linksRes.data).map((l) => [`${l.attempt_id}:${l.question_id}`, n(l.marks)]),
  );
  const keys = new Map(list(keysRes.data).map((k) => [str(k.question_id), k]));

  const out: PendingAnswer[] = [];
  for (const a of answers) {
    const attempt = attempts.get(str(a.attempt_id));
    const question = questions.get(str(a.question_id));
    if (!attempt || !question || attempt.status === "in_progress" || question.kind !== "written")
      continue;
    const profile = one(one(attempt.students)?.profiles);
    const key = keys.get(str(a.question_id));
    out.push({
      answerId: str(a.id),
      attemptId: str(a.attempt_id),
      studentName: str(profile?.full_name) || "Student",
      scope:
        str(one(attempt.practice_topics)?.name_en) ||
        str(one(attempt.practice_papers)?.title_en) ||
        "—",
      submittedAt: s(attempt.submitted_at),
      questionBody: str(question.body_en) || str(question.body_si),
      maxMarks: marks.get(`${a.attempt_id}:${a.question_id}`) ?? 0,
      answerText: str(a.answer_text),
      modelAnswer: s(key?.model_answer_en) ?? s(key?.model_answer_si),
    });
    if (out.length >= limit) break;
  }
  return out;
}

export type RecentAttempt = AttemptTotals & {
  id: string;
  studentName: string;
  scope: string;
  submittedAt: string | null;
  timedOut: boolean;
};

export async function listRecentAttempts(limit = 30): Promise<RecentAttempt[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("practice_attempts")
    .select(
      `id, status, submitted_at, timed_out, auto_score, auto_max, manual_score, manual_max, manual_pending,
       students ( profiles ( full_name ) ), practice_topics ( name_en ), practice_papers ( title_en )`,
    )
    .neq("status", "in_progress")
    .order("submitted_at", { ascending: false })
    .limit(limit);
  if (error) fail("recent attempts", error);
  return list(data).map((a) => ({
    id: str(a.id),
    status: a.status === "graded" ? "graded" : "submitted",
    studentName: str(one(one(a.students)?.profiles)?.full_name) || "Student",
    scope: str(one(a.practice_topics)?.name_en) || str(one(a.practice_papers)?.title_en) || "—",
    submittedAt: s(a.submitted_at),
    timedOut: a.timed_out === true,
    autoScore: n(a.auto_score),
    autoMax: n(a.auto_max),
    manualScore: n(a.manual_score),
    manualMax: n(a.manual_max),
    manualPending: n(a.manual_pending),
  }));
}
