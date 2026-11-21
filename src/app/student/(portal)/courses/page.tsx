import { ArrowRight, CalendarClock, MapPin, Monitor } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { GradeFilter } from "@/components/site/class-blocks";
import { EnrollmentBadge, gradeLabel } from "@/components/student/ui";
import { getI18n } from "@/i18n/server";
import { formatLkr, parseGradeParam, pick } from "@/lib/public-content";
import { listPublishedClasses } from "@/lib/student/classes";
import { GRADE_LEVELS } from "@/lib/site";
import { listMyEnrollments } from "@/lib/student/data";
import { requireStudent } from "@/lib/student/session";

export const metadata: Metadata = { title: "Browse classes" };

export default async function CoursesPage({
  searchParams,
}: {
  searchParams: Promise<{ grade?: string | string[] }>;
}) {
  const [{ student }, { locale, t }, params] = await Promise.all([
    requireStudent(),
    getI18n(),
    searchParams,
  ]);
  const c = t.student.courses;
  const [classes, enrollments] = await Promise.all([
    listPublishedClasses(),
    listMyEnrollments(student.id),
  ]);
  const statusByClass = new Map(enrollments.map((e) => [e.classId, e.status]));

  // Default to the student's own grade; "all" shows every grade.
  const raw = Array.isArray(params.grade) ? params.grade[0] : params.grade;
  const grade = raw === "all" ? null : (parseGradeParam(raw) ?? student.gradeLevel);
  const shown = grade === null ? classes : classes.filter((item) => item.gradeLevel === grade);

  return (
    <div>
      <p className="eyebrow">{c.eyebrow}</p>
      <h1 className="text-title mt-2 font-extrabold">{c.title}</h1>
      <p className="text-muted-foreground mt-2">{c.lead}</p>

      <div className="mt-6">
        <GradeFilter
          basePath="/student/courses"
          active={grade}
          grades={GRADE_LEVELS}
          t={t}
          allHref="/student/courses?grade=all"
        />
      </div>

      {shown.length === 0 ? (
        <p className="text-muted-foreground mt-8 rounded-2xl border border-dashed px-4 py-12 text-center text-sm">
          {c.empty}
        </p>
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {shown.map((item) => {
            const status = statusByClass.get(item.id);
            return (
              <li key={item.id}>
                <Link
                  href={`/student/courses/${item.id}`}
                  className="group bg-card shadow-card hover:border-primary/40 flex h-full flex-col rounded-2xl border p-5 transition-colors"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-primary text-xs font-semibold">
                        {gradeLabel(item.gradeLevel, locale, t)}
                      </p>
                      <h2 className="mt-1 text-lg font-bold">{pick(locale, item.title)}</h2>
                    </div>
                    {status && <EnrollmentBadge status={status} t={t} />}
                  </div>
                  <ul className="text-muted-foreground mt-4 space-y-1.5 text-sm">
                    <li className="flex items-center gap-2">
                      {item.mode === "online" ? (
                        <Monitor className="size-4 shrink-0" aria-hidden />
                      ) : (
                        <MapPin className="size-4 shrink-0" aria-hidden />
                      )}
                      {t.common.mode[item.mode]}
                      {item.venue && ` · ${item.venue.name}, ${item.venue.town}`}
                    </li>
                    <li className="flex items-center gap-2">
                      <CalendarClock className="size-4 shrink-0" aria-hidden />
                      {item.schedules.length > 0
                        ? `${item.schedules.length} ${t.grades.scheduleCount}`
                        : c.noSchedule}
                    </li>
                    <li className="tabular">
                      {item.monthlyFeeLkr !== null
                        ? `${formatLkr(item.monthlyFeeLkr, locale)} ${t.common.perMonth}`
                        : c.noFee}
                    </li>
                  </ul>
                  <span className="text-primary mt-auto flex items-center gap-1.5 pt-4 text-sm font-semibold">
                    {c.details}
                    <ArrowRight
                      className="size-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
