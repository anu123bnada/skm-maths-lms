import type { Metadata } from "next";

import { LegalPage } from "@/components/site/legal-page";
import { getI18n } from "@/i18n/server";

export const metadata: Metadata = {
  title: "Terms and conditions",
  alternates: { canonical: "/terms" },
};

export default async function TermsPage() {
  const { locale, t } = await getI18n();
  return <LegalPage doc={t.legal.terms} locale={locale} t={t} />;
}
