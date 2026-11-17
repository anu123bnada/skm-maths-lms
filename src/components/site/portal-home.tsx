import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { getI18n } from "@/i18n/server";
import { hasRole } from "@/lib/auth/roles";
import type { SessionProfile } from "@/lib/auth/session";
import { navRoutes } from "@/lib/routes";

/**
 * Landing screen for a portal. It shows who is signed in and links to each
 * section, marking the ones that are not built yet. It shows no live figures.
 */
export async function PortalHome({
  portal,
  profile,
}: {
  portal: "student" | "admin";
  profile: SessionProfile;
}) {
  const { locale, t } = await getI18n();
  const sections = navRoutes(portal).filter(
    (r) => r.path !== `/${portal}` && (!r.minRole || hasRole(profile.role, r.minRole)),
  );

  return (
    <div>
      <p className="eyebrow">{t.portal[portal]}</p>
      <h1 className="text-title mt-2 font-bold">
        {t.portal.welcome}
        {profile.fullName ? `, ${profile.fullName}` : ""}
      </h1>
      <p className="text-muted-foreground mt-2">
        {portal === "student" ? t.portal.studentIntro : t.portal.adminIntro}
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {sections.map((route) => (
          <li key={route.key}>
            <Link href={route.path} className="block h-full">
              <Card className="hover:border-primary h-full transition-colors">
                <CardTitle>{route.label[locale]}</CardTitle>
                {route.status === "placeholder" && (
                  <Badge variant="outline" className="mt-3">
                    {t.placeholder.badge}
                  </Badge>
                )}
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
