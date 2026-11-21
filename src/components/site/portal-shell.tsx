import { LogOut } from "lucide-react";
import type { ReactNode } from "react";

import { LocaleSwitcher } from "@/components/site/locale-switcher";
import { PortalNav } from "@/components/site/portal-nav";
import { BrandMark } from "@/components/site/brand-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { hasRole } from "@/lib/auth/roles";
import type { SessionProfile } from "@/lib/auth/session";
import { navRoutes } from "@/lib/routes";

/** Shared chrome for the student and admin portals. Nav items are filtered by role. */
export async function PortalShell({
  portal,
  profile,
  children,
}: {
  portal: "student" | "admin";
  profile: SessionProfile;
  children: ReactNode;
}) {
  const { locale, t } = await getI18n();
  const links = navRoutes(portal).filter((r) => !r.minRole || hasRole(profile.role, r.minRole));

  return (
    <div className="min-h-dvh bg-[radial-gradient(55rem_32rem_at_95%_100%,rgb(167_139_250/0.16),transparent),radial-gradient(45rem_28rem_at_0%_0%,rgb(56_189_248/0.13),transparent)]">
      <header className="bg-background sticky top-0 z-40 border-b">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark name={t.brand.name} subject={t.brand.subject} />
            <Badge variant="secondary" className="hidden sm:inline-flex">
              {t.portal[portal]}
            </Badge>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <LocaleSwitcher current={locale} />
            <form action="/auth/sign-out" method="post">
              {/* Icon-only on phones so the header fits 360 px; the name stays for screen readers. */}
              <Button type="submit" variant="outline" size="sm" aria-label={t.nav.signOut}>
                <LogOut aria-hidden />
                <span className="hidden sm:inline">{t.nav.signOut}</span>
              </Button>
            </form>
          </div>
        </div>
      </header>
      <div className="container-page grid gap-8 py-8 lg:grid-cols-[auto_minmax(0,1fr)]">
        <aside className="min-w-0 lg:sticky lg:top-24 lg:z-30 lg:self-start">
          <PortalNav
            label={t.portal.sections}
            labels={{
              menu: t.portal.menu,
              close: t.nav.close,
              collapse: t.portal.collapse,
              expand: t.portal.expand,
            }}
            links={links.map((route) => ({
              key: route.key,
              path: route.path,
              label: route.label[locale],
            }))}
          />
        </aside>
        <main className="min-w-0 lg:rounded-[2rem] lg:border lg:border-white/70 lg:bg-white/60 lg:p-7 lg:shadow-[0_30px_60px_-40px_rgb(30_41_90/0.35)] lg:backdrop-blur-md">
          {children}
        </main>
      </div>
    </div>
  );
}
