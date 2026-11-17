import { ArrowRight, CalendarDays, Hourglass, School } from "lucide-react";
import Link from "next/link";

import { Panel } from "@/components/admin/ui";
import { EnrollmentBadge, gradeLabel, StudentStatusBadge } from "@/components/student/ui";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { DAY_NAMES, formatTime, pick } from "@/lib/public-content";
import { getPublicClasses } from "@/lib/public-data";
import { colomboToday, isAccessCurrent, listMyEnrollments } from "@/lib/student/data";
import { requireStudent } from "@/lib/student/session";
import { cn } from "@/lib/utils";

export default async function StudentDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const [{ student }, { locale, t }, { welcome }] = await Promise.all([
    requireStudent(),
    getI18n(),
    searchParams,
  ]);
  const d = t.student.dashboard;
  const [enrollments, classes] = await Promise.all([
    listMyEnrollments(student.id),
    getPublicClasses(),
  ]);
  const classById = new Map(classes.map((c) => [c.id, c]));
  const today = colomboToday();

  const current = enrollments.filter((e) => e.status === "pending" || isAccessCurrent(e, today));
  const sessions = enrollments
    .filter((e) => isAccessCurrent(e, today))
    .flatMap((e) => {
      const item = classById.get(e.classId);
      return item ? item.schedules.map((sch) => ({ ...sch, item })) : [];
    })
    .sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7) || a.startsAt.localeCompare(b.startsAt));

  return (
    <div>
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

        <Panel>
          <span className="bg-secondary text-primary grid size-11 place-items-center rounded-xl">
            <Hourglass className="size-5" aria-hidden />
          </span>
          <h2 className="mt-4 font-bold">{d.comingTitle}</h2>
          <p className="text-muted-foreground mt-1 text-sm">{d.comingBody}</p>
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
                        className="font-semibold hover:underline"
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
    </div>
  );
}
