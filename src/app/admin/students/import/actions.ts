"use server";

import { formValues } from "@/lib/admin/form";
import { actionContext, refreshContent } from "@/lib/admin/guard";
import { adminTr } from "@/lib/admin/tr";
import { getClassFormOptions } from "@/lib/admin/data";
import {
  duplicateKey,
  planStudentImport,
  type ExistingStudents,
  type StudentImportPlan,
} from "@/lib/admin/students-csv";

export type StudentImportState =
  | { status: "idle" }
  | { status: "error"; code: "saveFailed" | "fixFields" | "denied" }
  | { status: "preview"; plan: StudentImportPlan; readyToSave: boolean }
  | { status: "saved"; created: number }
  | { status: "partial"; created: number; failedLine: number };

/**
 * Student import in two steps that share this one action. "preview" reads and reports only. "save"
 * re-reads and re-validates everything on the server, refuses the whole file if any row has a problem
 * and then creates each student through admin_create_student (staff only, no login, nothing sent to
 * anyone). Each row is its own database call, so if one fails midway the rows before it exist; the
 * result says so and a second run reports those rows as duplicates rather than creating them twice.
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

  const plan = planStudentImport(values.csv ?? "", options.grades, yearId, existing);
  const clean = plan.problems.length === 0 && plan.rows.length > 0;
  const shown: StudentImportPlan = {
    ...plan,
    problems: plan.problems.map((p) => ({ ...p, message: tr(p.message) })),
  };
  if (values.intent !== "save" || !clean) {
    return { status: "preview", plan: shown, readyToSave: clean };
  }

  let created = 0;
  for (const r of plan.rows) {
    const { error } = await ctx.supabase.rpc("admin_create_student", {
      p_full_name: r.full_name,
      p_admission_no: r.admission_no,
      p_grade_id: r.grade_id,
      p_academic_year_id: r.academic_year_id,
      p_school: r.school,
      p_student_phone: r.student_phone,
      p_guardian_name: r.guardian_name,
      p_guardian_relationship: r.guardian_relationship,
      p_guardian_phone: r.guardian_phone,
      p_guardian_whatsapp: r.guardian_whatsapp,
      p_guardian_email: r.guardian_email,
      p_confirm_possible_duplicate: false,
    });
    if (error) {
      console.error("[admin] student import row failed", r.line, error.code);
      refreshContent();
      return created === 0
        ? { status: "error", code: "saveFailed" }
        : { status: "partial", created, failedLine: r.line };
    }
    created += 1;
  }
  refreshContent();
  return { status: "saved", created };
}
