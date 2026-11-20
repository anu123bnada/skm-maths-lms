import { Award, Eye, HeartHandshake, Repeat } from "lucide-react";
import type { Metadata } from "next";

import { CtaBand, TeacherPortrait } from "@/components/site/content-blocks";
import { EmptyState, PageHero, Section, SectionHeading } from "@/components/site/section";
import { getI18n } from "@/i18n/server";
import { pageMetadata } from "@/lib/public-seo";
import { pick } from "@/lib/public-content";
import { getSiteInfo } from "@/lib/public-data";

export const metadata: Metadata = pageMetadata({
  title: "About",
  description: "About Supun Karunarathne and the approach behind the Grade 6–11 mathematics class.",
  path: "/about",
});

const VALUE_ICONS = [Eye, Repeat, HeartHandshake];

export default async function AboutPage() {
  const [{ locale, t }, info] = await Promise.all([getI18n(), getSiteInfo()]);
  const bio = pick(locale, info.teacherBio);
  const qualifications = info.teacherQualifications
    .map((item) => pick(locale, item))
    .filter(Boolean);

  return (
    <>
      <PageHero eyebrow={t.about.eyebrow} title={t.about.title} lead={t.about.lead} />

      <Section>
        <div className="grid items-start gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="surface-midnight reveal mx-auto w-full max-w-sm rounded-[2.25rem] p-4 lg:max-w-none">
            <TeacherPortrait
              src={info.teacherPhotoUrl}
              name={t.brand.name}
              label={t.hero.portraitLabel}
              note={t.hero.portraitNote}
            />
          </div>
          <div>
            <h2 className="text-title font-extrabold">{t.about.bioTitle}</h2>
            {bio ? (
              <p className="text-lead text-muted-foreground mt-4 whitespace-pre-line">{bio}</p>
            ) : (
              <p className="bg-card text-muted-foreground mt-4 rounded-2xl border border-dashed p-5">
                {t.about.bioPlaceholder}
              </p>
            )}

            <h2 className="mt-12 text-xl font-bold">{t.about.qualificationsTitle}</h2>
            {qualifications.length > 0 ? (
              <ul className="mt-4 space-y-3">
                {qualifications.map((item) => (
                  <li key={item} className="flex gap-3">
                    <Award className="text-primary mt-0.5 size-5 shrink-0" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                className="mt-4"
                icon={Award}
                title={t.about.qualificationsTitle}
                body={t.about.qualificationsPlaceholder}
              />
            )}
          </div>
        </div>
      </Section>

      <Section tone="white">
        <SectionHeading title={t.about.valuesTitle} />
        <ul className="mt-10 grid gap-5 md:grid-cols-3">
          {t.about.values.map((value, index) => {
            const Icon = VALUE_ICONS[index] ?? Eye;
            return (
              <li key={value.title} className="bg-background reveal rounded-2xl border p-6">
                <span className="from-royal to-sky grid size-12 place-items-center rounded-2xl bg-gradient-to-br text-white">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-5 text-lg font-bold">{value.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm">{value.body}</p>
              </li>
            );
          })}
        </ul>
        <p className="text-muted-foreground mt-4 text-xs">{t.method.draftNote}</p>
      </Section>

      <div className="pt-20 sm:pt-24">
        <CtaBand t={t} />
      </div>
    </>
  );
}
