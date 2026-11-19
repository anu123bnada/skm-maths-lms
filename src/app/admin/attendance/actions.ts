"use server";

import { formValues, type FormState } from "@/lib/admin/form";
import { actionContext, dbFailure, DENIED, invalidFields, refreshContent } from "@/lib/admin/guard";
import { parseAttendance } from "@/lib/admin/teaching";
import { listActiveRoster } from "@/lib/admin/teaching-data";

/** Saves a whole sheet for one class and date in a single upsert. */
export async function saveAttendance(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseAttendance(values);
  if (!parsed.ok) {
    return parsed.errors.sheet
      ? { status: "error", message: parsed.errors.sheet, errors: parsed.errors, values }
      : invalidFields(parsed.errors, values);
  }
  const sheet = parsed.data;

  // Only students with an active enrolment in this class can be marked.
  const roster = await listActiveRoster(ctx.supabase, sheet.class_id);
  const allowed = new Set(roster.map((r) => r.id));
  if (sheet.entries.some((e) => !allowed.has(e.student_id))) {
    return {
      status: "error",
      message: "Some students are not actively enrolled in this class. Reload the sheet.",
    };
  }

  const { error } = await ctx.supabase.from("attendance").upsert(
    sheet.entries.map((e) => ({
      class_id: sheet.class_id,
      session_date: sheet.session_date,
      student_id: e.student_id,
      status: e.status,
      note: e.note,
      marked_by: ctx.profile.id,
    })),
    { onConflict: "class_id,student_id,session_date" },
  );
  if (error) return dbFailure(error, values);
  refreshContent();
  return { status: "success", message: `Attendance saved for ${sheet.entries.length} students.` };
}
