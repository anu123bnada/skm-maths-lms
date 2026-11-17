import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/site/placeholder-page";

export const metadata: Metadata = { title: "Papers & quizzes" };

// Not implemented yet. See docs/architecture.md for the planned behaviour.
export default function Page() {
  return <PlaceholderPage routeKey="student.assessments" />;
}
