/**
 * Pure month-finance summary for the admin dashboard. Definitions (shown on screen too):
 *   billed      = invoice amounts for the month, excluding void and waived invoices
 *   collected   = verified payments against those invoices
 *   outstanding = what is still owed on unpaid and in-review invoices (amount − verified)
 *   waived      = amounts of waived invoices (not expected, shown separately)
 */
export type MonthInvoice = {
  amountLkr: number;
  status: "unpaid" | "pending_review" | "paid" | "waived" | "void";
  verifiedLkr: number;
};

export type MonthFinance = {
  invoices: number;
  billedLkr: number;
  collectedLkr: number;
  outstandingLkr: number;
  waivedLkr: number;
  /** collected / billed, rounded; null when nothing is billed. */
  collectedPercent: number | null;
};

export function summariseMonth(rows: MonthInvoice[]): MonthFinance {
  const counted = rows.filter((r) => r.status !== "void" && r.status !== "waived");
  const billed = counted.reduce((s, r) => s + r.amountLkr, 0);
  const collected = counted.reduce((s, r) => s + r.verifiedLkr, 0);
  const outstanding = counted
    .filter((r) => r.status === "unpaid" || r.status === "pending_review")
    .reduce((s, r) => s + Math.max(0, r.amountLkr - r.verifiedLkr), 0);
  return {
    invoices: counted.length,
    billedLkr: billed,
    collectedLkr: collected,
    outstandingLkr: outstanding,
    waivedLkr: rows.filter((r) => r.status === "waived").reduce((s, r) => s + r.amountLkr, 0),
    collectedPercent: billed === 0 ? null : Math.round((collected / billed) * 100),
  };
}

/** "YYYY-MM-01" for the current Sri Lanka month. */
export function colomboMonthStart(now: Date = new Date()): string {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(now);
  return `${ymd.slice(0, 7)}-01`;
}
