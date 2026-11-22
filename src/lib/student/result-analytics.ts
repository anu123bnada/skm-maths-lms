/**
 * Basic, honest analytics over a student's PUBLISHED results. Pure functions: no database access.
 * Every percentage is normalised (marks / max marks), so papers with different maximum marks are
 * comparable. Rows with a non-positive maximum are ignored; nothing is invented.
 */
export type ResultPoint = {
  id: string;
  title: string;
  examDate: string;
  marks: number;
  maxMarks: number;
};

export type ResultAnalytics = {
  count: number;
  /** Most recent paper by exam date (ties: later in the list wins by stable sort). */
  latest: {
    id: string;
    title: string;
    examDate: string;
    marks: number;
    maxMarks: number;
    percent: number;
  };
  /** Mean of the per-paper percentages (each paper counts once), rounded to one decimal. */
  averagePercent: number;
  highestPercent: number;
  lowestPercent: number;
  /** Percent change from the first to the latest paper; null with fewer than two papers. */
  trend: number | null;
  /** Oldest first, for a progress chart. */
  history: { id: string; title: string; examDate: string; percent: number }[];
};

const pct = (marks: number, max: number) => (marks / max) * 100;
const round1 = (n: number) => Math.round(n * 10) / 10;

export function analyseResults(rows: ResultPoint[]): ResultAnalytics | null {
  const valid = rows
    .filter((r) => r.maxMarks > 0 && r.marks >= 0 && r.marks <= r.maxMarks)
    .map((r) => ({ ...r, percent: pct(r.marks, r.maxMarks) }))
    .sort((a, b) => a.examDate.localeCompare(b.examDate));
  if (valid.length === 0) return null;

  const percents = valid.map((r) => r.percent);
  const last = valid[valid.length - 1]!;
  const first = valid[0]!;
  return {
    count: valid.length,
    latest: {
      id: last.id,
      title: last.title,
      examDate: last.examDate,
      marks: last.marks,
      maxMarks: last.maxMarks,
      percent: round1(last.percent),
    },
    averagePercent: round1(percents.reduce((sum, p) => sum + p, 0) / percents.length),
    highestPercent: round1(Math.max(...percents)),
    lowestPercent: round1(Math.min(...percents)),
    trend: valid.length >= 2 ? round1(last.percent - first.percent) : null,
    history: valid.map((r) => ({
      id: r.id,
      title: r.title,
      examDate: r.examDate,
      percent: round1(r.percent),
    })),
  };
}
