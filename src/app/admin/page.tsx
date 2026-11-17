import { PortalHome } from "@/components/site/portal-home";
import { requirePortal } from "@/lib/auth/session";

export default async function AdminDashboardPage() {
  const profile = await requirePortal("admin");
  return <PortalHome portal="admin" profile={profile} />;
}
