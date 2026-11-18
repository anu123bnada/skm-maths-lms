import "server-only";

import { createClient } from "@/lib/supabase/server";

import type { TopicProgress } from "./scoring";
import type { AttemptTotals } from "./scoring";
import type { Difficulty, PaperKind, QuestionKind } from "./validation";

/**
 * Student-side reads for the Practice Hub. Everything goes through the per-request client, so
 * RLS and the database functions decide what the student may see. Answer keys are never
 * selected here except through practice_attempt_review(), which only answers for a finished attempt.
 */

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const one = (v: unknown): Row | null =>
  Array.isArray(v)
    ? ((v[0] as Row | undefined) ?? null)
    : v && typeof v === "object"
      ? (v as Row)
      : null;
const rows = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);

function fail(what: string, error: unknown): never {
  console.error(`[practice] could not load ${what}`, error);
  throw new Error(`Could not load ${what}.`);
}

export type Bilingual = { en: string | null; si: string | null };
const pair = (en: unknown, si: unknown): Bilingual => ({ en: s(en), si: s(si) });

// ---------------------------------------------------------------- overviews

export type TopicOverview = TopicProgress & {
  name: Bilingual;
  easy: number;
  medium: number;
  hard: number;
};

export async function getTopicOverview(): Promise<TopicOverview[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("practice_topic_overview");
  if (error) fail("practice topics", error);
  return rows(data).map((r) => ({
    topicId: String(r.topic_id),
    name: pair(r.name_en, r.name_si),
    questionCount: n(r.question_count),
    easy: n(r.easy_count),
    medium: n(r.medium_count),
    hard: n(r.hard_count),
    answered: n(r.answered),
    correct: n(r.correct),
  }));
}

export type PaperOverview = {
  paperId: string;
  kind: PaperKind;
  examYear: number | null;
  title: Bilingual;
  sourceNote: string | null;
  durationMinutes: number | null;
  questionCount: number;
  attempts: number;
  bestAutoPct: number | null;
};

export async function getPaperOverview(): Promise<PaperOverview[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("practice_paper_overview");
  if (error) fail("practice papers", error);
  return rows(data).map((r) => ({
    paperId: String(r.paper_id),
    kind: String(r.kind) as PaperKind,
    examYear: r.exam_year === null ? null : n(r.exam_year),
    title: pair(r.title_en, r.title_si),
    sourceNote: s(r.source_note),
    durationMinutes: r.duration_minutes === null ? null : n(r.duration_minutes),
    questionCount: n(r.question_count),
    attempts: n(r.attempts),
    bestAutoPct: r.best_auto_pct === null ? null : n(r.best_auto_pct),
  }));
}

// ----------------------------------------------------------------- attempts

export type AttemptRow = AttemptTotals & {
  id: string;
  scope: "topic" | "paper";
  title: Bilingual;
  difficulty: Difficulty | null;
  startedAt: string;
  submittedAt: string | null;
  expiresAt: string | null;
  timedOut: boolean;
};

const ATTEMPT_COLUMNS = `id, scope, status, difficulty, started_at, submitted_at, expires_at, timed_out,
  auto_score, auto_max, manual_score, manual_max, manual_pending,
  practice_topics ( name_en, name_si ), practice_papers ( title_en, title_si, exam_year )`;

function toAttempt(r: Row): AttemptRow {
  const topic = one(r.practice_topics);
  const paper = one(r.practice_papers);
  const year = paper?.exam_year ? ` ${paper.exam_year}` : "";
  return {
    id: String(r.id),
    scope: r.scope === "paper" ? "paper" : "topic",
    title: topic
      ? pair(topic.name_en, topic.name_si)
      : pair(
          paper ? `${s(paper.title_en) ?? ""}${year}`.trim() : null,
          paper ? `${s(paper.title_si) ?? ""}${year}`.trim() : null,
        ),
    difficulty: (s(r.difficulty) as Difficulty | null) ?? null,
    status:
      r.status === "graded" ? "graded" : r.status === "submitted" ? "submitted" : "in_progress",
    startedAt: String(r.started_at),
    submittedAt: s(r.submitted_at),
    expiresAt: s(r.expires_at),
    timedOut: r.timed_out === true,
    autoScore: n(r.auto_score),
    autoMax: n(r.auto_max),
    manualScore: n(r.manual_score),
    manualMax: n(r.manual_max),
    manualPending: n(r.manual_pending),
  };
}

/** The student's own attempts, newest first. RLS limits rows to the signed-in student. */
export async function listMyAttempts(limit = 25): Promise<AttemptRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("practice_attempts")
    .select(ATTEMPT_COLUMNS)
    .order("started_at", { ascending: false })
    .limit(limit);
  if (error) fail("your attempts", error);
  return rows(data).map(toAttempt);
}

