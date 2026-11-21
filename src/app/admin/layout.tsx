import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./admin-motion.css";

import { AdminLocaleProvider } from "@/components/admin/locale-context";
import { PortalShell } from "@/components/site/portal-shell";
import { getLocale } from "@/i18n/server";
import { requirePortal } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Admin portal", robots: { index: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const profile = await requirePortal("admin");
  const locale = await getLocale();
  return (
    <PortalShell portal="admin" profile={profile}>
      <AdminLocaleProvider locale={locale}>{children}</AdminLocaleProvider>
    </PortalShell>
  );
}
