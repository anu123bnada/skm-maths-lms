"use server";

import { getDictionary } from "@/i18n/dictionaries";
import { getLocale } from "@/i18n/server";
import { formValues, isUuid, type FormState } from "@/lib/admin/form";
import { refreshContent } from "@/lib/admin/guard";
import { getSessionProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

async function studentContext() {
  const profile = await getSessionProfile();
  if (!profile || profile.role !== "student") return null;
  return { profile, supabase: await createClient() };
}

/**
 * Request a place. Eligibility (registered, not suspended, class published, no
 * open request) is decided by the request_enrollment() RPC in the database, so
 * it cannot be skipped by calling the API directly. The result is always
 * `pending`: nothing here can grant access.
 */
export async function requestEnrollment(_state: FormState, formData: FormData): Promise<FormState> {
  const t = getDictionary(await getLocale()).student.courses;
  const ctx = await studentContext();
  if (!ctx) return { status: "error", message: t.errors.server };

  const values = formValues(formData);
  if (!isUuid(values.class_id)) return { status: "error", message: t.errors.unavailable };
  const note = (values.note ?? "").trim().slice(0, 500);

  const { error } = await ctx.supabase.rpc("request_enrollment", {
    p_class_id: values.class_id,
    p_note: note || null,
  });

  if (error) {
    const message =
      error.code === "P0001"
        ? t.errors.already
        : error.code === "P0002" && /registration/.test(error.message)
          ? t.errors.notRegistered
          : error.code === "P0002"
            ? t.errors.unavailable
            : error.code === "42501"
              ? t.notEligible
              : t.errors.server;
    if (message === t.errors.server) console.error("[enrol] request failed", error);
    return { status: "error", message, values };
  }

  refreshContent();
  return { status: "success", message: t.requested };
}

/** A student may withdraw their own request while it is still pending (RLS-enforced). */
export async function cancelEnrollmentRequest(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const t = getDictionary(await getLocale()).student.courses;
  const ctx = await studentContext();
  if (!ctx) return { status: "error", message: t.errors.server };

  const id = formValues(formData).id;
  if (!isUuid(id)) return { status: "error", message: t.errors.server };

  const { data, error } = await ctx.supabase
    .from("enrollments")
    .update({ status: "cancelled" })
    .eq("id", id)
    .eq("student_id", ctx.profile.id)
    .eq("status", "pending")
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("[enrol] cancel failed", error);
    return { status: "error", message: t.errors.server };
  }

  refreshContent();
  return { status: "success", message: t.cancelled };
}
