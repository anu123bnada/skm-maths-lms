"use client";

import { Clock, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { savePracticeAnswer, submitPractice } from "@/app/student/(portal)/practice/actions";
import { fill } from "@/lib/practice/format";
import { formatClock, secondsRemaining } from "@/lib/practice/scoring";
import { cn } from "@/lib/utils";

export type RunnerQuestion = {
  id: string;
  kind: "mcq" | "written";
  marks: number;
  /** Already chosen for the reader's language. */
  body: string | null;
  options: { id: string; label: string; text: string | null }[];
};

export type RunnerAnswer = { optionId: string | null; text: string };

export type QuizLabels = Record<
  | "questionOf"
  | "marks"
  | "mark"
  | "timeLeft"
  | "untimed"
  | "timeUp"
  | "previous"
  | "next"
  | "submit"
  | "confirm"
  | "confirmUnanswered"
  | "saving"
  | "saved"
  | "saveFailed"
  | "writtenLabel"
  | "writtenNote"
  | "writtenHint"
  | "mcqNote"
  | "jump"
  | "answered"
  | "pickOne"
  | "noText",
  string
>;

export type RunnerLabels = {
  quiz: QuizLabels;
  errors: Record<string, string>;
};

type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * One question at a time, with a countdown that comes from the SERVER deadline. The browser clock
 * is only used to count down between server calls (its offset from the server is measured once),
 * and it decides nothing: the database rejects any answer after expires_at and does the marking.
 */
export function QuizRunner({
  attemptId,
  expiresAt,
  serverNow,
  questions,
  initialAnswers,
  labels,
}: {
  attemptId: string;
  expiresAt: string | null;
  serverNow: number;
  questions: RunnerQuestion[];
  initialAnswers: Record<string, RunnerAnswer>;
  labels: RunnerLabels;
}) {
  const router = useRouter();
  const q = labels.quiz;

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, RunnerAnswer>>(initialAnswers);
  const [save, setSave] = useState<Record<string, SaveState>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [left, setLeft] = useState<number | null>(() => secondsRemaining(expiresAt, serverNow));

  // Written answers that changed since they were last saved.
  const dirty = useRef(new Set<string>());
  const answersRef = useRef(answers);
  const submittedRef = useRef(false);
  // server clock minus browser clock, measured once when the page loaded
  const skew = useRef(0);

  // Keep the refs current for callbacks that must not close over stale state.
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  useEffect(() => {
    skew.current = serverNow - Date.now();
  }, [serverNow]);

  const current = questions[index]!;

  const errorText = useCallback(
    (code: string) => labels.errors[code] ?? labels.errors.unknown ?? "",
    [labels.errors],
  );

  const doSubmit = useCallback(
    async (auto: boolean) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      // Try to keep written answers typed in the last moments; the database drops any that are late.
      if (!auto) {
        await Promise.all(
          [...dirty.current].map((id) =>
            savePracticeAnswer({
              attemptId,
              questionId: id,
              text: answersRef.current[id]?.text ?? "",
            }),
          ),
        );
      }
      const result = await submitPractice(attemptId);
      if (!result.ok && result.error !== "practice_attempt_closed") {
        submittedRef.current = false;
        setSubmitting(false);
        setMessage(errorText(result.error));
        return;
      }
      router.refresh();
    },
    [attemptId, errorText, router],
  );

  // Countdown.
  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => {
      const remaining = secondsRemaining(expiresAt, Date.now() + skew.current);
      setLeft(remaining);
      if (remaining !== null && remaining <= 0) void doSubmit(true);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, doSubmit]);

  const setState = (id: string, state: SaveState) => setSave((s) => ({ ...s, [id]: state }));

  async function persist(id: string, optionId: string | null, text: string | null) {
    setState(id, "saving");
    const result = await savePracticeAnswer({ attemptId, questionId: id, optionId, text });
    if (result.ok) {
      dirty.current.delete(id);
      setState(id, "saved");
      setMessage(null);
    } else {
      setState(id, "error");
      setMessage(result.error === "practice_time_up" ? q.timeUp : errorText(result.error));
      if (result.error === "practice_time_up") void doSubmit(true);
    }
  }

  function choose(question: RunnerQuestion, optionId: string) {
    setAnswers((a) => ({ ...a, [question.id]: { optionId, text: "" } }));
    void persist(question.id, optionId, null);
  }

  function type(question: RunnerQuestion, text: string) {
    dirty.current.add(question.id);
    setAnswers((a) => ({ ...a, [question.id]: { optionId: null, text } }));
    setState(question.id, "idle");
  }

  function flush(question: RunnerQuestion) {
    if (question.kind === "written" && dirty.current.has(question.id)) {
      void persist(question.id, null, answersRef.current[question.id]?.text ?? "");
    }
  }

  function go(next: number) {
    flush(current);
    setIndex(Math.min(Math.max(next, 0), questions.length - 1));
  }

  const isAnswered = useCallback(
    (question: RunnerQuestion) => {
      const a = answers[question.id];
      return question.kind === "mcq" ? Boolean(a?.optionId) : Boolean(a?.text.trim());
    },
    [answers],
  );
  const unanswered = useMemo(
    () => questions.filter((question) => !isAnswered(question)).length,
    [questions, isAnswered],
  );

  function onSubmit() {
    const ask = unanswered > 0 ? fill(q.confirmUnanswered, { n: unanswered }) : q.confirm;
    if (window.confirm(ask)) void doSubmit(false);
  }

  const answer = answers[current.id];
  const state = save[current.id] ?? "idle";
  const timeUp = left !== null && left <= 0;
  const low = left !== null && left > 0 && left <= 60;

  return (
    <div className="space-y-5">
      <div className="bg-card sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3">
        <p className="text-sm font-semibold">
          {fill(q.questionOf, { n: index + 1, total: questions.length })}
        </p>
        <p
          className={cn(
            "flex items-center gap-2 text-sm font-semibold tabular-nums",
            low && "text-destructive",
          )}
          role="timer"
          aria-live={low ? "assertive" : "off"}
        >
          <Clock className="size-4" aria-hidden />
          {left === null ? q.untimed : `${q.timeLeft}: ${formatClock(left)}`}
        </p>
      </div>

      {timeUp && (
        <p
          role="status"
          className="bg-warning/15 text-warning rounded-xl px-4 py-3 text-sm font-medium"
        >
          {q.timeUp}
        </p>
      )}
      {message && !timeUp && (
        <p
          role="alert"
          className="bg-destructive/10 text-destructive rounded-xl px-4 py-3 text-sm font-medium"
        >
          {message}
        </p>
      )}

      <section aria-labelledby="question" className="bg-card rounded-2xl border p-5 sm:p-6">
        <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>{current.kind === "mcq" ? q.mcqNote : q.writtenNote}</span>
          <span>{fill(current.marks === 1 ? q.mark : q.marks, { n: current.marks })}</span>
        </div>
        <p
          id="question"
          className={cn(
            "mt-3 text-lg break-words whitespace-pre-wrap",
            !current.body && "text-muted-foreground italic",
          )}
        >
          {current.body ?? q.noText}
        </p>

        {current.kind === "mcq" ? (
          <fieldset className="mt-5 space-y-2" disabled={timeUp || submitting}>
            <legend className="sr-only">{q.pickOne}</legend>
            {current.options.map((option) => {
              const checked = answer?.optionId === option.id;
              return (
                <label
                  key={option.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors",
                    checked ? "border-primary bg-primary/5" : "hover:bg-muted/50",
                  )}
                >
                  <input
                    type="radio"
                    name={`q-${current.id}`}
                    checked={checked}
                    onChange={() => choose(current, option.id)}
                    className="accent-primary mt-1 size-4"
                  />
                  <span className="font-semibold">{option.label}.</span>
                  <span className="break-words whitespace-pre-wrap">{option.text ?? "—"}</span>
                </label>
              );
            })}
          </fieldset>
        ) : (
          <div className="mt-5">
            <label htmlFor="written" className="text-sm font-semibold">
              {q.writtenLabel}
            </label>
            <textarea
              id="written"
              rows={8}
              maxLength={5000}
              value={answer?.text ?? ""}
              disabled={timeUp || submitting}
              onChange={(event) => type(current, event.target.value)}
              onBlur={() => flush(current)}
              className="bg-background border-input focus-visible:border-primary mt-1.5 w-full resize-y rounded-xl border px-3.5 py-2.5"
            />
            <p className="text-muted-foreground mt-1 text-xs">{q.writtenHint}</p>
          </div>
        )}

        <p className="text-muted-foreground mt-4 h-5 text-xs" aria-live="polite">
          {state === "saving" && (
            <span className="inline-flex items-center gap-1">
              <LoaderCircle className="size-3 animate-spin" aria-hidden />
              {q.saving}
            </span>
          )}
          {state === "saved" && q.saved}
          {state === "error" && <span className="text-destructive">{q.saveFailed}</span>}
        </p>
      </section>

      <nav aria-label={q.jump} className="flex flex-wrap gap-2">
        {questions.map((question, i) => (
          <button
            key={question.id}
            type="button"
            onClick={() => go(i)}
            aria-current={i === index ? "step" : undefined}
            aria-label={`${fill(q.questionOf, { n: i + 1, total: questions.length })}${isAnswered(question) ? `, ${q.answered}` : ""}`}
            className={cn(
              "size-9 rounded-full border text-sm font-semibold tabular-nums",
              i === index && "border-primary ring-primary/30 ring-2",
              isAnswered(question) ? "bg-primary text-primary-foreground" : "bg-card",
            )}
          >
            {i + 1}
          </button>
        ))}
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => go(index - 1)}
            disabled={index === 0}
          >
            {q.previous}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => go(index + 1)}
            disabled={index === questions.length - 1}
          >
            {q.next}
          </Button>
        </div>
        <Button type="button" onClick={onSubmit} disabled={submitting || timeUp}>
          {submitting && <LoaderCircle className="animate-spin" aria-hidden />}
          {q.submit}
        </Button>
      </div>
    </div>
  );
}
