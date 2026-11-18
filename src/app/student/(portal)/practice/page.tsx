import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Panel } from "@/components/admin/ui";
import { Meter, StageBadge, Stat } from "@/components/practice/bits";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { fill, pickText } from "@/lib/practice/format";
import { isPracticeErrorCode } from "@/lib/practice/errors";
import {
  averageAutoPct,
  QUIZ_MINUTES,
  QUIZ_SIZES,
  revisionPlan,
  summariseAttempt,
} from "@/lib/practice/scoring";
import {
  getOpenAttempt,
  getPaperOverview,
  getTopicOverview,
  listMyAttempts,
} from "@/lib/practice/student";
import { formatDate, gradeLabel } from "@/components/student/ui";
import { requireStudent } from "@/lib/student/session";

import { startPractice } from "./actions";

export const metadata: Metadata = { title: "Mathematics practice" };

const selectClass =
  "bg-background border-input focus-visible:border-primary w-full rounded-xl border px-3 py-2 text-sm";

export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ student }, { locale, t }, query] = await Promise.all([
    requireStudent(),
    getI18n(),
    searchParams,
  ]);
  const m = t.practice;

  const [topics, papers, attempts, open] = await Promise.all([
    getTopicOverview(),
    getPaperOverview(),
    listMyAttempts(25),
    getOpenAttempt(),
  ]);

  const errorCode = isPracticeErrorCode(query.error) ? query.error : null;
  const finished = attempts.filter((a) => a.status !== "in_progress");
  const average = averageAutoPct(finished);
  const answered = topics.reduce((sum, topic) => sum + topic.answered, 0);
  const correct = topics.reduce((sum, topic) => sum + topic.correct, 0);
  const awaiting = finished.reduce((sum, a) => sum + a.manualPending, 0);
  const plan = revisionPlan(topics);
  const isOL = (student.gradeLevel ?? 0) >= 10;

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-title font-extrabold">{m.title}</h1>
        <p className="text-muted-foreground mt-2 max-w-2xl">{m.lead}</p>
        {student.gradeLevel && (
          <p className="text-muted-foreground mt-1 text-sm font-medium">
            {gradeLabel(student.gradeLevel, locale, t)}
          </p>
        )}
      </header>

      {errorCode && (
        <p
          role="alert"
          className="bg-destructive/10 text-destructive rounded-xl px-4 py-3 text-sm font-medium"
        >
          {m.errors[errorCode]}
        </p>
      )}

      {student.gradeLevel === null && <p className="text-muted-foreground">{m.noGrade}</p>}

      {open && (
        <Panel title={m.open.title}>
          <p>{fill(m.open.body, { title: pickText(open.title, locale) ?? "—" })}</p>
          <Button asChild className="mt-4">
            <Link href={`/student/practice/attempt/${open.id}`}>
              {m.open.cta}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </Panel>
      )}

      <section aria-labelledby="progress">
        <h2 id="progress" className="mb-3 text-lg font-bold">
          {m.stats.title}
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={m.stats.finished} value={finished.length} />
          <Stat label={m.stats.average} value={average === null ? m.stats.none : `${average}%`} />
          <Stat label={m.stats.answered} value={answered} />
          <Stat label={m.stats.correct} value={correct} />
        </div>
        {awaiting > 0 && (
          <p className="text-muted-foreground mt-3 text-sm">
            {m.stats.awaiting}: {awaiting}
          </p>
        )}
      </section>

      <Panel title={m.revision.title} description={m.revision.lead}>
        {isOL && <p className="text-muted-foreground mb-4 text-sm">{m.revision.olNote}</p>}
        {plan.length === 0 ? (
          <p className="text-muted-foreground text-sm">{m.revision.empty}</p>
        ) : (
          <ol className="space-y-4">
            {plan.map(({ topic, accuracy, coverage, stage }) => (
              <li key={topic.topicId} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{pickText(topic.name, locale)}</h3>
                  <StageBadge stage={stage} t={t} />
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Meter label={m.revision.accuracy} value={accuracy} stage={stage} />
                  <Meter
                    label={m.revision.coverage}
                    value={coverage}
                    stage={stage === "strong" ? "strong" : "not_started"}
                  />
                </div>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Panel title={m.topics.title}>
        {topics.length === 0 ? (
          <p className="text-muted-foreground text-sm">{m.topics.empty}</p>
        ) : (
          <ul className="space-y-4">
            {topics.map((topic) => (
              <li key={topic.topicId} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold">{pickText(topic.name, locale)}</h3>
                  <p className="text-muted-foreground text-xs">
                    {fill(m.topics.questions, { n: topic.questionCount })} · {m.topics.easy}{" "}
                    {topic.easy} · {m.topics.medium} {topic.medium} · {m.topics.hard} {topic.hard}
                  </p>
                </div>
                {topic.questionCount === 0 ? (
                  <p className="text-muted-foreground mt-2 text-sm">{m.topics.noQuestions}</p>
                ) : (
                  <form
                    action={startPractice}
                    className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
                  >
                    <input type="hidden" name="scope" value="topic" />
                    <input type="hidden" name="topic_id" value={topic.topicId} />
                    <label className="text-xs font-semibold">
                      {m.topics.level}
                      <select name="difficulty" defaultValue="" className={`${selectClass} mt-1`}>
                        <option value="">{m.topics.anyLevel}</option>
                        <option value="easy">{m.difficulty.easy}</option>
                        <option value="medium">{m.difficulty.medium}</option>
                        <option value="hard">{m.difficulty.hard}</option>
                      </select>
                    </label>
                    <label className="text-xs font-semibold">
                      {m.topics.size}
                      <select name="count" defaultValue="10" className={`${selectClass} mt-1`}>
                        {QUIZ_SIZES.map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-semibold">
                      {m.topics.time}
                      <select name="minutes" defaultValue="" className={`${selectClass} mt-1`}>
                        <option value="">{m.topics.untimed}</option>
                        {QUIZ_MINUTES.map((minutes) => (
                          <option key={minutes} value={minutes}>
                            {fill(m.topics.minutes, { n: minutes })}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex items-end">
                      <Button type="submit" className="w-full">
                        {m.topics.start}
                      </Button>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={m.papers.title} description={m.papers.lead}>
        {papers.length === 0 ? (
          <p className="text-muted-foreground text-sm">{m.papers.empty}</p>
        ) : (
          <ul className="space-y-4">
            {papers.map((paper) => (
              <li key={paper.paperId} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{pickText(paper.title, locale)}</h3>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {m.papers.kind[paper.kind]}
                      {paper.examYear &&
                        ` · ${fill(m.papers.year, { year: paper.examYear })}`} ·{" "}
                      {fill(m.papers.questions, { n: paper.questionCount })} ·{" "}
                      {paper.durationMinutes
                        ? fill(m.papers.duration, { n: paper.durationMinutes })
                        : m.papers.noLimit}
                    </p>
                    {paper.sourceNote && (
                      <p className="text-muted-foreground mt-1 text-xs">
                        {fill(m.papers.source, { source: paper.sourceNote })}
                      </p>
                    )}
                    {paper.attempts > 0 && (
                      <p className="mt-1 text-xs">
                        {fill(m.papers.attempts, { n: paper.attempts })}
                        {paper.bestAutoPct !== null &&
                          ` · ${fill(m.papers.best, { pct: paper.bestAutoPct })}`}
                      </p>
                    )}
                  </div>
                  {paper.questionCount > 0 && (
                    <form action={startPractice}>
                      <input type="hidden" name="scope" value="paper" />
                      <input type="hidden" name="paper_id" value={paper.paperId} />
                      <Button type="submit" variant="outline">
                        {m.papers.start}
                      </Button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={m.history.title}>
        {attempts.length === 0 ? (
          <p className="text-muted-foreground text-sm">{m.history.empty}</p>
        ) : (
          <ul className="divide-y">
            {attempts.map((a) => {
              const summary = summariseAttempt(a);
              return (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{pickText(a.title, locale) ?? "—"}</p>
                    <p className="text-muted-foreground text-xs">
                      {a.scope === "paper" ? m.history.paperLabel : m.history.topicLabel} ·{" "}
                      {m.history.started} {formatDate(a.startedAt, locale)}
                      {a.timedOut && ` · ${m.history.timedOut}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span className="tabular-nums">
                      {a.status === "in_progress"
                        ? m.history.status.in_progress
                        : summary.autoPct === null
                          ? m.history.status[a.status]
                          : `${m.history.score} ${summary.autoPct}%`}
                    </span>
                    {a.status === "submitted" && (
                      <span className="text-muted-foreground text-xs">
                        {m.history.status.submitted}
                      </span>
                    )}
                    <Link
                      href={`/student/practice/attempt/${a.id}`}
                      className="text-primary font-semibold hover:underline"
                    >
                      {m.history.view}
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
