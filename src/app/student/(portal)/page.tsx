import { ArrowRight, Bell, CalendarDays, CircleAlert, School } from "lucide-react";
import Link from "next/link";

import { Panel } from "@/components/admin/ui";
import {
  EmptyState,
  formatDateTime,
  InvoiceBadge,
  LessonList,
  ProgressBar,
} from "@/components/student/parts";
import { ClearFormDraft } from "@/components/student/form-draft";
import {
  EnrollmentBadge,
  formatDate,
  gradeLabel,
  StudentStatusBadge,
} from "@/components/student/ui";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { listMyInvoices } from "@/lib/billing/data";
import { summariseInvoices } from "@/lib/billing/summarise";
import { listLessonsForClass } from "@/lib/content/student";
import { DAY_NAMES, formatLkr, formatTime, pick } from "@/lib/public-content";
import { listPublishedClasses } from "@/lib/student/classes";
import { navRoutes } from "@/lib/routes";
import { colomboToday, isAccessCurrent, listMyEnrollments } from "@/lib/student/data";
import { listLiveSessions } from "@/lib/student/live";
import { countUnreadNotifications, listAnnouncements } from "@/lib/student/notices";
import { requireStudent } from "@/lib/student/session";
import { classProgress, sessionPhase } from "@/lib/student/summary";
import { cn } from "@/lib/utils";

type Settled<T> = { ok: true; data: T } | { ok: false };

/** A secondary panel that fails shows its own error and leaves the rest of the dashboard usable. */
async function settle<T>(promise: Promise<T>): Promise<Settled<T>> {
  try {
    return { ok: true, data: await promise };
  } catch {
    return { ok: false };
  }
}

