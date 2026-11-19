/**
 * Pure helpers for the student portal: money, attendance, progress, lesson
 * access and live-session phases. No I/O, so everything here is unit tested.
 * The database stays the security boundary; these only decide how data that
 * RLS already allowed is presented.
 */

// ---------------------------------------------------------------- attendance

export type AttendanceStatus = "present" | "late" | "absent" | "excused";

export type AttendanceSummary = {
  present: number;
  late: number;
  absent: number;
  excused: number;
  total: number;
  /** Percentage attended (present + late) of sessions that count (excused ones do not), or null. */
  ratePercent: number | null;
};

export function summariseAttendance(rows: { status: AttendanceStatus }[]): AttendanceSummary {
  const counts = { present: 0, late: 0, absent: 0, excused: 0 };
  for (const row of rows) counts[row.status] += 1;
  const counted = counts.present + counts.late + counts.absent;
  return {
    ...counts,
    total: rows.length,
    ratePercent:
      counted === 0 ? null : Math.round(((counts.present + counts.late) / counted) * 100),
  };
}

// ------------------------------------------------------------------- results

/** marks / max as a whole percentage; null when max is not positive. */
export function scorePercent(marks: number, maxMarks: number): number | null {
  if (!(maxMarks > 0) || marks < 0) return null;
  return Math.round((marks / maxMarks) * 100);
}

/** "72" or "72.5" (no trailing zeros). */
export function formatMarks(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

// ------------------------------------------------------------------- lessons

export type ClassProgress = { total: number; completed: number; percent: number };

export function classProgress(lessons: { completed: boolean }[]): ClassProgress {
  const total = lessons.length;
  const completed = lessons.filter((l) => l.completed).length;
  return { total, completed, percent: total === 0 ? 0 : Math.round((completed / total) * 100) };
}

export type LessonState = "completed" | "inProgress" | "notStarted";

export function lessonState(lesson: { completed: boolean; progressPercent: number }): LessonState {
  if (lesson.completed) return "completed";
  return lesson.progressPercent > 0 ? "inProgress" : "notStarted";
}

// ------------------------------------------------------------- live sessions

export type LiveStatus = "scheduled" | "live" | "ended" | "cancelled";
export type SessionPhase = "live" | "upcoming" | "ended" | "cancelled";

export function sessionPhase(
  session: { status: LiveStatus; startsAt: string; endsAt: string },
  now: Date = new Date(),
): SessionPhase {
  if (session.status === "cancelled") return "cancelled";
  if (session.status === "ended") return "ended";
  const t = now.getTime();
  if (t >= new Date(session.endsAt).getTime()) return "ended";
  if (session.status === "live" || t >= new Date(session.startsAt).getTime()) return "live";
  return "upcoming";
}

// -------------------------------------------------------------- notifications

/** Only in-app paths are ever linked from a notification (the table also enforces it). */
export function safeAppPath(value: string | null): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return null;
  }
  return value;
}
