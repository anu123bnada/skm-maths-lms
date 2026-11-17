import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/site/placeholder-page";

export const metadata: Metadata = { title: "Attendance" };

// Not implemented yet. See docs/architecture.md for the planned behaviour.
export default function Page() {
  return <PlaceholderPage routeKey="student.attendance" />;
}
