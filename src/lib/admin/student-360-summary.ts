/**
 * Pure summaries behind the admin Student 360° view (src/lib/admin/student-360.ts).
 * Every figure states its own denominator, so nothing on screen is an unexplained score.
 */

export type AttendanceRow = { status: "present" | "late" | "absent" | "excused"; date: string };

export type AttendanceSummary = {
  /** Sessions with a mark in the window (excused included). */
  marked: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  /** (present + late) / (present + late + absent); excused sessions are left out. Null when 0. */
  ratePercent: number | null;
  /** Unbroken run of "absent" counted back from the most recent marked session. */
  currentAbsentStreak: number;
};

export function summariseAttendance(rows: AttendanceRow[]): AttendanceSummary {
  const count = (s: AttendanceRow["status"]) => rows.filter((r) => r.status === s).length;
  const present = count("present");
  const late = count("late");
  const absent = count("absent");
  const excused = count("excused");
  const counted = present + late + absent;
  let streak = 0;
  for (const r of [...rows].sort((a, b) => b.date.localeCompare(a.date))) {
    if (r.status === "excused") continue;
    if (r.status !== "absent") break;
    streak += 1;
  }
  return {
    marked: rows.length,
    present,
    late,
    absent,
    excused,
    ratePercent: counted === 0 ? null : Math.round(((present + late) / counted) * 100),
    currentAbsentStreak: streak,
  };
}

export type InvoiceRow = {
  billingMonth: string;
  amountLkr: number;
  status: "unpaid" | "pending_review" | "paid" | "waived" | "void";
  /** Verified payments against this invoice. */
  verifiedLkr: number;
};

export type BillingSummary = {
  invoices: number;
  /** Sum of (amount − verified) over unpaid and pending-review invoices. */
  outstandingLkr: number;
  openInvoices: number;
  paid: number;
  waived: number;
};

export function summariseBilling(rows: InvoiceRow[]): BillingSummary {
  const open = rows.filter((r) => r.status === "unpaid" || r.status === "pending_review");
  return {
    invoices: rows.filter((r) => r.status !== "void").length,
    outstandingLkr: open.reduce((sum, r) => sum + Math.max(0, r.amountLkr - r.verifiedLkr), 0),
    openInvoices: open.length,
    paid: rows.filter((r) => r.status === "paid").length,
    waived: rows.filter((r) => r.status === "waived").length,
  };
}

export type PracticeAttemptRow = {
  status: "in_progress" | "submitted" | "graded";
  autoScore: number;
  autoMax: number;
};

export type PracticeSummary = {
  finished: number;
  inProgress: number;
  /** Sum of MCQ marks scored / sum of MCQ marks available over finished attempts. Null when 0. */
  mcqPercent: number | null;
  mcqScored: number;
  mcqAvailable: number;
};

export function summarisePractice(rows: PracticeAttemptRow[]): PracticeSummary {
  const finished = rows.filter((r) => r.status !== "in_progress");
  const scored = finished.reduce((s, r) => s + r.autoScore, 0);
  const available = finished.reduce((s, r) => s + r.autoMax, 0);
  return {
    finished: finished.length,
    inProgress: rows.length - finished.length,
    mcqPercent: available === 0 ? null : Math.round((scored / available) * 100),
    mcqScored: scored,
    mcqAvailable: available,
  };
}
