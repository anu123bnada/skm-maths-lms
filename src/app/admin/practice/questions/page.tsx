import { Plus } from "lucide-react";
import { adminTr } from "@/lib/admin/tr";
import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Panel, StatusBadge } from "@/components/admin/ui";
import { PracticeAdminNav } from "@/components/practice/admin-nav";
import { Button } from "@/components/ui/button";
import { isUuid } from "@/lib/admin/form";
import {
  listGrades,
  listPapers,
  listQuestions,
  listTopics,
  QUESTION_PAGE_SIZE,
  type QuestionFilters,
} from "@/lib/practice/admin";
import { DIFFICULTIES, QUESTION_KINDS, STATUSES } from "@/lib/practice/validation";
import { requirePortal } from "@/lib/auth/session";

import { setQuestionStatus } from "../actions";

export const metadata: Metadata = { title: "Practice questions" };

type Query = Record<
  "grade" | "topic" | "paper" | "status" | "kind" | "difficulty" | "page",
  string | undefined
>;

const control = "bg-background border-input w-full rounded-xl border px-3 py-2 text-sm";

function pick<T extends string>(value: string | undefined, allowed: readonly T[]): T | null {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

export default async function QuestionsPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Query>>;
}) {
  const tr = await adminTr();
  await requirePortal("admin");
  const query = await searchParams;
  const [grades, topics, papers] = await Promise.all([listGrades(), listTopics(), listPapers()]);

  const filters: QuestionFilters = {
    gradeId: isUuid(query.grade) ? query.grade : null,
    topicId: isUuid(query.topic) ? query.topic : null,
    paperId: isUuid(query.paper) ? query.paper : null,
    status: pick(query.status, STATUSES),
    kind: pick(query.kind, QUESTION_KINDS),
    difficulty: pick(query.difficulty, DIFFICULTIES),
  };
  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const { rows, total } = await listQuestions(filters, page);
  const pages = Math.max(1, Math.ceil(total / QUESTION_PAGE_SIZE));

  const withPage = (target: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query))
      if (value && key !== "page") params.set(key, value);
    if (target > 1) params.set("page", String(target));
    const text = params.toString();
    return `/admin/practice/questions${text ? `?${text}` : ""}`;
  };
  const newHref = `/admin/practice/questions/new${filters.topicId ? `?topic=${filters.topicId}` : filters.paperId ? `?paper=${filters.paperId}` : ""}`;

  return (
    <div>
      <AdminHeader
        title="Practice questions"
        description="Everything students can be asked, including drafts. Only published questions reach students."
        actions={
          <Button asChild>
            <Link href={newHref}>
              <Plus aria-hidden />
              {tr("New question")}
            </Link>
          </Button>
        }
      />
      <PracticeAdminNav current="questions" />

      <Panel title="Filter">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-xs font-semibold">
            {tr("Grade")}
            <select name="grade" defaultValue={filters.gradeId ?? ""} className={`${control} mt-1`}>
              <option value="">{tr("All grades")}</option>
              {grades.map((g) => (
                <option key={g.id} value={g.id}>
                  {tr(`Grade ${g.level}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold">
            {tr("Topic")}
            <select name="topic" defaultValue={filters.topicId ?? ""} className={`${control} mt-1`}>
              <option value="">{tr("All topics")}</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {tr(`Grade ${t.gradeLevel}`)} · {t.nameEn}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold">
            {tr("Paper")}
            <select name="paper" defaultValue={filters.paperId ?? ""} className={`${control} mt-1`}>
              <option value="">{tr("All papers")}</option>
              {papers.map((p) => (
                <option key={p.id} value={p.id}>
                  {tr(`Grade ${p.gradeLevel}`)} · {p.titleEn}
                  {p.examYear ? ` (${p.examYear})` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold">
            {tr("Status")}
            <select name="status" defaultValue={filters.status ?? ""} className={`${control} mt-1`}>
              <option value="">{tr("Any status")}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {tr(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold">
            {tr("Type")}
            <select name="kind" defaultValue={filters.kind ?? ""} className={`${control} mt-1`}>
              <option value="">{tr("Any type")}</option>
              <option value="mcq">{tr("Multiple choice")}</option>
              <option value="written">{tr("Written")}</option>
            </select>
          </label>
          <label className="text-xs font-semibold">
            {tr("Difficulty")}
            <select
              name="difficulty"
              defaultValue={filters.difficulty ?? ""}
              className={`${control} mt-1`}
            >
              <option value="">{tr("Any difficulty")}</option>
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {tr(d)}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
            <Button type="submit" size="sm">
              {tr("Apply filters")}
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/practice/questions">{tr("Clear")}</Link>
            </Button>
          </div>
        </form>
      </Panel>

      <Panel title={`Questions (${total})`} className="mt-6">
        {rows.length === 0 ? (
          <EmptyNote>No questions match. Add one with “New question”.</EmptyNote>
        ) : (
          <ul className="divide-y">
            {rows.map((q) => (
              <li key={q.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/admin/practice/questions/${q.id}`}
                    className="font-medium break-words hover:underline"
                  >
                    {(q.bodyEn ?? q.bodySi ?? "(image only)").slice(0, 140)}
                  </Link>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {tr(`Grade ${q.gradeLevel}`)} · {q.topicName} ·{" "}
                    {q.kind === "mcq" ? tr("Multiple choice") : tr("Written")} · {tr(q.difficulty)}{" "}
                    · {q.marks} {q.marks === 1 ? tr("mark") : tr("marks")}
                    {q.paperTitle && ` · ${q.paperTitle}${q.paperNo ? ` Q${q.paperNo}` : ""}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={q.status} />
                  {q.status !== "published" ? (
                    <ActionForm action={setQuestionStatus} compact>
                      <input type="hidden" name="id" value={q.id} />
                      <input type="hidden" name="status" value="published" />
                      <SubmitButton size="sm" variant="outline">
                        Publish
                      </SubmitButton>
                    </ActionForm>
                  ) : (
                    <ActionForm action={setQuestionStatus} compact>
                      <input type="hidden" name="id" value={q.id} />
                      <input type="hidden" name="status" value="draft" />
                      <SubmitButton size="sm" variant="ghost">
                        Unpublish
                      </SubmitButton>
                    </ActionForm>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {pages > 1 && (
          <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm">
            {page > 1 ? <Link href={withPage(page - 1)}>← Previous</Link> : <span />}
            <span className="text-muted-foreground">
              Page {page} of {pages}
            </span>
            {page < pages ? <Link href={withPage(page + 1)}>Next →</Link> : <span />}
          </nav>
        )}
      </Panel>
    </div>
  );
}
