import type { Metadata } from "next";
import { adminTr } from "@/lib/admin/tr";
import Link from "next/link";

import { ActionForm, Field, Select, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Pair, Panel, StatusBadge } from "@/components/admin/ui";
import { PracticeAdminNav } from "@/components/practice/admin-nav";
import { isUuid } from "@/lib/admin/form";
import {
  getSummary,
  listGrades,
  listPapers,
  listTopics,
  type GradeOption,
  type PaperRow,
  type TopicRow,
} from "@/lib/practice/admin";
import { percent } from "@/lib/practice/scoring";
import { PAPER_KINDS, STATUSES } from "@/lib/practice/validation";
import { requirePortal } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

import { savePaper, saveTopic } from "./actions";

export const metadata: Metadata = { title: "O/L practice bank" };

const statusOptions = STATUSES.map((value) => ({
  value,
  label: value[0]!.toUpperCase() + value.slice(1),
}));
const kindOptions = [
  { value: "past_paper", label: "Past paper" },
  { value: "model_paper", label: "Model paper" },
  { value: "teacher_set", label: "Teacher's set" },
];

function TopicFields({
  grades,
  values = {},
}: {
  grades: GradeOption[];
  values?: Record<string, string>;
}) {
  return (
    <>
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <Select
        name="grade_id"
        label="Grade"
        required
        defaultValue={values.grade_id}
        options={grades.map((g) => ({ value: g.id, label: `Grade ${g.level}` }))}
        placeholder="Choose a grade"
      />
      <Pair>
        <Field
          name="name_en"
          label="Topic (English)"
          required
          maxLength={120}
          defaultValue={values.name_en}
        />
        <Field
          name="name_si"
          label="Topic (Sinhala)"
          lang="si"
          required
          maxLength={120}
          defaultValue={values.name_si}
        />
      </Pair>
      <div className="flex flex-wrap items-end gap-6">
        <Field
          name="sort_order"
          label="Order"
          type="number"
          inputMode="numeric"
          className="w-28"
          defaultValue={values.sort_order || "0"}
          hint="Lower comes first."
        />
        <Select
          name="status"
          label="Status"
          required
          defaultValue={values.status || "draft"}
          options={statusOptions}
          className="w-44"
        />
      </div>
    </>
  );
}

function PaperFields({
  grades,
  values = {},
}: {
  grades: GradeOption[];
  values?: Record<string, string>;
}) {
  return (
    <>
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <Pair>
        <Select
          name="grade_id"
          label="Grade"
          required
          defaultValue={values.grade_id}
          options={grades.map((g) => ({ value: g.id, label: `Grade ${g.level}` }))}
          placeholder="Choose a grade"
        />
        <Select
          name="kind"
          label="Kind"
          required
          defaultValue={values.kind || "past_paper"}
          options={kindOptions}
        />
      </Pair>
      <Pair>
        <Field
          name="title_en"
          label="Title (English)"
          required
          maxLength={160}
          defaultValue={values.title_en}
        />
        <Field
          name="title_si"
          label="Title (Sinhala)"
          lang="si"
          required
          maxLength={160}
          defaultValue={values.title_si}
        />
      </Pair>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field
          name="exam_year"
          label="Year"
          type="number"
          inputMode="numeric"
          defaultValue={values.exam_year}
          hint="Required for a past paper."
        />
        <Field
          name="duration_minutes"
          label="Time limit (minutes)"
          type="number"
          inputMode="numeric"
          defaultValue={values.duration_minutes}
          hint="Leave empty for no limit."
        />
        <Select
          name="status"
          label="Status"
          required
          defaultValue={values.status || "draft"}
          options={statusOptions}
        />
      </div>
      <Field
        name="source_note"
        label="Where this paper comes from"
        maxLength={300}
        defaultValue={values.source_note}
        hint="A short note shown to students, e.g. the exam name. Enter questions yourself: do not copy a paper you do not have the right to use."
      />
    </>
  );
}

const topicValues = (t: TopicRow): Record<string, string> => ({
  id: t.id,
  grade_id: t.gradeId,
  name_en: t.nameEn,
  name_si: t.nameSi,
  sort_order: String(t.sortOrder),
  status: t.status,
});

const paperValues = (p: PaperRow): Record<string, string> => ({
  id: p.id,
  grade_id: p.gradeId,
  kind: p.kind,
  title_en: p.titleEn,
  title_si: p.titleSi,
  exam_year: p.examYear === null ? "" : String(p.examYear),
  duration_minutes: p.durationMinutes === null ? "" : String(p.durationMinutes),
  source_note: p.sourceNote ?? "",
  status: p.status,
});

