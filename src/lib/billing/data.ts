import "server-only";

import { createClient } from "@/lib/supabase/server";

import { parseBankDetails, type BankDetails } from "./bank";
import type { InvoiceStatus } from "./summarise";

/**
 * Billing reads for the student and admin payment screens. Everything runs under the
 * signed-in user's RLS (the per-request client), never the service role.
 */

export type PaymentStatus = "pending" | "verified" | "rejected" | "refunded";

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
const n = (v: unknown) => Number(v);
const one = (v: unknown): Row | null =>
  Array.isArray(v)
    ? ((v[0] as Row | undefined) ?? null)
    : v && typeof v === "object"
      ? (v as Row)
      : null;
const many = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);

export type PaymentRecord = {
  id: string;
  amountLkr: number;
  status: PaymentStatus;
  reference: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
};

export type InvoiceRecord = {
  id: string;
  invoiceNo: number;
  classId: string;
  classTitle: { en: string; si: string } | null;
  billingMonth: string;
  amountLkr: number;
  status: InvoiceStatus;
  dueOn: string | null;
  note: string | null;
  payments: PaymentRecord[];
  /** Amount still open: invoice total minus verified and pending payments. */
  remainingLkr: number;
};

function toPayment(r: Row): PaymentRecord {
  return {
    id: String(r.id),
    amountLkr: n(r.amount_lkr),
    status: String(r.status) as PaymentStatus,
    reference: s(r.reference),
    submittedAt: String(r.submitted_at),
    reviewedAt: s(r.reviewed_at),
    reviewNote: s(r.review_note),
  };
}

const titleOf = (v: unknown) => {
  const c = one(v);
  return c ? { en: s(c.title_en) ?? "", si: s(c.title_si) ?? "" } : null;
};

/** The student's own invoices, newest month first, with their payments. */
export async function listMyInvoices(studentId: string): Promise<InvoiceRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select(
      `id, invoice_no, class_id, billing_month, amount_lkr, status, due_on, note,
       classes ( title_en, title_si ),
       payments ( id, amount_lkr, status, reference, submitted_at, reviewed_at, review_note )`,
    )
    .eq("student_id", studentId)
    .order("billing_month", { ascending: false })
    .order("invoice_no", { ascending: false })
    .limit(100);
  if (error) {
    console.error("[billing] could not load invoices", error);
    throw new Error("Could not load your invoices.");
  }

  return (data ?? []).map((r: Row) => {
    const payments = many(r.payments)
      .map(toPayment)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    const committed = payments
      .filter((p) => p.status === "pending" || p.status === "verified")
      .reduce((sum, p) => sum + p.amountLkr, 0);
    const amount = n(r.amount_lkr);
    return {
      id: String(r.id),
      invoiceNo: n(r.invoice_no),
      classId: String(r.class_id),
      classTitle: titleOf(r.classes),
      billingMonth: String(r.billing_month),
      amountLkr: amount,
      status: String(r.status) as InvoiceStatus,
      dueOn: s(r.due_on),
      note: s(r.note),
      payments,
      remainingLkr: Math.max(0, Math.round((amount - committed) * 100) / 100),
    };
  });
}

/** Bank details for the transfer, or null while the owner has not entered real ones. */
export async function getBankDetails(): Promise<BankDetails | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_payment_instructions");
  if (error) {
    console.error("[billing] could not load bank details", error);
    return null;
  }
  return parseBankDetails(data);
}

// ------------------------------------------------------------------ admin

export type AdminPayment = PaymentRecord & {
  studentId: string;
  studentName: string;
  invoiceId: string;
  invoiceNo: number;
  billingMonth: string;
  invoiceAmountLkr: number;
  classTitle: string;
  reviewedByName: string | null;
  slipPath: string | null;
  /** Short-lived link to the slip, or null when the file could not be signed. */
  slipUrl: string | null;
};

export type PaymentFilter = "pending" | "verified" | "rejected" | "all";
export const PAYMENT_FILTERS: readonly PaymentFilter[] = ["pending", "verified", "rejected", "all"];

const SLIP_URL_SECONDS = 300;

