import { MessageSquareQuote, Trophy } from "lucide-react";
import type { Metadata } from "next";

import { CtaBand, HighlightGrid, TestimonialCard } from "@/components/site/content-blocks";
import { EmptyState, PageHero, Section, SectionHeading } from "@/components/site/section";
import { getI18n } from "@/i18n/server";
import { pageMetadata } from "@/lib/public-seo";
import { getSiteInfo, getTestimonials } from "@/lib/public-data";

export const metadata: Metadata = pageMetadata({
  title: "Results",
  description: "Verified examination results and student testimonials.",
  path: "/results",
});

export default async function ResultsPage() {
  const [{ locale, t }, info, testimonials] = await Promise.all([
    getI18n(),
    getSiteInfo(),
    getTestimonials(),
  ]);

  return (
    <>
      <PageHero eyebrow={t.results.eyebrow} title={t.results.title} lead={t.results.pageLead} />

      <Section tone="midnight">
        <SectionHeading tone="midnight" title={t.results.title} lead={t.results.lead} />
        <div className="mt-10">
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

      <Section>
        <SectionHeading eyebrow={t.testimonials.eyebrow} title={t.results.testimonialsTitle} />
        <div className="mt-10">
          {testimonials.length > 0 ? (
            <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {testimonials.map((item) => (
                <li key={item.id}>
                  <TestimonialCard item={item} locale={locale} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={MessageSquareQuote}
              title={t.testimonials.emptyTitle}
              body={t.testimonials.emptyBody}
            />
          )}
        </div>
      </Section>

      <CtaBand t={t} />
    </>
  );
}
