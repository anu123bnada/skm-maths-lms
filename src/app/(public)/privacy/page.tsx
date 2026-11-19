import type { Metadata } from "next";

import { LegalPage } from "@/components/site/legal-page";
import { getI18n } from "@/i18n/server";
import { pageMetadata } from "@/lib/public-seo";

export const metadata: Metadata = pageMetadata({
  title: "Privacy policy",
  path: "/privacy",
});

export default async function PrivacyPage() {
  const { locale, t } = await getI18n();
  return <LegalPage doc={t.legal.privacy} locale={locale} t={t} />;
}
