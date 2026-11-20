import type { Metadata } from "next";
import type { ReactNode } from "react";

import { BrandMark } from "@/components/site/brand-mark";
import { LocaleSwitcher } from "@/components/site/locale-switcher";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { getI18n } from "@/i18n/server";
import { homePathForRole } from "@/lib/auth/roles";
import { getSessionProfile } from "@/lib/auth/session";
import { getSiteInfo } from "@/lib/public-data";
import { isIndexable, organizationJsonLd, serializeJsonLd } from "@/lib/public-seo";
import { siteUrl } from "@/lib/env";
import { navRoutes } from "@/lib/routes";

export function generateMetadata(): Metadata {
  const indexable = isIndexable({
    siteUrl,
    vercelEnv: process.env.VERCEL_ENV,
    nodeEnv: process.env.NODE_ENV,
  });
  return indexable ? {} : { robots: { index: false, follow: false } };
}

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [{ locale, t }, profile, info] = await Promise.all([
    getI18n(),
    getSessionProfile(),
    getSiteInfo(),
  ]);

  const links = navRoutes("public").map((route) => ({
    href: route.path,
    label: route.label[locale],
  }));
  const cta = profile
    ? { href: homePathForRole(profile.role), label: t.nav.dashboard }
    : { href: "/login", label: t.nav.studentLogin };

  return (
    <>
      <a
        href="#content"
        className="text-midnight sr-only z-[60] rounded-full bg-white px-4 py-2 text-sm font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t.nav.skip}
      </a>
      <SiteHeader
        links={links}
        cta={cta}
        labels={{ menu: t.nav.menu, close: t.nav.close, main: t.nav.main }}
        brand={<BrandMark name={t.brand.name} subject={t.brand.subject} tone="light" />}
        localeSwitcher={<LocaleSwitcher current={locale} tone="light" />}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(organizationJsonLd(siteUrl, info)) }}
      />
      <main id="content">{children}</main>
      <SiteFooter locale={locale} t={t} info={info} />
    </>
  );
}
