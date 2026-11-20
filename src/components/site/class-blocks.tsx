import { ArrowUpRight, CalendarClock, MapPin, Monitor } from "lucide-react";
import Link from "next/link";

import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { DAY_NAMES, formatLkr, formatTime, pick } from "@/lib/public-content";
import type { PublicClass } from "@/lib/public-data";
import { GRADE_TRACKS, type GradeLevel } from "@/lib/site";
import { cn } from "@/lib/utils";

/** One of the six grade cards. `sessions` is the number of published weekly sessions. */
export function GradeCard({
  grade,
  sessions,
  locale,
  t,
}: {
  grade: GradeLevel;
  sessions: number;
  locale: Locale;
  t: Dictionary;
}) {
  const isOl = grade >= 10;

  return (
    <Link
      href={`/classes/${grade}`}
      className="group bg-card shadow-card hover:shadow-lift hover:border-primary/40 reveal relative flex h-full flex-col overflow-hidden rounded-2xl border p-6 transition-[box-shadow,border-color,transform] duration-300 hover:-translate-y-1"
    >
      {/* Oversized numeral as a quiet background figure */}
      <span
        aria-hidden
        className="tabular text-secondary group-hover:text-primary/15 absolute -top-6 -right-2 text-[7.5rem] leading-none font-black transition-colors duration-300 select-none"
      >
        {grade}
      </span>

      <p className="text-primary relative text-xs font-semibold tracking-widest uppercase">
        {isOl ? t.grades.stage.ol : t.grades.stage.junior}
      </p>
      <h3 className="relative mt-2 text-2xl font-extrabold">
        {locale === "si" ? (
          <>
            <span className="tabular" lang="en">
              {grade}
            </span>{" "}
            {t.common.grade}
          </>
        ) : (
          <>
            {t.common.grade} <span className="tabular">{grade}</span>
          </>
        )}
      </h3>

      <ul className="relative mt-5 flex flex-wrap gap-2">
        {GRADE_TRACKS[grade].map((track) => (
          <li
            key={track}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-semibold",
              track === "paper"
                ? "bg-sky/20 text-midnight"
                : "bg-secondary text-secondary-foreground",
            )}
          >
            {t.grades.tracks[track]}
          </li>
        ))}
      </ul>

      <p className="text-muted-foreground relative mt-6 flex items-center gap-2 text-sm">
        <CalendarClock className="size-4 shrink-0" aria-hidden />
        {sessions > 0 ? (
          <span>
            <span className="tabular text-foreground font-semibold">{sessions}</span>{" "}
            {t.grades.scheduleCount}
          </span>
        ) : (
          t.grades.scheduleEmpty
        )}
      </p>

      <span className="text-primary relative mt-auto flex items-center gap-1.5 pt-6 text-sm font-semibold">
        {t.grades.view}
        <ArrowUpRight
          className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          aria-hidden
        />
      </span>
    </Link>
  );
}

export function ModeBadge({ mode, t }: { mode: PublicClass["mode"]; t: Dictionary }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        mode === "physical" ? "bg-secondary text-secondary-foreground" : "bg-sky/20 text-midnight",
      )}
    >
      {mode === "physical" ? (
        <MapPin className="size-3" aria-hidden />
      ) : (
        <Monitor className="size-3" aria-hidden />
      )}
      {t.common.mode[mode]}
    </span>
  );
}

function venueLabel(item: PublicClass, t: Dictionary): string {
  if (item.venue) return [item.venue.name, item.venue.town].filter(Boolean).join(", ");
  return item.mode === "online" ? t.timetable.online : "—";
}

