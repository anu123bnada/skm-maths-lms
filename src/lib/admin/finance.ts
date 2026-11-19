import "server-only";

import { createClient } from "@/lib/supabase/server";

import {
  colomboMonthStart,
  summariseMonth,
  type MonthFinance,
  type MonthInvoice,
} from "./finance-summary";

export type MonthFinanceResult = { month: string } & (
  { ok: true; data: MonthFinance } | { ok: false }
);

/**
 * This Sri Lanka month's billed / collected / outstanding amounts, read under the staff
 * member's own session (invoices and payments staff policies). Read-only.
 */
export async function getMonthFinance(): Promise<MonthFinanceResult> {
  const month = colomboMonthStart();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select("amount_lkr, status, payments ( amount_lkr, status )")
    .eq("billing_month", month)
    .limit(5000);
  if (error) {
    console.error("[dashboard] month finance failed", error);
    return { month, ok: false };
  }
  const rows = (data ?? []).map((r: Record<string, unknown>): MonthInvoice => ({
    amountLkr: Number(r.amount_lkr) || 0,
    status: String(r.status) as MonthInvoice["status"],
    verifiedLkr: (Array.isArray(r.payments) ? (r.payments as Record<string, unknown>[]) : [])
      .filter((p) => p.status === "verified")
      .reduce((s, p) => s + (Number(p.amount_lkr) || 0), 0),
  }));
  return { month, ok: true, data: summariseMonth(rows) };
}
