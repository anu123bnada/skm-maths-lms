import "server-only";

import type { Localized } from "@/lib/public-content";
import { createClient } from "@/lib/supabase/server";

import type { InvoiceLike, InvoiceStatus, LessonProgressLike } from "./summary";

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);

/**
 * Read-only lesson list for the portal. Interim adapter: Agent 05 provides
 * `listLessonsForClass()` in src/lib/content/student.ts (AGENTS.md 4.4). When
 * that merges, the pages can switch to it; the shape below is what they use.
 * RLS returns only published lessons of classes the student is enrolled in,
 * plus free previews.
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

export async function listLessons(classIds: string[]): Promise<StudentLesson[]> {
  if (classIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .select(
      `id, class_id, title_en, title_si, summary_en, summary_si, billing_month, is_free_preview,
       sort_order,
       lesson_progress ( progress_percent, completed_at )`,
    )
    .in("class_id", classIds)
    .eq("status", "published")
    .order("billing_month", { ascending: false })
    .order("sort_order", { ascending: true })
    .limit(500);

  if (error) {
    console.error("[student] could not load lessons", error);
    throw new Error("Could not load lessons.");
  }

  return ((data ?? []) as Row[]).map((row) => {
    const p = Array.isArray(row.lesson_progress)
      ? (row.lesson_progress[0] as Row | undefined)
      : undefined;
    return {
      id: String(row.id),
      classId: String(row.class_id),
      title: { en: s(row.title_en), si: s(row.title_si) },
      summary: { en: s(row.summary_en), si: s(row.summary_si) },
      billingMonth: String(row.billing_month),
      isFreePreview: row.is_free_preview === true,
      sortOrder: Number(row.sort_order),
      progress: p
        ? { progressPercent: Number(p.progress_percent), completedAt: s(p.completed_at) }
        : null,
    };
  });
}

export type MyInvoice = InvoiceLike & {
  id: string;
  invoiceNo: number;
  dueOn: string | null;
};

/**
 * The student's own invoices, newest month first.
 * Interim adapter: Agent 06 provides `getStudentBillingSummary()` in
 * src/lib/billing/summary.ts. The dashboard switches to it when that merges.
 */
export async function listMyInvoices(studentId: string): Promise<MyInvoice[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id, invoice_no, class_id, billing_month, amount_lkr, status, due_on")
    .eq("student_id", studentId)
    .order("billing_month", { ascending: false })
    .limit(120);

  if (error) {
    console.error("[student] could not load invoices", error);
    throw new Error("Could not load payment status.");
  }

  return ((data ?? []) as Row[]).map((row) => ({
    id: String(row.id),
    invoiceNo: Number(row.invoice_no),
    classId: String(row.class_id),
    billingMonth: String(row.billing_month),
    amountLkr: Number(row.amount_lkr),
    status: String(row.status) as InvoiceStatus,
    dueOn: s(row.due_on),
  }));
}
