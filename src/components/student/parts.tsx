import { Lock, PlayCircle } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { pick } from "@/lib/public-content";
import type { StudentLesson } from "@/lib/student/lessons";
import {
  lessonAccess,
  lessonState,
  type InvoiceStatus,
  type LessonAccess,
} from "@/lib/student/summary";
import { cn } from "@/lib/utils";

import { formatDate } from "./ui";

const chip = "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";

const INVOICE_STYLE: Record<InvoiceStatus, string> = {
  unpaid: "bg-destructive/10 text-destructive",
  pending_review: "bg-warning/15 text-warning",
  paid: "bg-success/12 text-success",
  waived: "bg-success/12 text-success",
  void: "bg-muted text-muted-foreground",
};

export function InvoiceBadge({ status, t }: { status: InvoiceStatus; t: Dictionary }) {
  return (
    <span className={cn(chip, INVOICE_STYLE[status])}>
      {t.studentLms.dashboard.invoiceStatus[status]}
    </span>
  );
}

/** A dashed box with an icon-free message and an optional action. */
export function EmptyState({
  children,
  action,
  className,
}: {
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "text-muted-foreground rounded-2xl border border-dashed px-4 py-8 text-center text-sm",
        className,
      )}
    >
      <p>{children}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ProgressBar({
  percent,
  label,
  className,
}: {
  percent: number;
  label: string;
  className?: string;
}) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className={cn("bg-secondary h-2 overflow-hidden rounded-full", className)}
    >
      <div className="bg-primary h-full rounded-full" style={{ width: `${value}%` }} />
    </div>
  );
}

/** "2026-11-01" -> "November 2026". */
export function formatMonth(value: string, locale: Locale): string {
  const date = new Date(`${value.slice(0, 7)}-01T00:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "si" ? "si-LK" : "en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Colombo",
  }).format(date);
}

/**
 * Lessons of one class, newest month first, with progress and a lock label
 * where this month's fee has not been confirmed. Locking here is only a
 * label: the database refuses the resources either way.
 */
export function LessonList({
  lessons,
  accessCurrent,
  paidMonths,
  locale,
  t,
}: {
  lessons: StudentLesson[];
  accessCurrent: boolean;
  paidMonths: Set<string>;
  locale: Locale;
  t: Dictionary;
}) {
  const l = t.studentLms.lessons;
  return (
    <ul className="divide-y rounded-xl border">
      {lessons.map((lesson) => {
        const access: LessonAccess = lessonAccess({
          isFreePreview: lesson.isFreePreview,
          accessCurrent,
          classId: lesson.classId,
          billingMonth: lesson.billingMonth,
          paidMonths,
        });
        const state = lessonState(lesson.progress);
        const title = pick(locale, lesson.title) || "—";
        const summary = pick(locale, lesson.summary);
        return (
          <li
            key={lesson.id}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div className="min-w-0 flex-1 basis-56">
              {access === "open" ? (
                <Link
                  href={`/student/lessons/${lesson.id}`}
                  className="inline-flex items-center gap-2 font-semibold hover:underline"
                >
                  <PlayCircle className="text-primary size-4 shrink-0" aria-hidden />
                  <span className="break-words">{title}</span>
                </Link>
              ) : (
                <span className="text-muted-foreground inline-flex items-center gap-2 font-semibold">
                  <Lock className="size-4 shrink-0" aria-hidden />
                  <span className="break-words">{title}</span>
                </span>
              )}
              {summary && <p className="text-muted-foreground mt-1 text-sm">{summary}</p>}
              <p className="text-muted-foreground mt-1 text-xs">
                {l.month}: {formatMonth(lesson.billingMonth, locale)}
                {access === "locked" && ` · ${l.locked}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {lesson.isFreePreview && (
                <span className={cn(chip, "bg-secondary text-secondary-foreground")}>{l.free}</span>
              )}
              {access === "open" && (
                <span
                  className={cn(
                    chip,
                    state === "completed"
                      ? "bg-success/12 text-success"
                      : state === "inProgress"
                        ? "bg-warning/15 text-warning"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {l.state[state]}
                  {state === "inProgress" && lesson.progress
                    ? ` ${lesson.progress.progressPercent}%`
                    : ""}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export { formatDate };

/** An ISO timestamp -> "5 January 2027, 4:30 pm" in Sri Lanka time and the page language. */
export function formatDateTime(value: string, locale: Locale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "si" ? "si-LK" : "en-GB", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Colombo",
  }).format(date);
}
