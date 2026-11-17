"use server";

import { formValues, isUuid, type FormState } from "@/lib/admin/form";
import {
  actionContext,
  dbFailure,
  DENIED,
  INVALID,
  invalidFields,
  NOT_CHANGED,
  refreshContent,
} from "@/lib/admin/guard";
import { parseStaffEnrollment, parseStudentAdmin, parseStudentNote } from "@/lib/admin/validation";
import { colomboToday } from "@/lib/student/access";

// Every change below is written under the staff member's own session, so RLS and
// the column guards apply, and the audit triggers record who changed what.

export async function updateStudent(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  if (!isUuid(values.id)) return INVALID;
  const parsed = parseStudentAdmin(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const { data, error } = await ctx.supabase
    .from("students")
    .update(parsed.data)
    .eq("id", values.id)
    .select("id");
  if (error) return dbFailure(error, values);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return { status: "success", message: "Student updated." };
}

export async function addStudentNote(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseStudentNote(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const { error } = await ctx.supabase
    .from("student_notes")
    .insert({ ...parsed.data, author_id: ctx.profile.id });
  if (error) return dbFailure(error, values);
  refreshContent();
  return { status: "success", message: "Note added." };
}

/**
 * Staff enrol a student directly. This is an authorised decision by staff, but
 * it still does not unlock paid content: that needs a paid or waived invoice
 * for each month.
 */
export async function enrollStudent(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseStaffEnrollment(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const today = colomboToday();
  if (parsed.data.access_expires_on && parsed.data.access_expires_on < today) {
    return invalidFields({ access_expires_on: "Must be today or later." }, values);
  }

  const { data: existing, error: readError } = await ctx.supabase
    .from("enrollments")
    .select("id, status")
    .eq("student_id", parsed.data.student_id)
    .eq("class_id", parsed.data.class_id)
    .maybeSingle();
  if (readError) return dbFailure(readError, values);
  if (existing && ["pending", "active", "paused"].includes(String(existing.status))) {
    return {
      status: "error",
      message: `This student already has a ${existing.status} enrolment in that class. Review it in the list below.`,
      values,
    };
  }

  const row = {
    status: "active",
    enrolled_on: today,
    ended_on: null,
    access_expires_on: parsed.data.access_expires_on,
    reviewed_by: ctx.profile.id,
    reviewed_at: new Date().toISOString(),
    review_note: parsed.data.review_note,
  };
  const { error } = existing
    ? await ctx.supabase.from("enrollments").update(row).eq("id", existing.id)
    : await ctx.supabase
        .from("enrollments")
        .insert({ ...row, student_id: parsed.data.student_id, class_id: parsed.data.class_id });
  if (error) return dbFailure(error, values);
  refreshContent();
  return { status: "success", message: "Student enrolled." };
}