export default async function AdminPracticePage({
  searchParams,
}: {
  searchParams: Promise<{ grade?: string }>;
}) {
  await requirePortal("admin");
  const tr = await adminTr();
  const query = await searchParams;
  const grades = await listGrades();
  const grade = grades.find((g) => g.id === query.grade && isUuid(query.grade)) ?? null;

  const [topics, papers, summary] = await Promise.all([
    listTopics(grade?.id),
    listPapers(grade?.id),
    getSummary(grade?.id),
  ]);
  const gradeLevel = new Map(grades.map((g) => [g.id, g.level]));

  return (
    <div>
      <AdminHeader
        title="O/L practice bank"
        description="Topics, papers and results for Grades 6 to 11. Students practise only their own grade, and only what you publish. Multiple-choice answers are marked automatically; written answers are marked by a teacher."
      />
      <PracticeAdminNav current="overview" />

      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter by grade">
        <Link
          href="/admin/practice"
          className={cn(
            "rounded-full border px-3 py-1 text-sm font-semibold",
            !grade ? "bg-secondary" : "bg-card",
          )}
        >
          {tr("All grades")}
        </Link>
        {grades.map((g) => (
          <Link
            key={g.id}
            href={`/admin/practice?grade=${g.id}`}
            className={cn(
              "rounded-full border px-3 py-1 text-sm font-semibold",
              grade?.id === g.id ? "bg-secondary" : "bg-card",
            )}
          >
            Grade {g.level}
          </Link>
        ))}
      </div>

      <Panel
        title="Result summary by topic"
        description="Counts come from finished attempts. Accuracy covers answers that have marks: every multiple-choice answer, and written answers a teacher has marked."
      >
        {summary.length === 0 ? (
          <EmptyNote>No topics yet.</EmptyNote>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-muted-foreground text-xs">
                <tr>
                  <th className="py-2 pr-3 font-semibold">{tr("Grade")}</th>
                  <th className="py-2 pr-3 font-semibold">Topic</th>
                  <th className="py-2 pr-3 font-semibold">Published / all questions</th>
                  <th className="py-2 pr-3 font-semibold">Attempts</th>
                  <th className="py-2 pr-3 font-semibold">Answers</th>
                  <th className="py-2 pr-3 font-semibold">Correct</th>
                  <th className="py-2 pr-3 font-semibold">Waiting for marking</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {summary.map((row) => {
                  const accuracy = percent(row.correct, row.answers);
                  return (
                    <tr key={row.topicId}>
                      <td className="py-2 pr-3">{gradeLevel.get(row.gradeId) ?? "—"}</td>
                      <td className="py-2 pr-3 font-medium">{row.name}</td>
                      <td className="py-2 pr-3 tabular-nums">
                        {row.publishedQuestions} / {row.totalQuestions}
                      </td>
                      <td className="py-2 pr-3 tabular-nums">{row.attempts}</td>
                      <td className="py-2 pr-3 tabular-nums">{row.answers}</td>
                      <td className="py-2 pr-3 tabular-nums">
                        {row.correct}
                        {accuracy !== null && ` (${accuracy}%)`}
                      </td>
                      <td className="py-2 pr-3 tabular-nums">
                        {row.awaitingMarking > 0 ? (
                          <Link
                            href="/admin/practice/marking"
                            className="text-primary font-semibold hover:underline"
                          >
                            {row.awaitingMarking}
                          </Link>
                        ) : (
                          0
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title={`Topics (${topics.length})`} className="mt-6">
        {topics.length === 0 ? (
          <EmptyNote>
            {tr(
              grade
                ? `No topics for Grade ${grade.level} yet. Add one below.`
                : "No topics yet. Add one below.",
            )}
          </EmptyNote>
        ) : (
          <ul className="space-y-3">
            {topics.map((topic) => (
              <li key={topic.id}>
                <details className="rounded-xl border">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span className="font-semibold">
                      Grade {topic.gradeLevel} · {topic.nameEn}
                    </span>
                    <StatusBadge status={topic.status} />
                  </summary>
                  <div className="space-y-4 border-t p-4">
                    <ActionForm action={saveTopic}>
                      <TopicFields grades={grades} values={topicValues(topic)} />
                      <SubmitButton>Save</SubmitButton>
                    </ActionForm>
                    <p className="text-sm">
                      <Link
                        href={`/admin/practice/questions?topic=${topic.id}`}
                        className="text-primary font-semibold hover:underline"
                      >
                        See this topic&apos;s questions
                      </Link>
                    </p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Add a topic"
        description="Topics belong to one grade. Students see a topic only while it is published."
        className="mt-6"
      >
        <ActionForm action={saveTopic}>
          <TopicFields grades={grades} values={grade ? { grade_id: grade.id } : {}} />
          <SubmitButton>Add topic</SubmitButton>
        </ActionForm>
      </Panel>

      <Panel title={`Papers (${papers.length})`} className="mt-6">
        {papers.length === 0 ? (
          <EmptyNote>
            {tr(
              grade
                ? `No papers for Grade ${grade.level} yet. Add one below, then add its questions.`
                : "No papers yet. Add one below, then add its questions.",
            )}
          </EmptyNote>
        ) : (
          <ul className="space-y-3">
            {papers.map((paper) => (
              <li key={paper.id}>
                <details className="rounded-xl border">
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span className="font-semibold">
                      Grade {paper.gradeLevel} · {paper.titleEn}
                      {paper.examYear ? ` (${paper.examYear})` : ""}{" "}
                      <span className="text-muted-foreground font-normal">
                        · {paper.questionCount} questions
                      </span>
                    </span>
                    <StatusBadge status={paper.status} />
                  </summary>
                  <div className="space-y-4 border-t p-4">
                    <ActionForm action={savePaper}>
                      <PaperFields grades={grades} values={paperValues(paper)} />
                      <SubmitButton>Save</SubmitButton>
                    </ActionForm>
                    <p className="text-sm">
                      <Link
                        href={`/admin/practice/questions?paper=${paper.id}`}
                        className="text-primary font-semibold hover:underline"
                      >
                        See this paper&apos;s questions
                      </Link>
                    </p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Add a paper"
        description={`Kinds: ${PAPER_KINDS.join(", ").replace(/_/g, " ")}. Add the questions afterwards from the Questions section.`}
        className="mt-6"
      >
        <ActionForm action={savePaper}>
          <PaperFields grades={grades} values={grade ? { grade_id: grade.id } : {}} />
          <SubmitButton>Add paper</SubmitButton>
        </ActionForm>
      </Panel>
    </div>
  );
}
