/**
 * Paper-class marks: vocabulary and analytics. Pure (no server imports) so the admin
 * screens, tests and later guardian reports can share it.
 *
 * Rules:
 *  - Only `graded` entries are counted. `absent` and `not_submitted` never enter an
 *    average, a minimum, a maximum or a pass rate; they are reported separately.
 *  - A graded zero IS counted (a student who sat the paper and scored 0).
 *  - Papers with different maximum marks are compared as percentages of their own maximum.
 */

export const ASSESSMENT_TYPES = ["daily", "weekly", "monthly", "term", "custom"] as const;
export type AssessmentType = (typeof ASSESSMENT_TYPES)[number];
export const ASSESSMENT_TYPE_LABEL: Record<AssessmentType, string> = {
  daily: "Daily test",
  weekly: "Weekly test",
  monthly: "Monthly test",
  term: "Term test",
  custom: "Custom",
};

export const MARK_STATUSES = ["graded", "absent", "not_submitted"] as const;
export type MarkStatus = (typeof MARK_STATUSES)[number];
export const MARK_STATUS_LABEL: Record<MarkStatus, string> = {
  graded: "Marked",
  absent: "Absent",
  not_submitted: "Not submitted",
};

/** Keeps the older exam_kind column meaningful for existing screens. */
export function examKindFor(type: AssessmentType): "monthly_paper" | "term_test" {
  return type === "term" ? "term_test" : "monthly_paper";
}

export type MarkEntry = {
  status: MarkStatus;
  marks: number | null;
  maxMarks: number;
  passMarks?: number | null;
};

const round2 = (v: number) => Math.round(v * 100) / 100;

/** True when the entry has a real mark that may be used in statistics. */
export function isCounted(e: MarkEntry): e is MarkEntry & { marks: number } {
  return (
    e.status === "graded" &&
    typeof e.marks === "number" &&
    Number.isFinite(e.marks) &&
    e.marks >= 0 &&
    e.maxMarks > 0 &&
    e.marks <= e.maxMarks
  );
}

/** Percentage of the paper's own maximum, 2 decimals; null when the entry is not counted. */
export function percentOf(e: MarkEntry): number | null {
  return isCounted(e) ? round2((e.marks / e.maxMarks) * 100) : null;
}

/** Did a counted entry reach the pass mark? null when there is no pass mark or no mark. */
export function passed(e: MarkEntry): boolean | null {
  if (!isCounted(e) || e.passMarks === null || e.passMarks === undefined) return null;
  return e.marks >= e.passMarks;
}

export type PaperSummary = {
  total: number;
  graded: number;
  absent: number;
  notSubmitted: number;
  /** Mean of per-paper percentages (each student weighs the same). */
  averagePercent: number | null;
  /** Sum of marks over sum of maximums (bigger papers weigh more). */
  weightedPercent: number | null;
  highestPercent: number | null;
  lowestPercent: number | null;
  /** Graded entries with a pass mark. */
  passEvaluated: number;
  passed: number;
  passRatePercent: number | null;
};

/** Summary for one paper (a class's results) or for one student across many papers. */
export function summarise(entries: readonly MarkEntry[]): PaperSummary {
  let graded = 0;
  let absent = 0;
  let notSubmitted = 0;
  let evaluated = 0;
  let passCount = 0;
  let marksSum = 0;
  let maxSum = 0;
  const percents: number[] = [];

  for (const e of entries) {
    if (e.status === "absent") absent += 1;
    else if (e.status === "not_submitted") notSubmitted += 1;
    if (!isCounted(e)) continue;
    graded += 1;
    percents.push((e.marks / e.maxMarks) * 100);
    marksSum += e.marks;
    maxSum += e.maxMarks;
    const p = passed(e);
    if (p !== null) {
      evaluated += 1;
      if (p) passCount += 1;
    }
  }

  return {
    total: entries.length,
    graded,
    absent,
    notSubmitted,
    averagePercent: graded ? round2(percents.reduce((a, b) => a + b, 0) / graded) : null,
    weightedPercent: graded ? round2((marksSum / maxSum) * 100) : null,
    highestPercent: graded ? round2(Math.max(...percents)) : null,
    lowestPercent: graded ? round2(Math.min(...percents)) : null,
    passEvaluated: evaluated,
    passed: passCount,
    passRatePercent: evaluated ? round2((passCount / evaluated) * 100) : null,
  };
}

/**
 * A student's progress over time: one point per counted paper, oldest first, as a
 * percentage so papers out of 20 and out of 100 can sit on the same line.
 */
export function percentTrend<T extends MarkEntry & { date: string }>(
  entries: readonly T[],
): { date: string; percent: number }[] {
  return entries
    .map((e) => ({ date: e.date, percent: percentOf(e) }))
    .filter((p): p is { date: string; percent: number } => p.percent !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
}
