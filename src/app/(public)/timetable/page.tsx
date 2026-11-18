import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { GradeFilter, ScheduleTable, toScheduleRows } from "@/components/site/class-blocks";
import { CtaBand } from "@/components/site/content-blocks";
import { EmptyState, PageHero, Section } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { pageMetadata } from "@/lib/public-seo";
import { parseGradeParam } from "@/lib/public-content";
import { getPublicClasses } from "@/lib/public-data";
import { GRADE_LEVELS } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: "Timetable",
  description: "Class days, times and venues for Grade 6–11 mathematics.",
  path: "/timetable",
});

export default async function TimetablePage({
  searchParams,
}: {
  searchParams: Promise<{ grade?: string | string[] }>;
}) {
  const [{ locale, t }, classes, params] = await Promise.all([
    getI18n(),
    getPublicClasses(),
    searchParams,
  ]);
  const grade = parseGradeParam(params.grade);
  const allRows = toScheduleRows(classes);
  const rows = grade === null ? allRows : allRows.filter((row) => row.item.gradeLevel === grade);

  return (
    <>
      <PageHero eyebrow={t.timetable.eyebrow} title={t.timetable.title} lead={t.timetable.lead} />

      <Section>
        <GradeFilter basePath="/timetable" active={grade} grades={GRADE_LEVELS} t={t} />
        <div className="mt-8" aria-live="polite">
          {rows.length > 0 ? (
            <ScheduleTable rows={rows} locale={locale} t={t} />
          ) : (
            <EmptyState
              icon={CalendarDays}
              headingLevel={2}
              title={allRows.length === 0 ? t.timetable.emptyTitle : t.timetable.emptyFiltered}
              body={t.timetable.emptyBody}
              action={
                <Button asChild variant="outline">
                  <Link href="/contact">{t.timetable.ask}</Link>
                </Button>
              }
            />
          )}
        </div>
      </Section>

      <CtaBand t={t} />
    </>
  );
}
