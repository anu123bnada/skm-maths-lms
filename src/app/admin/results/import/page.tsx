import type { Metadata } from "next";

import { AdminHeader, Panel } from "@/components/admin/ui";
import { ASSESSMENT_TYPE_LABEL, ASSESSMENT_TYPES } from "@/lib/admin/paper-marks";
import { listClassOptions } from "@/lib/admin/teaching-data";
import { adminTr } from "@/lib/admin/tr";
import { requirePortal } from "@/lib/auth/session";

import { ImportHistory } from "@/components/admin/import-history";

import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import marks" };

export default async function ImportMarksPage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string }>;
}) {
  await requirePortal("admin");
  const [tr, classes, params] = await Promise.all([adminTr(), listClassOptions(), searchParams]);
  const copy = {
    class: tr("Class"),
    choose: tr("Choose…"),
    title: tr("Title"),
    date: tr("Exam date"),
    type: tr("Type"),
    topic: tr("Topic or paper"),
    max: tr("Maximum marks"),
    pass: tr("Pass mark (optional)"),
    preview: tr("Preview"),
    save: tr("Save as draft"),
    ready: tr("Ready to save"),
    notReady: tr("Fix the problems below, then preview again"),
    rows: tr("{n} rows read"),
    line: tr("Line"),
    admission: tr("Admission no."),
    student: tr("Student"),
    status: tr("Status"),
    marks: tr("Marks"),
    problems: tr("Problems"),
    missing: tr("Enrolled students not in the file"),
    saved: tr("Saved {n} results as a draft. They are not visible to students yet."),
    source: {
      csv: tr("Mark sheet (CSV or Excel)"),
      csvHint: tr(
        "Header row: admission_no, marks and optionally status (graded, absent, not_submitted). Students are matched by admission number only. Accepts .csv and .xlsx (no macros, up to 1000 rows).",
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
        admission_no: tr("Admission number"),
        marks: tr("Marks"),
        status: tr("Status"),
        feedback: tr("Teacher feedback"),
      },
    },
    draftNote: tr(
      "Importing only saves drafts. Publish from the Results screen when you have checked them; nothing is sent to anyone from here.",
    ),
    saveFailed: tr("The marks could not be saved. Nothing was changed."),
    fixFields: tr("Please fix the highlighted fields."),
    denied: tr("You do not have permission to make this change. Try signing in again."),
    graded: tr("Marked"),
    absent: tr("Absent"),
    not_submitted: tr("Not submitted"),
  };
  return (
    <div className="space-y-6">
      <AdminHeader
        title="Import marks"
        description="Upload or paste a CSV or Excel mark sheet, preview it, then save it as a draft."
        back={{ href: "/admin/results", label: "Results" }}
      />
      <Panel>
        <ImportForm
          classes={classes.map((c) => ({ value: c.id, label: tr(c.title) }))}
          types={ASSESSMENT_TYPES.map((t) => ({ value: t, label: tr(ASSESSMENT_TYPE_LABEL[t]) }))}
          copy={copy}
          initialClass={params.class ?? ""}
        />
      </Panel>
      <ImportHistory kind="marks" />
    </div>
  );
}
