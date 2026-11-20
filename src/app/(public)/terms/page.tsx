import type { Metadata } from "next";

import { LegalPage } from "@/components/site/legal-page";
import { getI18n } from "@/i18n/server";
import { pageMetadata } from "@/lib/public-seo";

export const metadata: Metadata = pageMetadata({
  title: "Terms and conditions",
  path: "/terms",
});

export default async function TermsPage() {
  const { locale, t } = await getI18n();
  return <LegalPage doc={t.legal.terms} locale={locale} t={t} />;
}
