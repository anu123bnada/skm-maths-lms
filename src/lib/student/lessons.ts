import "server-only";

import { listMyInvoices as listBillingInvoices } from "@/lib/billing/data";
import { listLessonsForClass } from "@/lib/content/student";
import type { Localized } from "@/lib/public-content";

import type { InvoiceLike, LessonProgressLike } from "./summary";

/**
 * Lesson and invoice reads for the student portal pages (dashboard, my classes, class page).
 *
 * Agent 03 first wrote these as interim queries. At integration (Agent 01) they became thin
 * adapters over the owning modules, so there is one source for each:
 *   - lessons and progress: `listLessonsForClass()` (Agent 05, src/lib/content/student.ts)
 *   - invoices: `listMyInvoices()` (Agent 06, src/lib/billing/data.ts)
 * The shapes below are what the portal pages and components already use.
 */
export type StudentLesson = {
  id: string;
  classId: string;
  title: Localized;
  summary: Localized;
  billingMonth: string;
  isFreePreview: boolean;
  sortOrder: number;
  progress: LessonProgressLike | null;
};

/** Published lessons of the given classes, newest month first, then in teaching order. */
export async function listLessons(classIds: string[]): Promise<StudentLesson[]> {
  if (classIds.length === 0) return [];
  const perClass = await Promise.all([...new Set(classIds)].map((id) => listLessonsForClass(id)));
  return perClass
    .flat()
    .map((l) => ({
      id: l.id,
      classId: l.classId,
      title: { en: l.title.en || null, si: l.title.si || null },
      summary: l.summary,
      billingMonth: l.billingMonth,
      isFreePreview: l.isFreePreview,
      sortOrder: l.sortOrder,
      progress:
        l.progressPercent > 0 || l.completed
          ? { progressPercent: l.progressPercent, completedAt: l.completed ? "completed" : null }
          : null,
    }))
    .sort((a, b) => b.billingMonth.localeCompare(a.billingMonth) || a.sortOrder - b.sortOrder);
}

export type MyInvoice = InvoiceLike & {
  id: string;
  invoiceNo: number;
  dueOn: string | null;
};

/** The student's own invoices, newest month first (Agent 06's read, under RLS). */
export async function listMyInvoices(studentId: string): Promise<MyInvoice[]> {
  const invoices = await listBillingInvoices(studentId);
  return invoices.map((i) => ({
    id: i.id,
    invoiceNo: i.invoiceNo,
    classId: i.classId,
    billingMonth: i.billingMonth,
    amountLkr: i.amountLkr,
    status: i.status,
    dueOn: i.dueOn,
  }));
}
