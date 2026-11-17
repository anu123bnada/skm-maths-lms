import { isValidDate, reader, type Parsed, type RawValues } from "./form";

/**
 * Staff enrolment review: which actions are allowed from which status, and the
 * row change each one makes. Pure, so every transition is unit tested.
 *
 * An active enrolment never unlocks paid content by itself: lessons, live
 * sessions and papers also require a paid or waived invoice for the month
 * (private.student_has_class_access in the database).
 */

export const ENROLLMENT_STATUSES = [
  "pending",
  "active",
  "paused",
  "cancelled",
  "completed",
] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const REVIEW_ACTIONS = [
  "approve",
  "reject",
  "pause",
  "resume",
  "complete",
  "cancel",
  "reactivate",
] as const;
export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

const RULES: Record<
  ReviewAction,
  { from: readonly EnrollmentStatus[]; to: EnrollmentStatus; label: string }
> = {
  approve: { from: ["pending"], to: "active", label: "Approve" },
  reject: { from: ["pending"], to: "cancelled", label: "Reject" },
  pause: { from: ["active"], to: "paused", label: "Pause" },
  resume: { from: ["paused"], to: "active", label: "Resume" },
  complete: { from: ["active", "paused"], to: "completed", label: "Mark completed" },
  cancel: { from: ["active", "paused"], to: "cancelled", label: "Cancel enrolment" },
  reactivate: { from: ["cancelled", "completed"], to: "active", label: "Re-activate" },
};

export function actionsFor(status: EnrollmentStatus): { action: ReviewAction; label: string }[] {
  return REVIEW_ACTIONS.filter((a) => RULES[a].from.includes(status)).map((a) => ({
    action: a,
    label: RULES[a].label,
  }));
}

export type ReviewInput = {
  id: string;
  action: ReviewAction;
  note: string | null;
  accessExpiresOn: string | null;
};

export function parseReview(values: RawValues): Parsed<ReviewInput> {
  const r = reader(values);
  const id = r.uuid("id", { required: true });
  const action = r.oneOf("action", REVIEW_ACTIONS, { required: true });
  const note = r.text("review_note", { max: 500 });
  const expires = r.date("access_expires_on");
  if (action === "reject" && !note) r.fail("review_note", "Give the student a short reason.");
  return r.done({ id: id ?? "", action: action ?? "approve", note, accessExpiresOn: expires });
}

/**
 * The update to send for a review action, or an error when the action is not
 * allowed from the enrolment's current status (e.g. approving twice).
 */
export function reviewPatch(
  current: { status: EnrollmentStatus; enrolledOn: string },
  input: ReviewInput,
  actorId: string,
  today: string,
): { ok: true; patch: Record<string, unknown> } | { ok: false; error: string } {
  const rule = RULES[input.action];
  if (!rule.from.includes(current.status)) {
    return {
      ok: false,
      error: `This enrolment is ${current.status}, so it cannot be changed with “${rule.label}”. Reload the page.`,
    };
  }

  const startsToday = input.action === "approve" || input.action === "reactivate";
  const start = startsToday ? today : current.enrolledOn;
  if (
    input.accessExpiresOn &&
    (!isValidDate(input.accessExpiresOn) || input.accessExpiresOn < start)
  ) {
    return {
      ok: false,
      error: "The access end date must be on or after the enrolment start date.",
    };
  }

  const patch: Record<string, unknown> = {
    status: rule.to,
    reviewed_by: actorId,
    reviewed_at: new Date().toISOString(),
    review_note: input.note,
  };
  if (startsToday) {
    patch.enrolled_on = today;
    patch.ended_on = null;
  }
  if (rule.to === "active") patch.access_expires_on = input.accessExpiresOn;
  if (rule.to === "completed" || rule.to === "cancelled") patch.ended_on = today;
  return { ok: true, patch };
}

/** Change only the access end date of an active or paused enrolment. */
export function parseExpiry(
  values: RawValues,
): Parsed<{ id: string; accessExpiresOn: string | null }> {
  const r = reader(values);
  return r.done({
    id: r.uuid("id", { required: true }) ?? "",
    accessExpiresOn: r.date("access_expires_on"),
  });
}
