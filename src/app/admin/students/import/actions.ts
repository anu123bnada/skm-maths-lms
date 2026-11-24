"use server";

import { formValues } from "@/lib/admin/form";
import { actionContext, refreshContent } from "@/lib/admin/guard";
import { adminTr } from "@/lib/admin/tr";
import { getClassFormOptions } from "@/lib/admin/data";
import {
  duplicateKey,
  planStudentImport,
  type ExistingStudents,
  STUDENT_IMPORT_FIELDS,
  type StudentImportPlan,
} from "@/lib/admin/students-csv";
import { sourceFromForm } from "@/lib/spreadsheet/form-source";

export type StudentImportState =
  | { status: "idle" }
  | { status: "error"; code: "saveFailed" | "fixFields" | "denied"; message?: string }
  | {
      status: "preview";
      plan: StudentImportPlan;
      readyToSave: boolean;
      headers: string[];
      fileName: string | null;
    }
  | { status: "saved"; created: number };

/**
 * Student import in two steps that share this one action. "preview" reads and reports only. "save"
 * re-reads and re-validates everything on the server (nothing from the preview is trusted), refuses
 * the whole file if any row has a problem, then creates ALL students in one database transaction
 * (admin_import_students: staff only, no login, nothing sent to anyone) and records the batch in the
 * import history. If any row fails, nothing is created.
 */
export async function runStudentImport(
  _state: StudentImportState,
  formData: FormData,
): Promise<StudentImportState> {
  const ctx = await actionContext("staff");
  if (!ctx) return { status: "error", code: "denied" };

  const tr = await adminTr();
  const values = formValues(formData);
  const yearId = values.academic_year_id ?? "";
  const options = await getClassFormOptions();
  if (!options.years.some((y) => y.value === yearId)) {
    return { status: "error", code: "fixFields" };
  }

  const source = await sourceFromForm(formData, STUDENT_IMPORT_FIELDS, tr);
  if (!source.ok) return { status: "error", code: "fixFields", message: source.message };

  const { data, error: readError } = await ctx.supabase
    .from("students")
    .select("id, admission_no, grade_id, profiles!inner(full_name), guardians(phone)");
  if (readError) {
    console.error("[admin] student import could not read existing students", readError);
    return { status: "error", code: "saveFailed" };
  }
  const existing: ExistingStudents = { admissionNos: new Set(), duplicateKeys: new Set() };
  for (const s of (data ?? []) as unknown as Array<{
    admission_no: string | null;
    grade_id: string;
    profiles: { full_name: string } | { full_name: string }[] | null;
    guardians: { phone: string }[] | null;
  }>) {
    if (s.admission_no) existing.admissionNos.add(s.admission_no.trim().toLowerCase());
    const profile = Array.isArray(s.profiles) ? s.profiles[0] : s.profiles;
    if (!profile) continue;
    for (const g of s.guardians ?? []) {
      existing.duplicateKeys.add(duplicateKey(profile.full_name, s.grade_id, g.phone));
    }
  }

  const plan = planStudentImport(source.csv, options.grades, yearId, existing);
  const clean = plan.problems.length === 0 && plan.rows.length > 0;
  const shown: StudentImportPlan = {
    ...plan,
    problems: plan.problems.map((p) => ({ ...p, message: tr(p.message) })),
  };
  if (values.intent !== "save" || !clean) {
    return {
      status: "preview",
      plan: shown,
      readyToSave: clean,
      headers: source.headers,
      fileName: source.fileName,
    };
  }

  const { error } = await ctx.supabase.rpc("admin_import_students", {
    p_rows: plan.rows.map((r) => ({
      full_name: r.full_name,
      admission_no: r.admission_no,
      grade_id: r.grade_id,
      school: r.school,
      student_phone: r.student_phone,
      guardian_name: r.guardian_name,
      guardian_relationship: r.guardian_relationship,
      guardian_phone: r.guardian_phone,
      guardian_whatsapp: r.guardian_whatsapp,
      guardian_email: r.guardian_email,
    })),
    p_academic_year_id: yearId,
  });
  if (error) {
    // "row N: ..." comes from the database function; nothing was created.
    console.error("[admin] student import failed", error.code);
    const row = /^row (\d+):/.exec(error.message ?? "")?.[1];
    return {
      status: "error",
      code: "saveFailed",
      message: row
        ? tr("The import stopped at data row {n}. Nothing was created.").replace("{n}", row)
        : undefined,
    };
  }
  await ctx.supabase.from("import_batches").insert({
    kind: "students",
    source_format: source.source,
    file_name: source.fileName,
    rows_read: plan.rowsRead,
    rows_applied: plan.rows.length,
    created_by: ctx.profile.id,
  });
  refreshContent();
  return { status: "saved", created: plan.rows.length };
}
