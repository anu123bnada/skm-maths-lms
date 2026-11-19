import { LogOut } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { LocaleSwitcher } from "@/components/site/locale-switcher";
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
    <div className="min-h-dvh">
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
      <div className="container-page grid gap-8 py-8 lg:grid-cols-[14rem_1fr]">
        <nav
          aria-label={t.portal.sections}
          className="relative flex min-w-0 gap-1 overflow-x-auto lg:flex-col lg:overflow-visible"
        >
          {links.map((route) => (
            <Link
              key={route.key}
              href={route.path}
              className="text-muted-foreground hover:bg-muted hover:text-foreground shrink-0 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap"
            >
              {route.label[locale]}
            </Link>
          ))}
        </nav>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
