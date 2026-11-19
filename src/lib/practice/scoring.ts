/**
 * Pure helpers for Practice Hub marks, progress and timing. No I/O, so they are unit tested.
 *
 * The database does the real marking (practice_submit_attempt). These helpers only
 * present its totals honestly: MCQ marks are automatic, written answers are marked
 * by a teacher, and the two are never blended into one number while a teacher still
 * owes marks.
 */

export type AttemptStatus = "in_progress" | "submitted" | "graded";

export type AttemptTotals = {
  status: AttemptStatus;
  autoScore: number;
  autoMax: number;
  manualScore: number;
  manualMax: number;
  /** Written answers a teacher has not marked yet. */
  manualPending: number;
};

export type AttemptSummary = {
  /** MCQ result. Null when the attempt has no MCQs. */
  autoPct: number | null;
  /** Written-answer result. Null until a teacher has marked everything, or when there are none. */
  manualPct: number | null;
  /** Whole-attempt result. Null while any written answer is waiting for a teacher. */
  totalPct: number | null;
  total: number | null;
  totalMax: number;
  awaitingMarking: number;
  /** True when marks exist that no human has seen: never describe such a result as final. */
  isFinal: boolean;
};

/** Percentage to one decimal place; null when there is nothing to score against. */
export function percent(score: number, max: number): number | null {
  if (!Number.isFinite(score) || !Number.isFinite(max) || max <= 0) return null;
  return Math.round((score / max) * 1000) / 10;
}

export function summariseAttempt(t: AttemptTotals): AttemptSummary {
  const awaiting = t.status === "in_progress" ? 0 : t.manualPending;
  const isFinal = t.status === "graded";
  const totalMax = t.autoMax + t.manualMax;
  return {
    autoPct: percent(t.autoScore, t.autoMax),
    manualPct: isFinal ? percent(t.manualScore, t.manualMax) : null,
    totalPct: isFinal ? percent(t.autoScore + t.manualScore, totalMax) : null,
    total: isFinal ? t.autoScore + t.manualScore : null,
    totalMax,
    awaitingMarking: awaiting,
    isFinal,
  };
}

// ------------------------------------------------------------------- timing

/** Whole seconds left, never negative. Null for an untimed attempt. */
export function secondsRemaining(expiresAt: string | null, nowMs: number): number | null {
  if (!expiresAt) return null;
  const end = Date.parse(expiresAt);
  if (Number.isNaN(end)) return null;
  return Math.max(0, Math.ceil((end - nowMs) / 1000));
}

export function isTimeUp(expiresAt: string | null, nowMs: number): boolean {
  const left = secondsRemaining(expiresAt, nowMs);
  return left !== null && left <= 0;
}

/** 75 -> "1:15", 3725 -> "1:02:05". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Choices offered for a timed topic quiz (minutes). The database accepts 1 to 300. */
export const QUIZ_MINUTES = [10, 15, 20, 30, 45, 60] as const;
export const QUIZ_SIZES = [5, 10, 20, 30] as const;

// ----------------------------------------------------------------- progress

export type TopicProgress = {
  topicId: string;
  questionCount: number;
  answered: number;
  correct: number;
};

export type RevisionStage = "not_started" | "needs_work" | "improving" | "strong";

export type RevisionEntry<T extends TopicProgress> = {
  topic: T;
  /** Share of distinct published questions the student has answered, 0 to 100. */
  coverage: number;
  /** Share of answered questions that were correct, 0 to 100. Null before any answer. */
  accuracy: number | null;
  stage: RevisionStage;
};

export const STRONG_ACCURACY = 80;
export const WEAK_ACCURACY = 50;
/** Below this many answers an accuracy figure is too thin to call a topic strong or weak. */
export const MIN_ANSWERS_FOR_VERDICT = 5;

export function topicAccuracy(answered: number, correct: number): number | null {
  return answered > 0 ? percent(Math.min(correct, answered), answered) : null;
}

export function stageOf(answered: number, accuracy: number | null): RevisionStage {
  if (answered === 0 || accuracy === null) return "not_started";
  if (answered < MIN_ANSWERS_FOR_VERDICT) return "improving";
  if (accuracy >= STRONG_ACCURACY) return "strong";
  if (accuracy < WEAK_ACCURACY) return "needs_work";
  return "improving";
}

/**
 * Revision order: topics needing work first (lowest accuracy first), then topics in
 * progress, then topics not started, then strong ones. Topics with no published
 * questions are left out because there is nothing to revise.
 */
export function revisionPlan<T extends TopicProgress>(topics: readonly T[]): RevisionEntry<T>[] {
  const rank: Record<RevisionStage, number> = {
    needs_work: 0,
    improving: 1,
    not_started: 2,
    strong: 3,
  };
  return topics
    .filter((t) => t.questionCount > 0)
    .map((topic) => {
      const accuracy = topicAccuracy(topic.answered, topic.correct);
      return {
        topic,
        coverage: percent(Math.min(topic.answered, topic.questionCount), topic.questionCount) ?? 0,
        accuracy,
        stage: stageOf(topic.answered, accuracy),
      };
    })
    .sort(
      (a, b) =>
        rank[a.stage] - rank[b.stage] ||
        (a.accuracy ?? 101) - (b.accuracy ?? 101) ||
        a.coverage - b.coverage,
    );
}

/** Mean of the MCQ percentages of finished attempts that had MCQs. Null when there are none. */
export function averageAutoPct(
  attempts: readonly { autoScore: number; autoMax: number }[],
): number | null {
  const scored = attempts.filter((a) => a.autoMax > 0);
  if (scored.length === 0) return null;
  const total = scored.reduce((sum, a) => sum + (a.autoScore / a.autoMax) * 100, 0);
  return Math.round((total / scored.length) * 10) / 10;
}
