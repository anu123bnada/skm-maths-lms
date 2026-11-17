import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { EnrollmentStatus } from "@/lib/student/data";
import type { StudentStatus } from "@/lib/student/session";
import { cn } from "@/lib/utils";

const ENROLLMENT_STYLE: Record<EnrollmentStatus, string> = {
  pending: "bg-warning/15 text-warning",
  active: "bg-success/12 text-success",
  paused: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
  completed: "bg-secondary text-secondary-foreground",
};

const STUDENT_STYLE: Record<StudentStatus, string> = {
  pending: "bg-warning/15 text-warning",
  active: "bg-success/12 text-success",
  suspended: "bg-destructive/10 text-destructive",
  archived: "bg-muted text-muted-foreground",
};

const chip = "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";

export function EnrollmentBadge({ status, t }: { status: EnrollmentStatus; t: Dictionary }) {
  return (
    <span className={cn(chip, ENROLLMENT_STYLE[status])}>{t.student.enrollmentStatus[status]}</span>
  );
}

export function StudentStatusBadge({ status, t }: { status: StudentStatus; t: Dictionary }) {
  return <span className={cn(chip, STUDENT_STYLE[status])}>{t.student.status[status]}</span>;
}

/** "2027-01-05" or an ISO timestamp -> "5 January 2027" in the page language (Sri Lanka time). */
export function formatDate(value: string, locale: Locale): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00+05:30`)
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "si" ? "si-LK" : "en-GB", {
    dateStyle: "long",
    timeZone: "Asia/Colombo",
  }).format(date);
}

export function gradeLabel(level: number, locale: Locale, t: Dictionary): string {
  return locale === "si" ? `${level} ${t.common.grade}` : `${t.common.grade} ${level}`;
}