export default async function StudentDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const [{ profile, student }, { locale, t }, { welcome }] = await Promise.all([
    requireStudent(),
    getI18n(),
    searchParams,
  ]);
  const d = t.student.dashboard;
  const x = t.studentLms.dashboard;

  // The core of the page: failures here throw to the error boundary.
  const [enrollments, classes] = await Promise.all([
    listMyEnrollments(student.id),
    listPublishedClasses(),
  ]);
  const classById = new Map(classes.map((c) => [c.id, c]));
  const today = colomboToday();

  const current = enrollments.filter((e) => e.status === "pending" || isAccessCurrent(e, today));
  const activeEnrollments = enrollments.filter((e) => isAccessCurrent(e, today));
  const activeClassIds = activeEnrollments.map((e) => e.classId);

  const [billingResult, lessonsResult, noticesResult, unreadResult, liveResult] = await Promise.all(
    [
      // listMyInvoices throws when the read fails, so a failure shows an error, never "no fees".
      settle(listMyInvoices(student.id).then((rows) => summariseInvoices(rows))),
      settle(
        Promise.all(activeClassIds.map((id) => listLessonsForClass(id))).then((x) => x.flat()),
      ),
      settle(listAnnouncements(3)),
      settle(countUnreadNotifications(profile.id)),
      settle(listLiveSessions(0, 20)),
    ],
  );

  const sessions = activeEnrollments
    .flatMap((e) => {
      const item = classById.get(e.classId);
      return item ? item.schedules.map((sch) => ({ ...sch, item })) : [];
    })
    .sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7) || a.startsAt.localeCompare(b.startsAt));

  const billing = billingResult.ok ? billingResult.data : null;
  const lessons = lessonsResult.ok ? lessonsResult.data : [];
  const progress = classProgress(lessons);
  const latestLessons = [...lessons]
    .sort((a, b) => b.billingMonth.localeCompare(a.billingMonth) || a.sortOrder - b.sortOrder)
    .slice(0, 4);
  const nextLive = liveResult.ok
    ? liveResult.data.find((s) => {
        const phase = sessionPhase(s);
        return phase === "live" || phase === "upcoming";
      })
    : undefined;
  const failed = (
    <p role="alert" className="text-destructive flex items-start gap-2 text-sm">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      {t.studentLms.state.errorBody}
    </p>
  );

  return (
    <div>
      {welcome && <ClearFormDraft storageKey={`skm-onboarding-draft:${profile.id}`} />}
      {welcome && (
        <p
          role="status"
          className="bg-success/10 text-success mb-6 rounded-xl px-4 py-3 text-sm font-medium"
        >
          {d.justRegistered}
        </p>
      )}

      <p className="eyebrow">{t.portal.student}</p>
      <h1 className="text-title mt-2 font-extrabold">
        {d.welcome}
        {student.fullName ? `, ${student.fullName.split(" ")[0]}` : ""}
      </h1>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <Panel title={d.statusTitle} className="lg:col-span-2">
          <div className="flex flex-wrap items-center gap-3">
            <StudentStatusBadge status={student.status} t={t} />
          </div>
          <p className="text-muted-foreground mt-3 text-sm">{d.statusBody[student.status]}</p>
          <dl className="mt-5 grid gap-4 border-t pt-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground text-xs">{d.batch}</dt>
              <dd className="font-semibold">
                {student.gradeLevel ? gradeLabel(student.gradeLevel, locale, t) : "—"}
                {student.academicYear && ` · ${student.academicYear}`}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">{d.admissionNo}</dt>
              <dd className="tabular font-semibold">{student.admissionNo ?? d.notAssigned}</dd>
            </div>
          </dl>
        </Panel>

        <Panel title={x.paymentTitle}>
          {!billing ? (
            failed
          ) : billing.currentMonthStatus === "none" && billing.outstandingCount === 0 ? (
            <p className="text-muted-foreground text-sm">{x.paymentNone}</p>
          ) : (
            <>
              <p className="text-muted-foreground text-xs">{x.thisMonth}</p>
              <p className="mt-2">
                {billing.currentMonthStatus === "none" ? (
                  <span className="text-muted-foreground text-sm">{x.paymentNone}</span>
                ) : (
                  <InvoiceBadge status={billing.currentMonthStatus} t={t} />
                )}
              </p>
              <div className="mt-4 border-t pt-4 text-sm">
                <p className="text-muted-foreground text-xs">{x.outstanding}</p>
                {billing.outstandingCount === 0 ? (
                  <p className="mt-1 font-semibold">{x.outstandingNone}</p>
                ) : (
                  <p className="mt-1">
                    <span className="tabular text-lg font-bold">
                      {formatLkr(billing.outstandingTotalLkr, locale)}
                    </span>{" "}
                    <span className="text-muted-foreground">
                      · {billing.outstandingCount} {x.outstandingCount}
                    </span>
                  </p>
                )}
              </div>
            </>
          )}
          <Link
            href="/student/payments"
            className="text-primary mt-4 inline-block text-sm font-semibold hover:underline"
          >
            {x.viewPayments}
          </Link>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title={d.myClasses}>
          {current.length === 0 ? (
            <div className="text-center">
              <School className="text-muted-foreground mx-auto size-8" aria-hidden />
              <p className="text-muted-foreground mt-2 text-sm">{d.noClasses}</p>
              {(student.status === "pending" || student.status === "active") && (
                <Button asChild className="mt-4">
                  <Link href="/student/courses">
                    {d.browse}
                    <ArrowRight aria-hidden />
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <>
              <ul className="divide-y rounded-xl border">
                {current.map((e) => {
                  const item = classById.get(e.classId);
                  return (
                    <li
                      key={e.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                    >
                      <Link
                        href={`/student/courses/${e.classId}`}
                        className="font-semibold break-words hover:underline"
                      >
                        {item ? pick(locale, item.title) : "—"}
                      </Link>
                      <EnrollmentBadge status={e.status} t={t} />
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4 flex flex-wrap gap-4 text-sm font-semibold">
                <Link href="/student/classes" className="text-primary hover:underline">
                  {d.viewAll}
                </Link>
                <Link href="/student/courses" className="text-primary hover:underline">
                  {d.browse}
                </Link>
              </div>
            </>
          )}
        </Panel>

        <Panel title={d.timetableTitle}>
          {sessions.length === 0 ? (
            <div className="text-center">
              <CalendarDays className="text-muted-foreground mx-auto size-8" aria-hidden />
              <p className="text-muted-foreground mt-2 text-sm">{d.noTimetable}</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {sessions.map((sch, index) => (
                <li
                  key={index}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3",
                  )}
                >
                  <span>
                    <span className="font-semibold">{DAY_NAMES[locale][sch.day]}</span>
                    <span className="text-muted-foreground block text-xs">
                      {pick(locale, sch.item.title)}
                    </span>
                  </span>
                  <span className="tabular text-primary text-sm font-semibold">
                    {formatTime(sch.startsAt, locale)} – {formatTime(sch.endsAt, locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title={x.progressTitle}>
          {!lessonsResult.ok ? (
            failed
          ) : progress.total === 0 ? (
            <p className="text-muted-foreground text-sm">{x.noProgress}</p>
          ) : (
            <>
              <p className="tabular text-3xl font-extrabold">{progress.percent}%</p>
              <ProgressBar percent={progress.percent} label={x.progressTitle} className="mt-3" />
              <p className="text-muted-foreground mt-2 text-sm">
                {progress.completed} / {progress.total} {x.lessonsDone}
              </p>
            </>
          )}
        </Panel>

        <Panel title={x.liveTitle}>
          {!liveResult.ok ? (
            failed
          ) : nextLive ? (
            <div className="text-sm">
              <p className="font-bold break-words">{nextLive.title}</p>
              <p className="text-muted-foreground break-words">
                {pick(locale, nextLive.className) || "—"}
              </p>
              <p className="tabular mt-1">{formatDateTime(nextLive.startsAt, locale)}</p>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">{x.noLive}</p>
          )}
          <Link
            href="/student/live"
            className="text-primary mt-4 inline-block text-sm font-semibold hover:underline"
          >
            {x.viewLive}
          </Link>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title={x.lessonsTitle}>
          {!lessonsResult.ok ? (
            failed
          ) : latestLessons.length === 0 ? (
            <EmptyState>{x.noLessons}</EmptyState>
          ) : (
            <LessonList lessons={latestLessons} locale={locale} t={t} />
          )}
        </Panel>

        <Panel title={x.noticesTitle}>
          <div className="mb-3 flex items-center gap-2 text-sm">
            <Bell className="text-muted-foreground size-4" aria-hidden />
            {unreadResult.ok && (
              <span className="font-semibold">
                {unreadResult.data} {x.unread}
              </span>
            )}
          </div>
          {!noticesResult.ok ? (
            failed
          ) : noticesResult.data.length === 0 ? (
            <p className="text-muted-foreground text-sm">{x.noNotices}</p>
          ) : (
            <ul className="space-y-3">
              {noticesResult.data.map((a) => (
                <li key={a.id} className="text-sm">
                  <p className="font-semibold break-words">{pick(locale, a.title) || "—"}</p>
                  <p className="text-muted-foreground text-xs">
                    {formatDate(a.publishedAt, locale)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/student/notices"
            className="text-primary mt-4 inline-block text-sm font-semibold hover:underline"
          >
            {x.viewNotices}
          </Link>
        </Panel>
      </div>

      <nav aria-label={x.quickLinks} className="mt-6">
        <h2 className="sr-only">{x.quickLinks}</h2>
        <ul className="flex flex-wrap gap-2">
          {navRoutes("student")
            .filter((r) => r.path !== "/student")
            .map((r) => (
              <li key={r.key}>
                <Link
                  href={r.path}
                  className="bg-card hover:bg-secondary inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold"
                >
                  {r.label[locale]}
                </Link>
              </li>
            ))}
        </ul>
      </nav>
    </div>
  );
}