export type QuizQuestion = {
  id: string;
  position: number;
  marks: number;
  kind: QuestionKind;
  difficulty: Difficulty;
  body: Bilingual;
  options: { id: string; label: string; body: Bilingual }[];
  answer: {
    optionId: string | null;
    text: string | null;
    isCorrect: boolean | null;
    marksAwarded: number | null;
  } | null;
  /** Present only once the attempt is finished. */
  review: {
    correctOptionId: string | null;
    explanation: Bilingual;
    modelAnswer: Bilingual;
  } | null;
};

export type AttemptView = { attempt: AttemptRow; questions: QuizQuestion[] };

/**
 * One attempt with its questions. An open attempt whose time has run out is closed here
 * first, so a student can never read the key of an attempt that is still open, and never
 * keeps a quiz alive past its deadline by simply not clicking submit.
 */
export async function getAttemptView(attemptId: string): Promise<AttemptView | null> {
  const supabase = await createClient();

  const load = async () => {
    const { data, error } = await supabase
      .from("practice_attempts")
      .select(ATTEMPT_COLUMNS)
      .eq("id", attemptId)
      .maybeSingle();
    if (error) fail("this attempt", error);
    return data ? toAttempt(data as Row) : null;
  };

  let attempt = await load();
  if (!attempt) return null;

  if (
    attempt.status === "in_progress" &&
    attempt.expiresAt &&
    Date.parse(attempt.expiresAt) <= Date.now()
  ) {
    const { error } = await supabase.rpc("practice_submit_attempt", { p_attempt_id: attemptId });
    if (error) fail("this attempt", error);
    attempt = (await load()) ?? attempt;
  }

  const finished = attempt.status !== "in_progress";

  const [questionsRes, answersRes, reviewRes] = await Promise.all([
    supabase
      .from("practice_attempt_questions")
      .select(
        `question_id, position, marks,
         practice_questions ( kind, difficulty, body_en, body_si,
           practice_options ( id, label, body_en, body_si, sort_order ) )`,
      )
      .eq("attempt_id", attemptId)
      .order("position"),
    supabase
      .from("practice_attempt_answers")
      .select("question_id, selected_option_id, answer_text, is_correct, marks_awarded")
      .eq("attempt_id", attemptId),
    finished
      ? supabase.rpc("practice_attempt_review", { p_attempt_id: attemptId })
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (questionsRes.error) fail("the questions", questionsRes.error);
  if (answersRes.error) fail("your answers", answersRes.error);
  if (reviewRes.error) fail("the review", reviewRes.error);

  const answers = new Map(rows(answersRes.data).map((a) => [String(a.question_id), a]));
  const reviews = new Map(rows(reviewRes.data).map((r) => [String(r.question_id), r]));

  const questions = rows(questionsRes.data).map((r): QuizQuestion => {
    const q = one(r.practice_questions) ?? {};
    const id = String(r.question_id);
    const a = answers.get(id);
    const rev = reviews.get(id);
    return {
      id,
      position: n(r.position),
      marks: n(r.marks),
      kind: q.kind === "written" ? "written" : "mcq",
      difficulty: (s(q.difficulty) as Difficulty | null) ?? "medium",
      body: pair(q.body_en, q.body_si),
      options: rows(q.practice_options)
        .sort(
          (x, y) =>
            n(x.sort_order) - n(y.sort_order) || String(x.label).localeCompare(String(y.label)),
        )
        .map((o) => ({
          id: String(o.id),
          label: String(o.label),
          body: pair(o.body_en, o.body_si),
        })),
      answer: a
        ? {
            optionId: s(a.selected_option_id),
            text: s(a.answer_text),
            isCorrect: typeof a.is_correct === "boolean" ? a.is_correct : null,
            marksAwarded:
              a.marks_awarded === null || a.marks_awarded === undefined ? null : n(a.marks_awarded),
          }
        : null,
      review:
        finished && rev
          ? {
              correctOptionId: s(rev.correct_option_id),
              explanation: pair(rev.explanation_en, rev.explanation_si),
              modelAnswer: pair(rev.model_answer_en, rev.model_answer_si),
            }
          : null,
    };
  });

  return { attempt, questions };
}

/** The attempt the student left open, if any and not out of time. */
export async function getOpenAttempt(): Promise<AttemptRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("practice_attempts")
    .select(ATTEMPT_COLUMNS)
    .eq("status", "in_progress")
    .maybeSingle();
  if (error) fail("your open quiz", error);
  if (!data) return null;
  const attempt = toAttempt(data as Row);
  // A quiz whose time ran out is closed when its page is opened; do not offer to "continue" it.
  return attempt.expiresAt && Date.parse(attempt.expiresAt) <= Date.now() ? null : attempt;
}

/** The server's clock in ms. The quiz measures its offset from this once, then counts down locally. */
export function serverNowMs(): number {
  return Date.now();
}
