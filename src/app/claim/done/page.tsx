import type { Metadata } from "next";
import Link from "next/link";

import { PageHero } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";

export const metadata: Metadata = { title: "Account active", robots: { index: false } };

export default async function ClaimDonePage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  const [{ t }, params] = await Promise.all([getI18n(), searchParams]);
  const reset = params.reset === "1";
  return (
    <>
      <PageHero
        eyebrow={t.claim.moduleName}
        title={reset ? t.claim.resetDone : t.claim.done}
        lead={reset ? t.claim.resetDoneLead : t.claim.doneLead}
      />
      <div className="container-page py-12 text-center">
        <Button asChild size="lg">
          <Link href="/login">{t.claim.goSignIn}</Link>
        </Button>
      </div>
    </>
  );
}