/** A published class with its weekly sessions, venue and fee. */
export function ClassCard({
  item,
  locale,
  t,
}: {
  item: PublicClass;
  locale: Locale;
  t: Dictionary;
}) {
  const description = pick(locale, item.description);

  return (
    <article className="bg-card shadow-card reveal rounded-2xl border p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="text-lg font-bold">{pick(locale, item.title)}</h3>
        <ModeBadge mode={item.mode} t={t} />
      </div>
      {description && <p className="text-muted-foreground mt-2 text-sm">{description}</p>}

      <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
        {/* Each group div holds only its dt/dd (valid <dl> markup); the icon sits inside the dt. */}
        <div className="relative pl-[1.625rem]">
          <dt className="text-muted-foreground text-xs">
            <MapPin className="text-primary absolute top-0.5 left-0 size-4" aria-hidden />
            {t.timetable.columns.venue}
          </dt>
          <dd className="font-medium">{venueLabel(item, t)}</dd>
        </div>
        {item.monthlyFeeLkr !== null && (
          <div className="relative pl-[1.625rem]">
            <dt className="text-muted-foreground text-xs">
              <span
                aria-hidden
                className="text-primary absolute top-0.5 left-0 w-4 text-center font-bold"
              >
                ₨
              </span>
              {t.gradePage.fee}
            </dt>
            <dd className="tabular font-medium">
              {formatLkr(item.monthlyFeeLkr, locale)}{" "}
              <span className="text-muted-foreground font-normal">{t.common.perMonth}</span>
            </dd>
          </div>
        )}
      </dl>

      {item.schedules.length > 0 ? (
        <ul className="mt-5 divide-y border-t">
          {item.schedules.map((schedule, index) => (
            <li
              key={index}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <span className="font-semibold">{DAY_NAMES[locale][schedule.day]}</span>
              <span className="tabular text-muted-foreground">
                {formatTime(schedule.startsAt, locale)} – {formatTime(schedule.endsAt, locale)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground mt-5 border-t pt-4 text-sm">{t.grades.scheduleEmpty}</p>
      )}
    </article>
  );
}

export type ScheduleRow = {
  key: string;
  day: number;
  startsAt: string;
  endsAt: string;
  item: PublicClass;
};

/** Flattens classes into one row per weekly session, ordered Monday-first by time. */
export function toScheduleRows(classes: PublicClass[]): ScheduleRow[] {
  const mondayFirst = (day: number) => (day + 6) % 7;
  return classes
    .flatMap((item) =>
      item.schedules.map((schedule, index) => ({
        key: `${item.id}-${index}`,
        day: schedule.day,
        startsAt: schedule.startsAt,
        endsAt: schedule.endsAt,
        item,
      })),
    )
    .sort(
      (a, b) =>
        mondayFirst(a.day) - mondayFirst(b.day) ||
        a.startsAt.localeCompare(b.startsAt) ||
        a.item.gradeLevel - b.item.gradeLevel,
    );
}

/** Timetable: a real table from `md` up, stacked cards below it. */
export function ScheduleTable({
  rows,
  locale,
  t,
}: {
  rows: ScheduleRow[];
  locale: Locale;
  t: Dictionary;
}) {
  const time = (row: ScheduleRow) =>
    `${formatTime(row.startsAt, locale)} – ${formatTime(row.endsAt, locale)}`;

  return (
    <div className="reveal">
      <div className="bg-card shadow-card hidden overflow-hidden rounded-2xl border md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-midnight text-white">
            <tr>
              {(["day", "time", "grade", "class", "type", "venue"] as const).map((column) => (
                <th
                  key={column}
                  scope="col"
                  className="px-5 py-3.5 font-semibold whitespace-nowrap"
                >
                  {t.timetable.columns[column]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={row.key} className="hover:bg-secondary/40 transition-colors">
                <th scope="row" className="px-5 py-4 font-semibold whitespace-nowrap">
                  {DAY_NAMES[locale][row.day]}
                </th>
                <td className="tabular px-5 py-4 whitespace-nowrap">{time(row)}</td>
                <td className="tabular px-5 py-4">{row.item.gradeLevel}</td>
                <td className="px-5 py-4">{pick(locale, row.item.title)}</td>
                <td className="px-5 py-4">
                  <ModeBadge mode={row.item.mode} t={t} />
                </td>
                <td className="text-muted-foreground px-5 py-4">{venueLabel(row.item, t)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="grid gap-3 md:hidden">
        {rows.map((row) => (
          <li key={row.key} className="bg-card shadow-card rounded-2xl border p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-bold">{DAY_NAMES[locale][row.day]}</p>
                <p className="tabular text-primary text-sm font-semibold">{time(row)}</p>
              </div>
              <span className="bg-midnight tabular grid size-11 shrink-0 place-items-center rounded-xl text-lg font-extrabold text-white">
                {row.item.gradeLevel}
              </span>
            </div>
            <p className="mt-3 text-sm font-medium">{pick(locale, row.item.title)}</p>
            <div className="text-muted-foreground mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
              <ModeBadge mode={row.item.mode} t={t} />
              <span>{venueLabel(row.item, t)}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Grade filter rendered as links, so it works without JavaScript and is shareable. */
export function GradeFilter({
  basePath,
  active,
  grades,
  t,
  allHref,
}: {
  basePath: string;
  /** Where "All grades" links to, when that is not the unfiltered default. */
  allHref?: string;
  active: number | null;
  grades: readonly number[];
  t: Dictionary;
}) {
  const chip = (selected: boolean) =>
    cn(
      "rounded-full border px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
      selected
        ? "bg-primary text-primary-foreground border-primary"
        : "bg-card hover:border-primary/40 text-muted-foreground hover:text-foreground",
    );

  return (
    <nav
      aria-label={t.timetable.filter}
      className="relative -mx-1 flex gap-2 overflow-x-auto px-1 py-1"
    >
      <Link
        href={allHref ?? basePath}
        scroll={false}
        aria-current={active === null ? "true" : undefined}
        className={chip(active === null)}
      >
        {t.common.allGrades}
      </Link>
      {grades.map((grade) => (
        <Link
          key={grade}
          href={`${basePath}?grade=${grade}`}
          scroll={false}
          aria-current={active === grade ? "true" : undefined}
          className={chip(active === grade)}
        >
          <span className="sr-only">{t.common.grade} </span>
          <span className="tabular">{grade}</span>
        </Link>
      ))}
    </nav>
  );
}
