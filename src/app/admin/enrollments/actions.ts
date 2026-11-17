"use server";

import {
  parseExpiry,
  parseReview,
  reviewPatch,
  type EnrollmentStatus,
} from "@/lib/admin/enrollment";
import { formValues, type FormState } from "@/lib/admin/form";
import {
  actionContext,
  dbFailure,
  DENIED,
  INVALID,
  invalidFields,
  NOT_CHANGED,
  refreshContent,
} from "@/lib/admin/guard";
import { colomboToday } from "@/lib/student/access";

export async function reviewEnrollment(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseReview(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const { data: current, error: readError } = await ctx.supabase
    .from("enrollments")
    .select("status, enrolled_on")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (readError) return dbFailure(readError, values);
  if (!current) return INVALID;

  const result = reviewPatch(
    { status: current.status as EnrollmentStatus, enrolledOn: String(current.enrolled_on) },
    parsed.data,
    ctx.profile.id,
    colomboToday(),
  );
  if (!result.ok) return { status: "error", message: result.error, values };

  // Optimistic check: only update if nobody changed the status in the meantime.
  const { data, error } = await ctx.supabase
    .from("enrollments")
    .update(result.patch)
    .eq("id", parsed.data.id)
    .eq("status", current.status)
    .select("id");
  if (error) return dbFailure(error, values);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return { status: "success", message: `Saved: ${String(result.patch.status)}.` };
}

export async function setEnrollmentExpiry(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseExpiry(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  // The database rejects an end date before the start date (enrollments_expiry_after_start).
  const { data, error } = await ctx.supabase
    .from("enrollments")
    .update({ access_expires_on: parsed.data.accessExpiresOn })
    .eq("id", parsed.data.id)
    .in("status", ["active", "paused"])
    .select("id");
  if (error) return dbFailure(error, values);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return {
    status: "success",
    message: parsed.data.accessExpiresOn ? "Access end date saved." : "Access end date removed.",
  };
}
