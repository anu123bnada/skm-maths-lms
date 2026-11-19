/**
 * Pure helpers for the student portal: money, attendance, progress, lesson
 * access and live-session phases. No I/O, so everything here is unit tested.
 * The database stays the security boundary; these only decide how data that
 * RLS already allowed is presented.
 */

export type InvoiceStatus = "unpaid" | "pending_review" | "paid" | "waived" | "void";

export type InvoiceLike = {
  classId: string;
  billingMonth: string; // YYYY-MM-01
  amountLkr: number;
  status: InvoiceStatus;
};

/** First day of the month containing `date` (YYYY-MM-DD or ISO), as YYYY-MM-01. */
export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** Invoices that still need money or a staff decision. */
export const isOutstanding = (i: Pick<InvoiceLike, "status">) =>
  i.status === "unpaid" || i.status === "pending_review";

/** Invoices that unlock paid content (matches private.student_has_class_access). */
export const unlocksAccess = (i: Pick<InvoiceLike, "status">) =>
  i.status === "paid" || i.status === "waived";

export type BillingOverview<T extends InvoiceLike> = {
  /** Invoices for the current month (usually one per enrolled class). */
  thisMonth: T[];
  /** Everything unpaid or awaiting review, oldest first. */
  outstanding: T[];
  outstandingTotalLkr: number;
};

export function summariseInvoices<T extends InvoiceLike>(
  invoices: T[],
  today: string,
): BillingOverview<T> {
  const month = monthStart(today);
  const outstanding = invoices
    .filter((i) => i.status !== "void" && isOutstanding(i))
    .sort((a, b) => a.billingMonth.localeCompare(b.billingMonth));
  return {
    thisMonth: invoices.filter((i) => i.billingMonth === month && i.status !== "void"),
    outstanding,
    outstandingTotalLkr: outstanding.reduce((sum, i) => sum + i.amountLkr, 0),
  };
}

/** Keys "classId|YYYY-MM-01" of months whose invoice unlocks content. */
export function paidMonthKeys(invoices: InvoiceLike[]): Set<string> {
  return new Set(
    invoices.filter(unlocksAccess).map((i) => `${i.classId}|${monthStart(i.billingMonth)}`),
  );
}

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

export type LessonAccess = "open" | "locked" | "notEnrolled";

/**
 * How a lesson shows in a list. RLS already hides lessons the student may not
 * see; this only labels them. Resources are still gated by the database:
 * free previews are always open, anything else needs current access and a
 * paid or waived invoice for the lesson's month.
 */
export function lessonAccess(input: {
  isFreePreview: boolean;
  accessCurrent: boolean;
  classId: string;
  billingMonth: string;
  paidMonths: Set<string>;
}): LessonAccess {
  if (input.isFreePreview) return "open";
  if (!input.accessCurrent) return "notEnrolled";
  return input.paidMonths.has(`${input.classId}|${monthStart(input.billingMonth)}`)
    ? "open"
    : "locked";
}

export type LessonProgressLike = { completedAt: string | null; progressPercent: number };

export type ClassProgress = { total: number; completed: number; percent: number };

export function classProgress(lessons: { progress: LessonProgressLike | null }[]): ClassProgress {
  const total = lessons.length;
  const completed = lessons.filter((l) => l.progress?.completedAt).length;
  return { total, completed, percent: total === 0 ? 0 : Math.round((completed / total) * 100) };
}

export type LessonState = "completed" | "inProgress" | "notStarted";

export function lessonState(progress: LessonProgressLike | null): LessonState {
  if (progress?.completedAt) return "completed";
  return progress && progress.progressPercent > 0 ? "inProgress" : "notStarted";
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
