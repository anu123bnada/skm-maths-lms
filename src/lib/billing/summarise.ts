/** Pure summary logic behind `getStudentBillingSummary()`, kept apart so it is unit tested. */

export type InvoiceStatus = "unpaid" | "pending_review" | "paid" | "waived" | "void";

export type SummaryInvoice = {
  id: string;
  invoiceNo: number;
  classId: string;
  /** First day of the month, "YYYY-MM-01". */
  billingMonth: string;
  amountLkr: number;
  status: InvoiceStatus;
};

export type MonthStatus = "paid" | "waived" | "pending_review" | "unpaid" | "none";

export type BillingSummary = {
  /** Invoices still to be paid (unpaid, or a slip is waiting for review), oldest first. */
  outstanding: SummaryInvoice[];
  outstandingCount: number;
  outstandingTotalLkr: number;
  pendingReviewCount: number;
  /** The Sri Lanka calendar month the summary was built for, "YYYY-MM-01". */
  currentMonth: string;
  /** The least-paid status across the student's classes this month; "none" when nothing is billed. */
  currentMonthStatus: MonthStatus;
};

/** "YYYY-MM-01" for the current Sri Lanka calendar month. */
export function colomboMonthStart(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  return `${year}-${month}-01`;
}

const RANK: Record<MonthStatus, number> = {
  none: 0,
  paid: 1,
  waived: 1,
  pending_review: 2,
  unpaid: 3,
};

export function summariseInvoices(
  invoices: SummaryInvoice[],
  now: Date = new Date(),
): BillingSummary {
  const currentMonth = colomboMonthStart(now);
  const outstanding = invoices
    .filter((i) => i.status === "unpaid" || i.status === "pending_review")
    .sort((a, b) => a.billingMonth.localeCompare(b.billingMonth));

  let currentMonthStatus: MonthStatus = "none";
  for (const invoice of invoices) {
    if (invoice.billingMonth !== currentMonth || invoice.status === "void") continue;
    if (currentMonthStatus === "none" || RANK[invoice.status] > RANK[currentMonthStatus]) {
      currentMonthStatus = invoice.status;
    }
  }

  return {
    outstanding,
    outstandingCount: outstanding.length,
    outstandingTotalLkr: outstanding.reduce((sum, i) => sum + i.amountLkr, 0),
    pendingReviewCount: outstanding.filter((i) => i.status === "pending_review").length,
    currentMonth,
    currentMonthStatus,
  };
}
