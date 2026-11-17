import type { Metadata } from "next";

import { CtaBand, FaqList, resolveFaqs } from "@/components/site/content-blocks";
import { PageHero, Section } from "@/components/site/section";
import { getI18n } from "@/i18n/server";
import { getFaqs } from "@/lib/public-data";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about classes, registration, the student portal and payments.",
  alternates: { canonical: "/faq" },
};

export default async function FaqPage() {
  const [{ locale, t }, faqs] = await Promise.all([getI18n(), getFaqs()]);

  return (
    <>
      <PageHero eyebrow={t.faq.eyebrow} title={t.faq.title} lead={t.faq.lead} />
      <Section>
        <div className="mx-auto max-w-3xl">
          <FaqList faqs={resolveFaqs(faqs, locale, t)} />
        </div>
      </Section>
      <CtaBand t={t} />
    </>
  );
}
