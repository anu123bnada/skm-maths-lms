import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ActionForm, SubmitButton } from "@/components/admin/form";
import { AdminHeader, Panel, StatusBadge } from "@/components/admin/ui";
import { QuestionText } from "@/components/practice/bits";
import { QuestionForm } from "@/components/practice/question-form";
import { isUuid } from "@/lib/admin/form";
import { getQuestion, listGrades, listPapers, listTopics } from "@/lib/practice/admin";
import { requirePortal } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

import { deleteQuestion } from "../../actions";

export const metadata: Metadata = { title: "Edit practice question" };

export default async function EditQuestionPage({
  params,
  searchParams,
}: {
  params: Promise<{ questionId: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  await requirePortal("admin");
  const [{ questionId }, query] = await Promise.all([params, searchParams]);
  if (!isUuid(questionId)) notFound();

  const [question, grades, topics, papers] = await Promise.all([
    getQuestion(questionId),
    listGrades(),
    listTopics(),
    listPapers(),
  ]);
  if (!question) notFound();

  return (
    <div>
      <AdminHeader
        title="Edit question"
        back={{ href: "/admin/practice/questions", label: "Questions" }}
        actions={<StatusBadge status={question.status} />}
      />

      {query.created && (
        <p
          role="status"
          className="bg-success/10 text-success mb-6 flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium"
        >
          <CircleCheck className="size-4" aria-hidden />
          Question created as a draft.
        </p>
      )}
      {question.timesUsed > 0 && (
        <p className="bg-warning/15 text-warning mb-6 rounded-xl px-4 py-3 text-sm font-medium">
          Students have attempted this question {question.timesUsed} time
          {question.timesUsed === 1 ? "" : "s"}. Changing the correct answer does not re-mark
          finished attempts; each keeps the marks it was given.
        </p>
      )}

      <Panel
        title="Preview"
        description="What a student sees. The correct option is marked for you only."
      >
        <QuestionText
          text={question.bodyEn ?? question.bodySi}
          fallback="—"
          className="text-base"
        />
        {question.bodyEn && question.bodySi && (
          <QuestionText text={question.bodySi} fallback="" className="mt-2 text-base" />
        )}
        {question.kind === "mcq" ? (
          <ul className="mt-4 space-y-2">
            {question.options.map((o) => (
              <li
                key={o.id}
                className={cn(
                  "flex items-start gap-3 rounded-xl border px-4 py-2.5 text-sm",
                  o.label === question.correctLabel && "border-success bg-success/10",
                )}
              >
                <span className="font-semibold">{o.label}.</span>
                <span className="flex-1 break-words whitespace-pre-wrap">{o.en ?? o.si}</span>
                {o.label === question.correctLabel && (
                  <span className="text-success text-xs font-semibold">Correct</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground mt-4 text-sm">
            Written question. Students type an answer and a teacher marks it. Nothing is marked
            automatically.
          </p>
        )}
      </Panel>

      <Panel title="Edit" className="mt-6">
        <QuestionForm grades={grades} topics={topics} papers={papers} question={question} />
      </Panel>

      <Panel
        title="Delete"
        description="A question that students have attempted cannot be deleted. Archive it instead."
        className="mt-6"
      >
        <ActionForm action={deleteQuestion} compact>
          <input type="hidden" name="id" value={question.id} />
          <SubmitButton variant="destructive" size="sm" confirm="Delete this question permanently?">
            Delete question
          </SubmitButton>
        </ActionForm>
      </Panel>
    </div>
  );
}
