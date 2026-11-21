import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Panel } from "@/components/admin/ui";
import { ProgressBar } from "@/components/student/parts";
import { EnrollmentBadge, formatDate } from "@/components/student/ui";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { listLessonsForClass } from "@/lib/content/student";
import { pick } from "@/lib/public-content";
import { listPublishedClasses } from "@/lib/student/classes";
import { colomboToday, isAccessCurrent, listMyEnrollments } from "@/lib/student/data";
import { requireStudent } from "@/lib/student/session";
import { classProgress } from "@/lib/student/summary";

export const metadata: Metadata = { title: "My classes" };

export default async function MyClassesPage() {
  const [{ student }, { locale, t }] = await Promise.all([requireStudent(), getI18n()]);
  const m = t.student.myClasses;
  const [enrollments, classes] = await Promise.all([
    listMyEnrollments(student.id),
    listPublishedClasses(),
  ]);
  const titles = new Map(classes.map((c) => [c.id, pick(locale, c.title)]));
  const today = colomboToday();
  const lessons = (
    await Promise.all(
      enrollments
        .filter((e) => isAccessCurrent(e, today))
        .map((e) => listLessonsForClass(e.classId)),
    )
  ).flat();
  const l = t.studentLms.myClasses;

  return (
    <div>
      <h1 className="text-title font-extrabold">{m.title}</h1>
      <p className="text-muted-foreground mt-2">{m.lead}</p>

      {enrollments.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed px-4 py-12 text-center">
          <p className="text-muted-foreground text-sm">{m.empty}</p>
          <Button asChild className="mt-4">
            <Link href="/student/courses">
              {t.student.dashboard.browse}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
      ) : (
        <ul className="mt-8 space-y-4">
          {enrollments.map((e) => {
            const expired = e.accessExpiresOn !== null && e.accessExpiresOn < today;
            const progress = classProgress(lessons.filter((x) => x.classId === e.classId));
            return (
              <li key={e.id}>
                <Panel>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Link
                        href={`/student/courses/${e.classId}`}
                        className="text-lg font-bold hover:underline"
                      >
                        {/* A class that has since been unpublished still shows here, without a title. */}
                        {titles.get(e.classId) ?? "—"}
                      </Link>
                      <p className="text-muted-foreground text-sm">
                        {e.status === "pending" ? m.requestedOn : m.since}{" "}
                        {formatDate(e.enrolledOn, locale)}
                      </p>
                    </div>
                    <EnrollmentBadge status={e.status} t={t} />
                  </div>

                  {e.status === "active" && (
                    <p className="mt-3 text-sm">
                      {e.accessExpiresOn
                        ? `${expired ? m.accessEnded : m.accessUntil} ${formatDate(e.accessExpiresOn, locale)}`
                        : m.noExpiry}
                    </p>
                  )}
                  {isAccessCurrent(e, today) && (
                    <div className="mt-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="text-muted-foreground">{l.progress}</span>
                        <span className="tabular font-semibold">
                          {progress.total === 0
                            ? l.noLessons
                            : `${progress.completed} / ${progress.total}`}
                        </span>
                      </div>
                      {progress.total > 0 && (
                        <ProgressBar
                          percent={progress.percent}
                          label={l.progress}
                          className="mt-2"
                        />
                      )}
                      <Link
                        href={`/student/courses/${e.classId}#lessons`}
                        className="text-primary mt-3 inline-block text-sm font-semibold hover:underline"
                      >
                        {l.openLessons}
                      </Link>
                    </div>
                  )}
                  {e.reviewNote && (
                    <p className="bg-secondary mt-3 rounded-xl px-4 py-3 text-sm">
                      <span className="font-semibold">{m.note}: </span>
                      {e.reviewNote}
                    </p>
                  )}

                  {e.events.length > 0 && (
                    <details className="mt-4">
                      <summary className="text-primary cursor-pointer text-sm font-semibold">
                        {m.history}
                      </summary>
                      <ol className="mt-3 space-y-2 border-l-2 pl-4 text-sm">
                        {e.events.map((ev, index) => (
                          <li key={index}>
                            <span className="text-muted-foreground">
                              {formatDate(ev.at, locale)} ·{" "}
                            </span>
                            {t.student.enrollmentStatus[ev.toStatus]}
                            {ev.accessExpiresOn &&
                              ` · ${m.accessUntil} ${formatDate(ev.accessExpiresOn, locale)}`}
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                </Panel>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
