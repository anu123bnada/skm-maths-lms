import type { Metadata } from "next";
import type { ReactNode } from "react";

import { PortalShell } from "@/components/site/portal-shell";
import { requirePortal } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Student portal", robots: { index: false } };

export default async function StudentLayout({ children }: { children: ReactNode }) {
  const profile = await requirePortal("student");
  return (
    <PortalShell portal="student" profile={profile}>
      {children}
    </PortalShell>
  );
}
