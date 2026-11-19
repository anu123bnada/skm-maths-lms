import "server-only";

import { getSessionProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { summariseInvoices, type BillingSummary, type SummaryInvoice } from "./summarise";

export type { BillingSummary, SummaryInvoice } from "./summarise";

/**
 * Outstanding invoices and this month's status for the signed-in student, read under
 * RLS. Used by the student dashboard (Agent 03). Returns an empty summary, and never
 * throws, when nobody is signed in or the read fails, so the dashboard can show an
 * empty state.
 */
export async function getStudentBillingSummary(): Promise<BillingSummary> {
  const profile = await getSessionProfile();
  if (!profile) return summariseInvoices([]);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("id, invoice_no, class_id, billing_month, amount_lkr, status")
    .eq("student_id", profile.id)
    .order("billing_month", { ascending: false })
    .limit(60);
  if (error) {
    console.error("[billing] could not load the billing summary", error);
    return summariseInvoices([]);
  }

  const rows: SummaryInvoice[] = (data ?? []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    invoiceNo: Number(r.invoice_no),
    classId: String(r.class_id),
    billingMonth: String(r.billing_month),
    amountLkr: Number(r.amount_lkr),
    status: String(r.status) as SummaryInvoice["status"],
  }));
  return summariseInvoices(rows);
}
