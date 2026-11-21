import {
  ArrowDown,
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  ChartNoAxesColumn,
  Check,
  CirclePlay,
  ClipboardCheck,
  FileText,
  Lightbulb,
  LineChart,
  MessagesSquare,
  PencilRuler,
  ScrollText,
  Trophy,
} from "lucide-react";
import Link from "next/link";

import { GradeCard, ScheduleTable, toScheduleRows } from "@/components/site/class-blocks";
import {
  CtaBand,
  FaqList,
  HighlightGrid,
  TeacherPortrait,
  resolveFaqs,
  TestimonialCard,
} from "@/components/site/content-blocks";
import { LmsPreview } from "@/components/site/lms-preview";
import { MathBackdrop } from "@/components/site/math-backdrop";
import { EmptyState, Section, SectionHeading } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { getFaqs, getPublicClasses, getSiteInfo, getTestimonials } from "@/lib/public-data";
import { GRADE_LEVELS } from "@/lib/site";

const METHOD_ICONS = [Lightbulb, PencilRuler, BookOpenCheck, ClipboardCheck];
const LMS_ICONS = [CirclePlay, FileText, ScrollText, ClipboardCheck, LineChart, ChartNoAxesColumn];

export default async function HomePage() {
  const [{ locale, t }, classes, testimonials, faqs, info] = await Promise.all([
    getI18n(),
    getPublicClasses(),
    getTestimonials(),
    getFaqs(),
    getSiteInfo(),
  ]);

  const scheduleRows = toScheduleRows(classes);
  const sessionsByGrade = new Map<number, number>();
  for (const item of classes) {
    sessionsByGrade.set(
      item.gradeLevel,
      (sessionsByGrade.get(item.gradeLevel) ?? 0) + item.schedules.length,
    );
  }

  return (
    <>
      {/* ------------------------------------------------------------ Hero */}
      <section className="surface-midnight relative isolate overflow-hidden">
        <MathBackdrop />
        <div className="container-page relative grid items-center gap-14 pt-32 pb-20 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10 lg:pt-44 lg:pb-28">
          <div>
            <p className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-sm font-medium text-white/80">
              <span aria-hidden className="bg-sky size-1.5 rounded-full" />
              {t.hero.eyebrow}
            </p>
            <h1 className="text-display animate-fade-up mt-6 font-black text-balance delay-1">
              {t.hero.titleLead} <span className="text-gradient-sky">{t.hero.titleAccent}</span>
              <br />
              <span className="text-white/85">{t.hero.titleTail}</span>
            </h1>
            <p className="text-lead animate-fade-up mt-6 max-w-xl text-white/70 delay-2">
              {t.hero.lead}
            </p>
            <div className="animate-fade-up mt-9 flex flex-wrap gap-3 delay-3">
              <Button asChild size="lg" variant="sky">
                <Link href="#classes">
                  {t.hero.ctaPrimary}
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outlineLight">
                <Link href="/login">{t.hero.ctaSecondary}</Link>
              </Button>
            </div>
            <ul className="animate-fade-up mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm text-white/70 delay-4">
              {t.hero.points.map((point) => (
                <li key={point} className="flex items-center gap-2">
                  <span className="bg-sky/15 text-sky grid size-5 place-items-center rounded-full">
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          </div>

          <div className="animate-fade-up relative mx-auto w-full max-w-sm delay-2 lg:max-w-none">
            <TeacherPortrait
              src={info.teacherPhotoUrl}
              name={t.brand.name}
              label={t.hero.portraitLabel}
              note={t.hero.portraitNote}
              priority
            />
            {/* Floating formula chips: decoration only */}
            <span
              aria-hidden
              lang="en"
              className="glass font-math animate-float absolute top-10 -left-4 rounded-2xl px-4 py-2.5 text-lg text-white sm:-left-10"
            >
              a² + b² = c²
            </span>
            <span
              aria-hidden
              lang="en"
              className="glass font-math animate-float-slow absolute -right-3 bottom-28 rounded-2xl px-4 py-2.5 text-lg text-white sm:-right-8"
            >
              y = mx + c
            </span>
            <span
              aria-hidden
              className="from-royal to-sky font-math animate-float absolute -top-5 right-8 grid size-14 place-items-center rounded-2xl bg-gradient-to-br text-2xl font-bold text-white shadow-[0_16px_40px_-12px_rgb(37_99_235/0.9)]"
            >
              π
            </span>
          </div>
        </div>
        <div className="relative hidden justify-center pb-8 lg:flex">
          <Link
            href="#classes"
            className="flex items-center gap-2 text-xs font-medium text-white/50 transition-colors hover:text-white"
          >
            <ArrowDown className="size-3.5 animate-bounce" aria-hidden />
            {t.hero.scroll}
          </Link>
        </div>
      </section>

      {/* ---------------------------------------------------------- Grades */}
      <Section id="classes">
        <SectionHeading
          eyebrow={t.grades.eyebrow}
          title={t.grades.title}
          lead={t.grades.lead}
          action={
            <Button asChild variant="outline">
              <Link href="/classes">
                {t.common.viewAll}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          }
        />
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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

      {/* ---------------------------------------------------------- Method */}
      <Section id="method" tone="white">
        <SectionHeading eyebrow={t.method.eyebrow} title={t.method.title} lead={t.method.lead} />
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {t.method.features.map((feature, index) => {
            const Icon = METHOD_ICONS[index] ?? Lightbulb;
            return (
              <li
                key={feature.title}
                className="group bg-background hover:border-primary/40 reveal rounded-2xl border p-6 transition-colors"
              >
                <span className="from-royal to-sky grid size-12 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-[0_10px_24px_-10px_rgb(37_99_235/0.8)] transition-transform duration-300 group-hover:-translate-y-1">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-5 text-lg font-bold">{feature.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm">{feature.body}</p>
              </li>
            );
          })}
        </ul>

        <div className="surface-midnight reveal relative mt-8 overflow-hidden rounded-2xl p-6 sm:p-10">
          <div aria-hidden className="grid-paper absolute inset-0" />
          <h3 className="relative text-lg font-bold">{t.method.journeyTitle}</h3>
          <ol className="relative mt-8 grid gap-8 md:grid-cols-4 md:gap-4">
            {t.method.journey.map((step, index) => (
              <li key={step.title} className="relative flex gap-4 md:block">
                {/* connector: vertical on mobile, horizontal on desktop */}
                {index < t.method.journey.length - 1 && (
                  <span
                    aria-hidden
                    className="from-sky/60 absolute top-12 left-[1.35rem] h-[calc(100%-1rem)] w-px bg-gradient-to-b to-transparent md:top-[1.35rem] md:left-14 md:h-px md:w-[calc(100%-3.5rem)] md:bg-gradient-to-r"
                  />
                )}
                <span className="border-sky/50 text-sky tabular bg-midnight-deep relative grid size-11 shrink-0 place-items-center rounded-full border font-bold">
                  {index + 1}
                </span>
                <div className="md:mt-4">
                  <p className="font-bold">{step.title}</p>
                  <p className="text-sm text-white/65">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <p className="text-muted-foreground mt-4 text-xs">{t.method.draftNote}</p>
      </Section>

      {/* --------------------------------------------------------- Results */}
      <Section id="results" tone="midnight">
        <SectionHeading
          tone="midnight"
          eyebrow={t.results.eyebrow}
          title={t.results.title}
          lead={t.results.lead}
        />
        <div className="mt-12">
          {info.highlights.length > 0 ? (
            <HighlightGrid highlights={info.highlights} locale={locale} />
          ) : (
            <EmptyState
              tone="midnight"
              icon={Trophy}
              title={t.results.emptyTitle}
              body={t.results.emptyBody}
            />
          )}
        </div>
      </Section>

      {/* ------------------------------------------------------- Timetable */}
      <Section id="timetable">
        <SectionHeading
          eyebrow={t.timetable.eyebrow}
          title={t.timetable.title}
          lead={t.timetable.lead}
          action={
            <Button asChild variant="outline">
              <Link href="/timetable">
                {t.timetable.full}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          }
        />
        <div className="mt-12">
          {scheduleRows.length > 0 ? (
            <ScheduleTable rows={scheduleRows.slice(0, 6)} locale={locale} t={t} />
          ) : (
            <EmptyState
              icon={CalendarDays}
              title={t.timetable.emptyTitle}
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

      {/* ------------------------------------------------------------- LMS */}
      <Section id="portal" tone="midnight">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2 [&>*]:min-w-0">
          <div>
            <SectionHeading
              tone="midnight"
              eyebrow={t.lms.eyebrow}
              title={t.lms.title}
              lead={t.lms.features.some((f) => f.available) ? t.lms.leadOpen : t.lms.lead}
            />
            <ul className="mt-8 space-y-3">
              {t.lms.features.map((feature, index) => {
                const Icon = LMS_ICONS[index] ?? CirclePlay;
                return (
                  <li
                    key={feature.title}
                    className="glass reveal flex items-start gap-4 rounded-2xl p-4"
                  >
                    <span className="text-sky grid size-10 shrink-0 place-items-center rounded-xl bg-white/10">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <p className="font-semibold">{feature.title}</p>
                        {!feature.available && (
                          <span className="border-sky/40 text-sky rounded-full border px-2 py-0.5 text-[0.6875rem] font-semibold whitespace-nowrap">
                            {t.common.inDevelopment}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm text-white/65">{feature.body}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Button asChild size="lg" variant="sky" className="mt-8">
              <Link href="/login">
                {t.lms.cta}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
          <LmsPreview t={t} />
        </div>
      </Section>

      {/* ---------------------------------------------------- Testimonials */}
      {/* Hidden entirely until real, consented testimonials are published. */}
      {testimonials.length > 0 && (
        <Section id="testimonials" tone="white">
          <SectionHeading eyebrow={t.testimonials.eyebrow} title={t.testimonials.title} />
          <ul className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {testimonials.slice(0, 6).map((item) => (
              <li key={item.id}>
                <TestimonialCard item={item} locale={locale} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* ------------------------------------------------------------- FAQ */}
      <Section id="faq">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <SectionHeading eyebrow={t.faq.eyebrow} title={t.faq.title} lead={t.faq.lead} />
            <div className="bg-card shadow-card reveal mt-8 flex items-center gap-4 rounded-2xl border p-5">
              <span className="bg-secondary text-primary grid size-12 shrink-0 place-items-center rounded-2xl">
                <MessagesSquare className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-semibold">{t.faq.more}</p>
                <Link
                  href="/contact"
                  className="text-primary text-sm font-semibold underline-offset-4 hover:underline"
                >
                  {t.faq.contact}
                </Link>
              </div>
            </div>
          </div>
          <FaqList faqs={resolveFaqs(faqs, locale, t)} />
        </div>
      </Section>

      <CtaBand t={t} />
    </>
  );
}