export async function listAdminPayments(filter: PaymentFilter): Promise<AdminPayment[]> {
  const supabase = await createClient();
  let query = supabase
    .from("payments")
    .select(
      `id, invoice_id, student_id, amount_lkr, status, reference, slip_path, submitted_at,
       reviewed_at, review_note,
       students ( profiles ( full_name ) ),
       reviewer:profiles!payments_reviewed_by_fkey ( full_name ),
       invoices ( invoice_no, billing_month, amount_lkr, classes ( title_en ) )`,
    )
    .order("submitted_at", { ascending: filter === "pending" })
    .limit(100);
  if (filter !== "all") query = query.eq("status", filter);

  const { data, error } = await query;
  if (error) {
    console.error("[billing] could not load payments", error);
    throw new Error("Could not load payments.");
  }

  return Promise.all(
    (data ?? []).map(async (r: Row): Promise<AdminPayment> => {
      const invoice = one(r.invoices);
      const slipPath = s(r.slip_path);
      let slipUrl: string | null = null;
      if (slipPath) {
        const signed = await supabase.storage
          .from("payment-slips")
          .createSignedUrl(slipPath, SLIP_URL_SECONDS);
        slipUrl = signed.data?.signedUrl ?? null;
      }
      return {
        ...toPayment(r),
        studentId: String(r.student_id),
        studentName: s(one(one(r.students)?.profiles)?.full_name) ?? "—",
        invoiceId: String(r.invoice_id),
        invoiceNo: n(invoice?.invoice_no),
        billingMonth: String(invoice?.billing_month ?? ""),
        invoiceAmountLkr: n(invoice?.amount_lkr),
        classTitle: s(one(invoice?.classes)?.title_en) ?? "—",
        reviewedByName: s(one(r.reviewer)?.full_name),
        slipPath,
        slipUrl,
      };
    }),
  );
}

export type AdminInvoice = {
  id: string;
  invoiceNo: number;
  studentName: string;
  classTitle: string;
  billingMonth: string;
  amountLkr: number;
  status: InvoiceStatus;
  note: string | null;
};

export type InvoiceFilter = "unpaid" | "waived" | "paid";
export const INVOICE_FILTERS: readonly InvoiceFilter[] = ["unpaid", "waived", "paid"];

export async function listAdminInvoices(filter: InvoiceFilter): Promise<AdminInvoice[]> {
  const supabase = await createClient();
  const statuses = filter === "unpaid" ? ["unpaid", "pending_review"] : [filter];
  const { data, error } = await supabase
    .from("invoices")
    .select(
      `id, invoice_no, billing_month, amount_lkr, status, note,
       students ( profiles ( full_name ) ),
       classes ( title_en )`,
    )
    .in("status", statuses)
    .order("billing_month", { ascending: false })
    .order("invoice_no", { ascending: false })
    .limit(100);
  if (error) {
    console.error("[billing] could not load invoices", error);
    throw new Error("Could not load invoices.");
  }
  return (data ?? []).map((r: Row) => ({
    id: String(r.id),
    invoiceNo: n(r.invoice_no),
    studentName: s(one(one(r.students)?.profiles)?.full_name) ?? "—",
    classTitle: s(one(r.classes)?.title_en) ?? "—",
    billingMonth: String(r.billing_month),
    amountLkr: n(r.amount_lkr),
    status: String(r.status) as InvoiceStatus,
    note: s(r.note),
  }));
}

export type Receipt = {
  invoiceNo: number;
  billingMonth: string;
  classTitle: { en: string; si: string } | null;
  payments: PaymentRecord[];
};

/** A paid invoice of the student with its verified payments, or null (not theirs, not paid). */
export async function getMyReceipt(studentId: string, invoiceId: string): Promise<Receipt | null> {
  const invoice = (await listMyInvoices(studentId)).find((i) => i.id === invoiceId);
  if (!invoice || invoice.status !== "paid") return null;
  const payments = invoice.payments
    .filter((p) => p.status === "verified")
    .sort((a, b) => (a.reviewedAt ?? "").localeCompare(b.reviewedAt ?? ""));
  if (payments.length === 0) return null;
  return {
    invoiceNo: invoice.invoiceNo,
    billingMonth: invoice.billingMonth,
    classTitle: invoice.classTitle,
    payments,
  };
}
