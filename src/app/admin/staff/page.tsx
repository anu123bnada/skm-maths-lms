import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/site/placeholder-page";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Staff & roles" };

// Not implemented yet. See docs/architecture.md for the planned behaviour.
export default async function Page() {
  await requireAdmin();
  return <PlaceholderPage routeKey="admin.staff" />;
}
