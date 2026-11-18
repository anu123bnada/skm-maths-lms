import { ArrowLeft, CircleCheck, CircleX, Hourglass } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Panel } from "@/components/admin/ui";
import { QuestionText, Stat } from "@/components/practice/bits";
import { QuizRunner, type RunnerAnswer } from "@/components/practice/quiz-runner";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { fill, pickText } from "@/lib/practice/format";
import { summariseAttempt } from "@/lib/practice/scoring";
import { getAttemptView, serverNowMs, type QuizQuestion } from "@/lib/practice/student";
import { isUuid } from "@/lib/admin/form";
import { requireStudent } from "@/lib/student/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Practice quiz" };

export default async function AttemptPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const [{ attemptId }, , { locale, t }] = await Promise.all([params, requireStudent(), getI18n()]);
  if (!isUuid(attemptId)) notFound();
  const view = await getAttemptView(attemptId);
  if (!view) notFound();

  const m = t.practice;
  const { attempt, questions } = view;

  if (attempt.status === "in_progress") {
    const initial: Record<string, RunnerAnswer> = {};
    for (const q of questions) {
      initial[q.id] = { optionId: q.answer?.optionId ?? null, text: q.answer?.text ?? "" };
    }
    return (
      <div>
        <h1 className="mb-5 text-xl font-extrabold">{pickText(attempt.title, locale)}</h1>
        <QuizRunner
          attemptId={attempt.id}
          expiresAt={attempt.expiresAt}
          serverNow={serverNowMs()}
          labels={{ quiz: m.quiz, errors: m.errors }}
          initialAnswers={initial}
          questions={questions.map((q) => ({
            id: q.id,
            kind: q.kind,
            marks: q.marks,
            body: pickText(q.body, locale),
            options: q.options.map((o) => ({
              id: o.id,
              label: o.label,
              text: pickText(o.body, locale),
            })),
          }))}
        />
      </div>
    );
  }

  const summary = summariseAttempt(attempt);
  const written = questions.filter((q) => q.kind === "written");

  return (
    <div className="space-y-6">
      <Link
        href="/student/practice"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm font-medium"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {m.result.back}
      </Link>
      <header>
        <h1 className="text-title font-extrabold">{m.result.title}</h1>
        <p className="text-muted-foreground mt-1">{pickText(attempt.title, locale)}</p>
      </header>

      {attempt.timedOut && (
        <p
          role="status"
          className="bg-warning/15 text-warning rounded-xl px-4 py-3 text-sm font-medium"
        >
          {m.result.timedOut}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label={m.result.mcqScore}
          value={attempt.autoMax > 0 ? `${attempt.autoScore} / ${attempt.autoMax}` : "—"}
          hint={attempt.autoMax > 0 ? `${summary.autoPct}% · ${m.result.mcqNote}` : m.result.noMcq}
        />
        {attempt.manualMax > 0 && (
          <Stat
            label={m.result.writtenScore}
            value={summary.isFinal ? `${attempt.manualScore} / ${attempt.manualMax}` : "—"}
            hint={
              summary.awaitingMarking > 0
                ? fill(m.result.writtenPending, { n: summary.awaitingMarking })
                : m.result.writtenMarked
            }
          />
        )}
        {attempt.manualMax > 0 && (
          <Stat
            label={m.result.total}
            value={
              summary.isFinal
                ? `${summary.total} / ${summary.totalMax} (${summary.totalPct}%)`
                : "—"
            }
            hint={summary.isFinal ? undefined : m.result.totalPending}
          />
        )}
      </div>

      <Panel title={m.result.review}>
        <ol className="space-y-6">
          {questions.map((q) => (
            <ReviewItem key={q.id} q={q} locale={locale} m={m} />
          ))}
        </ol>
        {written.length === 0 && questions.length === 0 && <p>{m.history.empty}</p>}
      </Panel>

      <Button asChild variant="outline">
        <Link href="/student/practice">{m.result.practiceAgain}</Link>
      </Button>
    </div>
  );
}

function ReviewItem({
  q,
  locale,
  m,
}: {
  q: QuizQuestion;
  locale: "en" | "si";
  m: Awaited<ReturnType<typeof getI18n>>["t"]["practice"];
}) {
  const chosen = q.answer?.optionId ?? null;
  const correctId = q.review?.correctOptionId ?? null;
  const explanation = q.review ? pickText(q.review.explanation, locale) : null;
  const model = q.review ? pickText(q.review.modelAnswer, locale) : null;
  const pendingMarks = q.kind === "written" && q.answer?.text && q.answer.marksAwarded === null;

  return (
    <li className="border-b pb-6 last:border-0 last:pb-0">
      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
        <span>
          {q.position}. {m.kindLabel[q.kind]} · {m.difficulty[q.difficulty]}
        </span>
        <span>{fill(m.result.marksOf, { got: q.answer?.marksAwarded ?? 0, max: q.marks })}</span>
      </div>
      <QuestionText
        text={pickText(q.body, locale)}
        fallback={m.quiz.noText}
        className="mt-2 text-base"
      />

      {q.kind === "mcq" ? (
        <ul className="mt-3 space-y-2">
          {q.options.map((o) => {
            const isCorrect = o.id === correctId;
            const isChosen = o.id === chosen;
            return (
              <li
                key={o.id}
                className={cn(
                  "flex items-start gap-3 rounded-xl border px-4 py-2.5 text-sm",
                  isCorrect && "border-success bg-success/10",
                  isChosen && !isCorrect && "border-destructive bg-destructive/10",
                )}
              >
                <span className="font-semibold">{o.label}.</span>
                <span className="flex-1 break-words whitespace-pre-wrap">
                  {pickText(o.body, locale) ?? "—"}
                </span>
                {isCorrect && (
                  <span className="text-success inline-flex items-center gap-1 text-xs font-semibold">
                    <CircleCheck className="size-4" aria-hidden />
                    {m.result.correctAnswer}
                  </span>
                )}
                {isChosen && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 text-xs font-semibold",
                      isCorrect ? "text-success" : "text-destructive",
                    )}
                  >
                    {!isCorrect && <CircleX className="size-4" aria-hidden />}
                    {m.result.yourAnswer}
                  </span>
                )}
              </li>
            );
          })}
          {!chosen && <li className="text-muted-foreground text-sm">{m.result.notAnswered}</li>}
        </ul>
      ) : (
        <div className="mt-3 space-y-3 text-sm">
          <div>
            <p className="font-semibold">{m.result.yourAnswer}</p>
            <QuestionText text={q.answer?.text ?? null} fallback={m.result.notAnswered} />
          </div>
          {pendingMarks && (
            <p className="text-warning inline-flex items-center gap-1.5 font-medium">
              <Hourglass className="size-4" aria-hidden />
              {m.result.awaitingMarks}
            </p>
          )}
          {model && (
            <div>
              <p className="font-semibold">{m.result.modelAnswer}</p>
              <QuestionText text={model} fallback="" />
            </div>
          )}
        </div>
      )}

      {explanation && (
        <div className="bg-muted/50 mt-3 rounded-xl p-3 text-sm">
          <p className="font-semibold">{m.result.explanation}</p>
          <QuestionText text={explanation} fallback="" />
        </div>
      )}
    </li>
  );
}
