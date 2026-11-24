"use server";

import { formValues } from "@/lib/admin/form";
import { actionContext, refreshContent } from "@/lib/admin/guard";
import { parseImportHeader } from "@/lib/admin/marks-import";
import { planMarksImport, type ImportPlan } from "@/lib/admin/marks-csv";
import { listActiveRoster } from "@/lib/admin/teaching-data";
import { adminTr } from "@/lib/admin/tr";
import { sourceFromForm } from "@/lib/spreadsheet/form-source";

export type ImportState =
  | { status: "idle" }
  | {
      status: "error";
      code: "saveFailed" | "fixFields" | "denied";
      message?: string;
      errors?: Record<string, string>;
    }
  | {
      status: "preview";
      plan: ImportPlan;
      readyToSave: boolean;
      headers: string[];
      fileName: string | null;
    }
  | { status: "saved"; saved: number };

/**
 * Mark-sheet import in two steps that share this one action. "preview" only reads and reports;
 * "save" re-reads everything on the server (nothing from the preview is trusted), refuses the whole
 * file if any row has a problem, and writes DRAFT results only: `is_published` is never touched,
 * so nothing becomes visible to students or guardians and no notification can start from here.
 * Students are matched by admission number among the class's actively enrolled students.
 */
export async function runMarksImport(
  _state: ImportState,
  formData: FormData,
): Promise<ImportState> {
  const ctx = await actionContext("staff");
  if (!ctx) return { status: "error", code: "denied" };

  const tr = await adminTr();
  const values = formValues(formData);
  const header = parseImportHeader(values);
  if (!header.ok) {
    return {
      status: "error",
      code: "fixFields",
      errors: Object.fromEntries(Object.entries(header.errors).map(([k, v]) => [k, tr(v)])),
    };
  }
  const source = await sourceFromForm(
    formData,
    ["admission_no", "marks", "status", "feedback"],
    tr,
  );
  if (!source.ok) return { status: "error", code: "fixFields", message: source.message };
  const roster = await listActiveRoster(ctx.supabase, header.data.class_id);
  const plan = planMarksImport(source.csv, roster, header.data.max_marks);
  const clean = plan.problems.length === 0 && plan.entries.length > 0;
  // Only the wording shown to staff is translated; the decision above uses the raw plan.
  const shown: ImportPlan = {
    ...plan,
    problems: plan.problems.map((p) => ({ ...p, message: tr(p.message) })),
  };

  const previewState = (ready: boolean): ImportState => ({
    status: "preview",
    plan: shown,
    readyToSave: ready,
    headers: source.headers,
    fileName: source.fileName,
  });
  if (values.intent !== "save") return previewState(clean);
  if (!clean) return previewState(false);

  const h = header.data;
  const { error } = await ctx.supabase.from("results").upsert(
    plan.entries.map((e) => ({
      class_id: h.class_id,
      student_id: e.studentId,
      title: h.title,
      exam_date: h.exam_date,
      exam_kind: h.exam_kind,
      assessment_type: h.assessment_type,
      topic: h.topic,
      marks: e.marks,
      mark_status: e.status,
      teacher_feedback: e.feedback,
      max_marks: h.max_marks,
      pass_marks: h.pass_marks,
      entered_by: ctx.profile.id,
    })),
    { onConflict: "student_id,class_id,title,exam_date" },
  );
  if (error) {
    console.error("[admin] marks import failed", error);
    return { status: "error", code: "saveFailed" };
  }
  await ctx.supabase.from("import_batches").insert({
    kind: "marks",
    source_format: source.source,
    file_name: source.fileName,
    class_id: h.class_id,
    rows_read: plan.rowsRead,
    rows_applied: plan.entries.length,
    created_by: ctx.profile.id,
  });
  refreshContent();
  return { status: "saved", saved: plan.entries.length };
}
