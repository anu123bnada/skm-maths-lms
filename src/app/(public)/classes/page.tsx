import { School } from "lucide-react";
import type { Metadata } from "next";

import { ClassCard, GradeCard } from "@/components/site/class-blocks";
import { CtaBand } from "@/components/site/content-blocks";
import { EmptyState, PageHero, Section, SectionHeading } from "@/components/site/section";
import { getI18n } from "@/i18n/server";
import { pageMetadata } from "@/lib/public-seo";
import { getPublicClasses } from "@/lib/public-data";
import { GRADE_LEVELS } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: "Classes",
  description: "Mathematics classes for Grades 6 to 11: class types, schedules and venues.",
  path: "/classes",
});

export default async function ClassesPage() {
  const [{ locale, t }, classes] = await Promise.all([getI18n(), getPublicClasses()]);

  const sessionsByGrade = new Map<number, number>();
  for (const item of classes) {
    sessionsByGrade.set(
      item.gradeLevel,
      (sessionsByGrade.get(item.gradeLevel) ?? 0) + item.schedules.length,
    );
  }

  return (
    <>
      <PageHero
        eyebrow={t.classesPage.eyebrow}
        title={t.classesPage.title}
        lead={t.classesPage.lead}
      />

      <Section>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {GRADE_LEVELS.map((grade) => (
            <li key={grade}>
              <GradeCard
                grade={grade}
                sessions={sessionsByGrade.get(grade) ?? 0}
                locale={locale}
                t={t}
              />
            </li>
          ))}
        </ul>
      </Section>

      <Section tone="white">
        <SectionHeading title={t.classesPage.listTitle} />
        <div className="mt-10">
          {classes.length > 0 ? (
            <ul className="grid gap-5 lg:grid-cols-2">
              {classes.map((item) => (
                <li key={item.id}>
                  <ClassCard item={item} locale={locale} t={t} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={School}
              title={t.classesPage.emptyTitle}
              body={t.classesPage.emptyBody}
            />
          )}
        </div>
      </Section>

      <div className="pt-20 sm:pt-24">
        <CtaBand t={t} />
      </div>
    </>
  );
}
