import { ArrowLeft, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionForm, SubmitButton, TextArea } from "@/components/admin/form";
import { Panel } from "@/components/admin/ui";
import { EmptyState, LessonList, ProgressBar } from "@/components/student/parts";
import { EnrollmentBadge, formatDate, gradeLabel } from "@/components/student/ui";
import { getI18n } from "@/i18n/server";
import { isUuid } from "@/lib/admin/form";
import { DAY_NAMES, formatLkr, formatTime, pick } from "@/lib/public-content";
import { getPublicClasses } from "@/lib/public-data";
import { colomboToday, isAccessCurrent, listMyEnrollments } from "@/lib/student/data";
import { listLessons, listMyInvoices } from "@/lib/student/lessons";
import { requireStudent } from "@/lib/student/session";
import { classProgress, paidMonthKeys } from "@/lib/student/summary";

import { cancelEnrollmentRequest, requestEnrollment } from "../actions";

export const metadata: Metadata = { title: "Class" };

export default async function CoursePage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  if (!isUuid(classId)) notFound();

  const [{ student }, { locale, t }] = await Promise.all([requireStudent(), getI18n()]);
  const c = t.student.courses;
  const [classes, enrollments] = await Promise.all([
    getPublicClasses(),
    listMyEnrollments(student.id),
  ]);
  // Only published classes are returned by RLS, so drafts 404 here.
  const item = classes.find((x) => x.id === classId);
  if (!item) notFound();

  const enrollment = enrollments.find((e) => e.classId === classId);
  const canRequest =
    (student.status === "pending" || student.status === "active") &&
    (!enrollment || enrollment.status === "cancelled" || enrollment.status === "completed");
  const description = pick(locale, item.description);

  // Lessons: RLS returns only what this student may list (enrolled classes and free previews).
  const accessCurrent = enrollment ? isAccessCurrent(enrollment, colomboToday()) : false;
  const [lessons, invoices] = await Promise.all([
    listLessons([classId]),
    accessCurrent ? listMyInvoices(student.id) : Promise.resolve([]),
  ]);
  const progress = classProgress(lessons);
  const paidMonths = paidMonthKeys(invoices);
  const lx = t.studentLms.lessons;

  return (
    <div>
      <Link
        href="/student/courses"
        className="text-muted-foreground hover:text-foreground mb-4 inline-flex items-center gap-1.5 text-sm font-medium"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {c.back}
      </Link>
      <p className="text-primary text-sm font-semibold">{gradeLabel(item.gradeLevel, locale, t)}</p>
      <h1 className="text-title mt-1 font-extrabold">{pick(locale, item.title)}</h1>
      {description && <p className="text-muted-foreground mt-3 max-w-2xl">{description}</p>}

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Panel title={c.schedule}>
          {item.schedules.length === 0 ? (
            <p className="text-muted-foreground text-sm">{c.noSchedule}</p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {item.schedules.map((sch, index) => (
                <li
                  key={index}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <span className="font-semibold">{DAY_NAMES[locale][sch.day]}</span>
                  <span className="tabular text-muted-foreground">
                    {formatTime(sch.startsAt, locale)} – {formatTime(sch.endsAt, locale)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground text-xs">{c.venue}</dt>
              <dd className="font-semibold">
                {item.venue ? `${item.venue.name}, ${item.venue.town}` : c.online}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">{c.fee}</dt>
              <dd className="tabular font-semibold">
                {item.monthlyFeeLkr !== null
                  ? `${formatLkr(item.monthlyFeeLkr, locale)} ${t.common.perMonth}`
                  : c.noFee}
              </dd>
            </div>
          </dl>
        </Panel>

        <Panel title={c.requestTitle}>
          {enrollment && (
            <div className="mb-5 flex flex-wrap items-center gap-2 text-sm">
              <EnrollmentBadge status={enrollment.status} t={t} />
              <span className="text-muted-foreground">
                {t.student.myClasses.requestedOn} {formatDate(enrollment.enrolledOn, locale)}
              </span>
            </div>
          )}

          {enrollment?.status === "pending" ? (
            <ActionForm action={cancelEnrollmentRequest} compact>
              <input type="hidden" name="id" value={enrollment.id} />
              <SubmitButton variant="outline" confirm={c.cancelConfirm}>
                {c.cancel}
              </SubmitButton>
            </ActionForm>
          ) : canRequest ? (
            <ActionForm action={requestEnrollment}>
              <input type="hidden" name="class_id" value={item.id} />
              <TextArea
                name="note"
                label={c.noteLabel}
                hint={c.noteHint}
                rows={3}
                maxLength={500}
              />
              <SubmitButton>{c.request}</SubmitButton>
            </ActionForm>
          ) : !enrollment ? (
            <p className="text-muted-foreground text-sm">{c.notEligible}</p>
          ) : null}

          <p className="bg-secondary mt-5 flex gap-3 rounded-xl p-4 text-xs">
            <Info className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
            {c.paymentNote}
          </p>
        </Panel>
      </div>

      {(accessCurrent || lessons.length > 0) && (
        <section id="lessons" className="mt-6 scroll-mt-24">
          <Panel title={lx.title}>
            {lessons.length === 0 ? (
              <EmptyState>{lx.empty}</EmptyState>
            ) : (
              <>
                <div className="mb-5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">{lx.progress}</span>
                    <span className="tabular font-semibold">
                      {progress.completed} / {progress.total}
                    </span>
                  </div>
                  <ProgressBar percent={progress.percent} label={lx.progress} className="mt-2" />
                </div>
                <LessonList
                  lessons={lessons}
                  accessCurrent={accessCurrent}
                  paidMonths={paidMonths}
                  locale={locale}
                  t={t}
                />
              </>
            )}
          </Panel>
        </section>
      )}
    </div>
  );
}
