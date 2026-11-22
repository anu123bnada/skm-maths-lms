import type { Metadata } from "next";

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
    csv: tr("Student list (CSV)"),
    csvHint: tr(
      "Header row: full_name, grade, guardian_name, guardian_phone. Optional: admission_no, school, student_phone, guardian_relationship, guardian_whatsapp, guardian_email.",
    ),
    file: tr("Choose a CSV file"),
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
    partial: tr(
      "Created {n} students, then stopped at line {line}. Fix that row and import again: students already created are reported as duplicates.",
    ),
    note: tr(
      "Importing creates student records without a login. It never sends a message; use the student profile to create an activation link.",
    ),
    saveFailed: tr("The students could not be saved. Nothing was changed."),
    fixFields: tr("Please fix the highlighted fields."),
    denied: tr("You do not have permission to make this change. Try signing in again."),
  };
  return (
    <div>
      <AdminHeader
        title="Import students"
        description="Upload or paste a CSV list of students, preview it, then create them without logins."
        back={{ href: "/admin/students", label: "All students" }}
      />
      <Panel>
        {options.years.length === 0 || options.grades.length === 0 ? (
          <EmptyNote>No academic years or grades exist yet.</EmptyNote>
        ) : (
          <StudentImportForm
            years={options.years.map((y) => ({ value: y.value, label: tr(y.label) }))}
            grades={options.grades}
            copy={copy}
          />
        )}
      </Panel>
    </div>
  );
}
