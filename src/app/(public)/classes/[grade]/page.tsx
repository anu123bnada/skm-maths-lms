import { ArrowLeft, ArrowRight, BookOpen, RotateCcw, School, Timer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ClassCard } from "@/components/site/class-blocks";
import { CtaBand } from "@/components/site/content-blocks";
import { EmptyState, PageHero, Section, SectionHeading } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { getPublicClasses } from "@/lib/public-data";
import { pageMetadata } from "@/lib/public-seo";
import { GRADE_LEVELS, GRADE_TRACKS, isGradeLevel, type GradeLevel } from "@/lib/site";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ grade: string }> };

const TRACK_ICONS = { theory: BookOpen, revision: RotateCcw, paper: Timer } as const;

function parseGrade(value: string): GradeLevel | null {
  if (!/^\d{1,2}$/.test(value)) return null;
  const grade = Number(value);
  return isGradeLevel(grade) ? grade : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const grade = parseGrade((await params).grade);
  if (!grade) return { title: "Classes" };
  return pageMetadata({
    title: `Grade ${grade} Mathematics`,
    description: `Grade ${grade} mathematics class: class types, schedule and venue.`,
    path: `/classes/${grade}`,
  });
}

export default async function GradePage({ params }: Props) {
  const grade = parseGrade((await params).grade);
  if (!grade) notFound();

  const [{ locale, t }, allClasses] = await Promise.all([getI18n(), getPublicClasses()]);
  const classes = allClasses.filter((item) => item.gradeLevel === grade);
  const title = locale === "si" ? `${grade} ${t.common.grade}` : `${t.common.grade} ${grade}`;

  return (
    <>
      <PageHero
        eyebrow={grade >= 10 ? t.grades.stage.ol : t.grades.stage.junior}
        title={`${title} · ${t.brand.subject}`}
        lead={t.gradePage.lead.replace("{grade}", String(grade))}
      >
        <Button asChild variant="outlineLight" size="sm">
          <Link href="/classes">
            <ArrowLeft aria-hidden />
            {t.gradePage.back}
          </Link>
        </Button>
      </PageHero>

      <Section>
        <SectionHeading title={t.gradePage.tracksTitle} />
        <ul className="mt-10 grid gap-5 md:grid-cols-3">
          {GRADE_TRACKS[grade].map((track) => {
            const Icon = TRACK_ICONS[track];
            return (
              <li key={track} className="bg-card shadow-card reveal rounded-2xl border p-6">
                <span className="from-royal to-sky grid size-12 place-items-center rounded-2xl bg-gradient-to-br text-white">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-5 text-lg font-bold">{t.grades.tracks[track]}</h3>
                <p className="text-muted-foreground mt-2 text-sm">
                  {t.gradePage.trackBodies[track]}
                </p>
              </li>
            );
          })}
        </ul>
        <p className="text-muted-foreground mt-4 text-xs">{t.method.draftNote}</p>
      </Section>

      <Section tone="white">
        <SectionHeading
          title={t.gradePage.classesTitle}
          action={
            <Button asChild variant="outline">
              <Link href={`/timetable?grade=${grade}`}>
                {t.timetable.full}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          }
        />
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
              title={t.gradePage.emptyTitle}
              body={t.gradePage.emptyBody}
              action={
                <Button asChild variant="outline">
                  <Link href="/contact">{t.timetable.ask}</Link>
                </Button>
              }
            />
          )}
        </div>
      </Section>

      <Section>
        <h2 className="text-xl font-bold">{t.gradePage.otherGrades}</h2>
        <nav aria-label={t.gradePage.otherGrades} className="mt-5 flex flex-wrap gap-3">
          {GRADE_LEVELS.map((level) => (
            <Link
              key={level}
              href={`/classes/${level}`}
              aria-current={level === grade ? "page" : undefined}
              className={cn(
                "tabular grid size-14 place-items-center rounded-2xl border text-xl font-extrabold transition-colors",
                level === grade
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card hover:border-primary/40 hover:text-primary",
              )}
            >
              <span className="sr-only">{t.common.grade} </span>
              {level}
            </Link>
          ))}
        </nav>
      </Section>

      <CtaBand t={t} />
    </>
  );
}
