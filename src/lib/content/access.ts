/**
 * Why a lesson is locked, for showing the student a reason. This is only an explanation:
 * the real gate is the database (`private.can_access_lesson`, RLS and the storage policy).
 * Pure, so it is unit tested.
 */
import { isAccessCurrent } from "@/lib/student/access";

export type LockReason = "not_enrolled" | "enrollment_pending" | "access_ended" | "unpaid_month";

export type AccessFacts = {
  isFreePreview: boolean;
  /** The student's enrolment in the lesson's class, if any. */
  enrollment: { status: string; accessExpiresOn: string | null } | null;
  /** Is there a paid or waived invoice for the lesson's billing month? */
  monthPaid: boolean;
  today: string;
};

/** null means the lesson is open to this student. */
export function lockReason(facts: AccessFacts): LockReason | null {
  if (facts.isFreePreview) return null;
  const e = facts.enrollment;
  if (!e || e.status === "cancelled") return "not_enrolled";
  if (e.status === "pending") return "enrollment_pending";
  if (!isAccessCurrent(e, facts.today)) return "access_ended";
  return facts.monthPaid ? null : "unpaid_month";
}

/** "2026-11-01" -> "2026-11" (value of an <input type="month">). */
export function monthInputValue(date: string): string {
  return date.slice(0, 7);
}
