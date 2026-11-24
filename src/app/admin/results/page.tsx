import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, Checkbox, Field, Select, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Pair, Panel, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { isUuid, isValidDate } from "@/lib/admin/form";
import {
  ASSESSMENT_TYPE_LABEL,
  ASSESSMENT_TYPES,
  MARK_STATUS_LABEL,
  MARK_STATUSES,
  type AssessmentType,
  type MarkStatus,
} from "@/lib/admin/paper-marks";
import {
  getExamMarks,
  getRoster,
  listClassOptions,
  listExamRevisions,
  listExams,
} from "@/lib/admin/teaching-data";
import { adminTr } from "@/lib/admin/tr";
import { requirePortal } from "@/lib/auth/session";

import { saveResults, setExamPublished } from "./actions";

export const metadata: Metadata = { title: "Results" };

const control =
  "bg-background border-input focus-visible:border-primary w-full rounded-xl border px-3.5 py-2.5 text-[0.9375rem]";

export default async function ResultsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tr = await adminTr();
  await requirePortal("admin");
  const params = await searchParams;
  const pick = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const classes = await listClassOptions();
  const classId =
    isUuid(pick("class")) && classes.some((c) => c.id === pick("class")) ? pick("class") : "";

  const editing =
    classId && pick("title") && pick("title").length <= 120 && isValidDate(pick("date"))
      ? { title: pick("title"), date: pick("date") }
      : null;
  const startNew = classId && pick("new") === "1";

  const [exams, roster, existing, revisions] = classId
    ? await Promise.all([
        listExams(classId),
        editing || startNew ? getRoster(classId) : Promise.resolve([]),
        editing ? getExamMarks(classId, editing.title, editing.date) : Promise.resolve(null),
        editing ? listExamRevisions(classId, editing.title, editing.date) : Promise.resolve([]),
      ])
    : [[], [], null, []];

  const showSheet = Boolean(classId && (editing || startNew));

  return (
    <div>
      <AdminHeader
        title="Results"
        description="Enter marks for a class and paper. Students see results only after you publish them. Leave a mark blank if nothing is recorded, or choose Absent or Not submitted. A typed 0 is a real zero."
        actions={
          <Button asChild variant="outline">
            <Link
              href={classId ? `/admin/results/import?class=${classId}` : "/admin/results/import"}
            >
              {tr("Import marks from CSV")}
            </Link>
          </Button>
        }
      />

      <Panel>
        <form method="get" className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <label htmlFor="class" className="text-sm font-semibold">
              {tr("Class")}
            </label>
            <select id="class" name="class" defaultValue={classId} className={`${control} mt-1.5`}>
              <option value="">{tr("Choose a class…")}</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="outline">
            {tr("Show exams")}
          </Button>
        </form>
      </Panel>

      {classId && (
        <Panel
          className="mt-6"
          title="Exams"
          description="Results are grouped by exam title and date."
          id="exams"
        >
          <div className="mb-4">
            <Button asChild>
              <Link href={`/admin/results?class=${classId}&new=1`}>{tr("Add an exam")}</Link>
            </Button>
          </div>
          {exams.length === 0 ? (
            <EmptyNote>{tr("No results entered for this class yet.")}</EmptyNote>
          ) : (
            <ul className="divide-y">
              {exams.map((exam) => {
                const allPublished = exam.published === exam.entered;
                const href = `/admin/results?class=${classId}&title=${encodeURIComponent(exam.title)}&date=${exam.examDate}`;
                return (
                  <li
                    key={`${exam.title}|${exam.examDate}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-semibold">
                        {exam.title}{" "}
                        <StatusBadge
                          status={allPublished ? "published" : "draft"}
                          label={
                            allPublished
                              ? "Published"
                              : exam.published === 0
                                ? "Hidden"
                                : "Partly published"
                          }
                        />
                      </p>
                      <p className="text-muted-foreground text-sm">
                        {exam.examDate} ·{" "}
                        {tr(
                          ASSESSMENT_TYPE_LABEL[exam.assessmentType as AssessmentType] ??
                            exam.assessmentType,
                        )}
                        {exam.topic && ` · ${exam.topic}`} · {exam.summary.graded} {tr("marked")}
                        {exam.summary.absent > 0 && ` · ${exam.summary.absent} ${tr("absent")}`}
                        {exam.summary.notSubmitted > 0 &&
                          ` · ${exam.summary.notSubmitted} ${tr("not submitted")}`}{" "}
                        · {tr("out of")} {exam.maxMarks}
                        {exam.passMarks !== null && ` (${tr("pass mark")} ${exam.passMarks})`}
                        {exam.average !== null && ` · ${tr("average")} ${exam.average}%`}
                        {exam.summary.passRatePercent !== null &&
                          ` · ${tr("pass rate")} ${exam.summary.passRatePercent}%`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button asChild variant="outline" size="sm">
                        <Link href={href}>{tr("Edit marks")}</Link>
                      </Button>
                      <ActionForm action={setExamPublished} compact>
                        <input type="hidden" name="class_id" value={classId} />
                        <input type="hidden" name="title" value={exam.title} />
                        <input type="hidden" name="exam_date" value={exam.examDate} />
                        <input
                          type="hidden"
                          name="publish"
                          value={allPublished ? "false" : "true"}
                        />
                        <SubmitButton size="sm" variant={allPublished ? "ghost" : "default"}>
                          {allPublished ? "Hide from students" : "Publish"}
                        </SubmitButton>
                      </ActionForm>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      {showSheet && (
        <Panel className="mt-6" title={editing ? `Marks: ${editing.title}` : "New exam"} id="sheet">
          {roster.length === 0 ? (
            <EmptyNote>{tr("No active enrolments in this class yet.")}</EmptyNote>
          ) : (
            <ActionForm action={saveResults}>
              <input type="hidden" name="class_id" value={classId} />
              {editing ? (
                <>
                  <input type="hidden" name="title" value={editing.title} />
                  <input type="hidden" name="exam_date" value={editing.date} />
                </>
              ) : (
                <Pair>
                  <Field
                    name="title"
                    label="Exam title"
                    required
                    maxLength={120}
                    placeholder="e.g. November monthly paper"
                  />
                  <Field name="exam_date" label="Exam date" type="date" required />
                </Pair>
              )}
              <div className="grid gap-5 sm:grid-cols-2">
                <Select
                  name="assessment_type"
                  label="Assessment type"
                  required
                  defaultValue={existing?.meta?.assessmentType ?? "weekly"}
                  options={ASSESSMENT_TYPES.map((k) => ({
                    value: k,
                    label: ASSESSMENT_TYPE_LABEL[k],
                  }))}
                />
                <Field
                  name="topic"
                  label="Topic (optional)"
                  maxLength={200}
                  defaultValue={existing?.meta?.topic ?? ""}
                />
                <Field
                  name="max_marks"
                  label="Total marks"
                  required
                  inputMode="decimal"
                  defaultValue={String(existing?.meta?.maxMarks ?? 100)}
                />
                <Field
                  name="pass_marks"
                  label="Pass mark (optional)"
                  inputMode="decimal"
                  defaultValue={existing?.meta?.passMarks?.toString() ?? ""}
                />
                <div className="sm:pt-2">
                  <Checkbox
                    name="is_published"
                    label="Visible to students"
                    defaultChecked={existing?.meta?.published ?? false}
                  />
                </div>
              </div>
              <ul className="divide-y">
                {roster.map((student) => (
                  <li
                    key={student.id}
                    className="grid items-start gap-2 py-3 sm:grid-cols-[1fr_8rem_10rem_1.4fr]"
                  >
                    <p className="pt-2.5 font-semibold">{student.name}</p>
                    <Field
                      name={`marks_${student.id}`}
                      label=""
                      inputMode="decimal"
                      aria-label={`Marks for ${student.name}`}
                      placeholder="Marks"
                      defaultValue={existing?.marks.get(student.id)?.marks?.toString() ?? ""}
                      className="[&>label]:sr-only"
                    />
                    <Select
                      name={`status_${student.id}`}
                      label={`Status for ${student.name}`}
                      defaultValue={existing?.marks.get(student.id)?.status ?? "graded"}
                      options={MARK_STATUSES.map((k) => ({
                        value: k,
                        label: MARK_STATUS_LABEL[k],
                      }))}
                      className="[&>label]:sr-only"
                    />
                    <Field
                      name={`feedback_${student.id}`}
                      label=""
                      aria-label={`Feedback for ${student.name}`}
                      maxLength={500}
                      placeholder="Feedback for the student (optional)"
                      defaultValue={existing?.marks.get(student.id)?.feedback ?? ""}
                      className="[&>label]:sr-only"
                    />
                  </li>
                ))}
              </ul>
              <SubmitButton>{tr("Save results")}</SubmitButton>
            </ActionForm>
          )}
        </Panel>
      )}

      {showSheet && editing && revisions.length > 0 && (
        <Panel
          className="mt-6"
          title="Changes to published marks"
          description="Every edit made after these marks were published."
          id="revisions"
        >
          <ul className="divide-y text-sm">
            {revisions.map((v) => (
              <li key={v.id} className="py-2">
                <span className="font-semibold">{v.studentName}</span>:{" "}
                {markText(v.oldStatus, v.oldMarks, tr)} →{" "}
                {v.action === "DELETE" ? tr("Removed") : markText(v.newStatus, v.newMarks, tr)}
                <span className="text-muted-foreground">
                  {" "}
                  · {v.changedBy} ·{" "}
                  {new Date(v.changedAt).toLocaleString("en-GB", { timeZone: "Asia/Colombo" })}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function markText(status: string | null, marks: number | null, tr: (s: string) => string): string {
  if (status === "graded" || status === null) return marks === null ? "—" : String(marks);
  return tr(MARK_STATUS_LABEL[status as MarkStatus] ?? status);
}
