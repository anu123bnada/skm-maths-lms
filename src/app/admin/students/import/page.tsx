import type { Metadata } from "next";

import { ImportHistory } from "@/components/admin/import-history";
import { AdminHeader, EmptyNote, Panel } from "@/components/admin/ui";
import { getClassFormOptions } from "@/lib/admin/data";
import { adminTr } from "@/lib/admin/tr";
import { requirePortal } from "@/lib/auth/session";

import { StudentImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import students" };

export default async function ImportStudentsPage() {
  await requirePortal("admin");
  const [tr, options] = await Promise.all([adminTr(), getClassFormOptions()]);
  const copy = {
    year: tr("Academic year"),
    choose: tr("Choose…"),
    preview: tr("Preview"),
    save: tr("Create students"),
    ready: tr("Ready to save"),
    notReady: tr("Fix the problems below, then preview again"),
    rows: tr("{n} rows read"),
    line: tr("Line"),
    admission: tr("Admission no."),
    student: tr("Student"),
    grade: tr("Grade"),
    guardian: tr("Guardian"),
    problems: tr("Problems"),
    saved: tr("Created {n} students. They have no login yet and nothing was sent to anyone."),
    note: tr(
      "Importing creates student records without a login. It never sends a message; use the student profile to create an activation link. Either every row is created or none is.",
    ),
    saveFailed: tr("The students could not be saved. Nothing was changed."),
    fixFields: tr("Please fix the highlighted fields."),
    denied: tr("You do not have permission to make this change. Try signing in again."),
    source: {
      csv: tr("Student list (CSV or Excel)"),
      csvHint: tr(
        "Header row: full_name, grade, guardian_name, guardian_phone. Optional: admission_no, school, student_phone, guardian_relationship, guardian_whatsapp, guardian_email. Accepts .csv and .xlsx (no macros, up to 1000 rows).",
      ),
      file: tr("Choose a CSV or Excel file"),
      paste: tr("Or paste CSV text"),
      mapTitle: tr("Column mapping"),
      mapHint: tr(
        "If your columns have different names, choose which column holds each field, then preview again. Leave on automatic when the names already match.",
      ),
      mapAuto: tr("Automatic"),
      templateXlsx: tr("Download Excel template"),
      templateCsv: tr("Download CSV template"),
      fieldNames: {
        full_name: tr("Full name"),
        grade: tr("Grade"),
        guardian_name: tr("Guardian name"),
        guardian_phone: tr("Guardian phone"),
        admission_no: tr("Admission number"),
        school: tr("School"),
        student_phone: tr("Student phone"),
        guardian_relationship: tr("Relationship"),
        guardian_whatsapp: tr("Guardian WhatsApp"),
        guardian_email: tr("Guardian email"),
      },
    },
  };
  return (
    <div className="space-y-6">
      <AdminHeader
        title="Import students"
        description="Upload or paste a CSV or Excel list of students, preview it, then create them without logins."
        back={{ href: "/admin/students", label: "All students" }}
      />
      <Panel>
        {options.years.length === 0 || options.grades.length === 0 ? (
          <EmptyNote>No academic years or grades exist yet.</EmptyNote>
        ) : (
          <StudentImportForm
            years={options.years.map((y) => ({
              value: y.value,
              label: tr(y.label),
              current: y.label.includes("(current)"),
            }))}
            grades={options.grades}
            copy={copy}
          />
        )}
      </Panel>
      <ImportHistory kind="students" />
    </div>
  );
}
