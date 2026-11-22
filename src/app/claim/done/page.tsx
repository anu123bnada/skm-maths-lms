import type { Metadata } from "next";
import Link from "next/link";

import { PageHero } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";

export const metadata: Metadata = { title: "Account active", robots: { index: false } };

export default async function ClaimDonePage() {
  const { t } = await getI18n();
  return (
    <>
      <PageHero eyebrow={t.claim.moduleName} title={t.claim.done} lead={t.claim.doneLead} />
      <div className="container-page py-12 text-center">
        <Button asChild size="lg">
          <Link href="/login">{t.claim.goSignIn}</Link>
        </Button>
      </div>
    </>
  );
}
