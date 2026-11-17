import type { Metadata } from "next";
import type { ReactNode } from "react";

import { PortalShell } from "@/components/site/portal-shell";
import { requirePortal } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Admin portal", robots: { index: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const profile = await requirePortal("admin");
  return (
    <PortalShell portal="admin" profile={profile}>
      {children}
    </PortalShell>
  );
}
