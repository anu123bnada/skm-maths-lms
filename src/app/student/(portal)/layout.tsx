import type { ReactNode } from "react";

import { requireStudent } from "@/lib/student/session";

/**
 * Everything in the student portal except onboarding requires a completed
 * registration. Pages that read data call requireStudent() themselves too,
 * because layouts do not re-run on client-side navigation.
 */
export default async function RegisteredStudentLayout({ children }: { children: ReactNode }) {
  await requireStudent();
  return children;
}
