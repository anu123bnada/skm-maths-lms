import { ArrowLeft, Download, ExternalLink, Eye, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Panel } from "@/components/admin/ui";
import { CompleteButton } from "@/components/content/complete-button";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { isUuid } from "@/lib/admin/form";
import { getLessonView, type LessonResourceView } from "@/lib/content/student";
import { pick } from "@/lib/public-content";
import { requireStudent } from "@/lib/student/session";

export const metadata: Metadata = { title: "Lesson" };

export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const [{ lessonId }, , { locale, t }] = await Promise.all([params, requireStudent(), getI18n()]);
  const m = t.content.lesson;
  const view = isUuid(lessonId) ? await getLessonView(lessonId) : null;

  // The student cannot see this lesson at all (not published, or another class). Say so
  // without revealing whether it exists.
  if (!view) {
    return (
      <div>
        <Panel>
          <h1 className="text-title font-extrabold">{m.unavailableTitle}</h1>
          <p className="text-muted-foreground mt-2">{m.unavailable}</p>
          <Button asChild className="mt-5">
            <Link href="/student/classes">{m.backToClasses}</Link>
          </Button>
        </Panel>
      </div>
    );
  }

  const { lesson, resources, progress } = view;
  const title = pick(locale, lesson.title);
  const summary = pick(locale, lesson.summary);
  const month = new Intl.DateTimeFormat(locale === "si" ? "si-LK" : "en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${lesson.billingMonth}T00:00:00Z`));
  const kindLabel: Record<LessonResourceView["kind"], string> = {
    video: m.video,
    pdf: m.pdf,
    worksheet: m.worksheet,
    link: m.link,
  };

  return (
    <div className="max-w-4xl">
      <Link
        href={`/student/courses/${lesson.classId}`}
        className="text-muted-foreground hover:text-foreground mb-3 inline-flex items-center gap-1.5 text-sm font-medium"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {m.back}
      </Link>

      <h1 className="text-title font-extrabold">{title}</h1>
      <p className="text-muted-foreground mt-2 text-sm">
        {lesson.unit && `${m.unit} ${lesson.unit.unitNo}: ${pick(locale, lesson.unit.title)} · `}
        {m.month}: {month}
        {lesson.isFreePreview && ` · ${m.freePreview}`}
      </p>
      {summary && <p className="mt-4">{summary}</p>}

      {lesson.locked ? (
        <Panel className="mt-8">
          <div className="flex items-start gap-3">
            <Lock className="text-muted-foreground mt-1 size-5 shrink-0" aria-hidden />
            <div>
              <h2 className="text-lg font-bold">{m.lockedTitle}</h2>
              <p className="mt-1">
                {lesson.lockReason ? m.reasons[lesson.lockReason] : m.unavailable}
              </p>
              {lesson.lockReason === "unpaid_month" && (
                <>
                  <p className="text-muted-foreground mt-2 text-sm">{m.payHint}</p>
                  <Button asChild className="mt-4">
                    <Link href="/student/payments">{m.goPayments}</Link>
                  </Button>
                </>
              )}
              {lesson.lockReason === "not_enrolled" && (
                <Button asChild className="mt-4">
                  <Link href="/student/courses">{m.browseClasses}</Link>
                </Button>
              )}
            </div>
          </div>
        </Panel>
      ) : (
        <>
          <section className="mt-8" aria-labelledby="materials">
            <h2 id="materials" className="text-lg font-bold">
              {m.resources}
            </h2>
            {resources.length === 0 ? (
              <p className="text-muted-foreground mt-3 text-sm">{m.noResources}</p>
            ) : (
              <ul className="mt-4 space-y-5">
                {resources.map((r) => (
                  <li key={r.id} className="bg-card shadow-card rounded-2xl border p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold">{r.title}</h3>
                      <span className="text-muted-foreground text-xs">
                        {kindLabel[r.kind]}
                        {r.durationSeconds
                          ? ` · ${Math.max(1, Math.round(r.durationSeconds / 60))} ${m.minutes}`
                          : ""}
                      </span>
                    </div>

                    {r.embedUrl && (
                      <div className="mt-4 aspect-video overflow-hidden rounded-xl bg-black">
                        <iframe
                          src={r.embedUrl}
                          title={`${m.videoTitle}: ${r.title}`}
                          className="size-full"
                          loading="lazy"
                          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                          allowFullScreen
                          referrerPolicy="strict-origin-when-cross-origin"
                        />
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2">
                      {r.hasFile && (
                        <>
                          <Button asChild size="sm" variant="outline">
                            <a
                              href={`/student/lessons/${lesson.id}/files/${r.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <Eye aria-hidden />
                              {m.view}
                              <span className="sr-only"> ({m.watchOn})</span>
                            </a>
                          </Button>
                          <Button asChild size="sm" variant="outline">
                            <a href={`/student/lessons/${lesson.id}/files/${r.id}?download=1`}>
                              <Download aria-hidden />
                              {m.download}
                            </a>
                          </Button>
                        </>
                      )}
                      {r.externalUrl && (
                        <Button asChild size="sm" variant="outline">
                          <a href={r.externalUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink aria-hidden />
                            {m.openLink}
                            <span className="sr-only"> ({m.watchOn})</span>
                          </a>
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Panel className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm">
                <span className="font-semibold">{m.progress}: </span>
                {progress.completed ? m.completed : `${progress.percent}%`}
              </p>
              <CompleteButton
                lessonId={lesson.id}
                initiallyCompleted={progress.completed}
                labels={{
                  markComplete: m.markComplete,
                  completed: m.completed,
                  markedComplete: m.markedComplete,
                  failed: m.markFailed,
                }}
              />
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
