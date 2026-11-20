"use server";

import { createHash, randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";

import { formValues, isUuid, reader, type FormState } from "@/lib/admin/form";
import { getI18n } from "@/i18n/server";
import { paymentErrorCode, type PaymentErrorCode } from "@/lib/billing/errors";
import { checkSlip, slipObjectPath } from "@/lib/billing/slip";
import { createClient } from "@/lib/supabase/server";
import { requireStudent } from "@/lib/student/session";

/**
 * A student submits a bank slip against one of their own invoices. This only ever
 * creates a `pending` payment: nothing here marks an invoice paid or unlocks a lesson.
 * Staff verification does that, in the database, after checking the slip.
 *
 * Order of work: validate the input and the file's real type, check the invoice is open
 * (so a doomed upload is not stored), upload under the student's own folder, then insert
 * the payment. The database re-checks everything (ownership, open invoice, amount against
 * the outstanding balance, one pending slip per invoice, duplicate file and reference),
 * because this action is a public endpoint and the browser is never trusted.
 */
export async function submitPaymentSlip(_state: FormState, formData: FormData): Promise<FormState> {
  const [{ student }, { t }] = await Promise.all([requireStudent(), getI18n()]);
  const fail = (code: PaymentErrorCode, values?: Record<string, string>): FormState => ({
    status: "error",
    message: t.payments.errors[code],
    values,
  });

  if (student.status !== "active") return fail("forbidden");

  const values = formValues(formData);
  const echo = { amount: values.amount ?? "", reference: values.reference ?? "" };

  const r = reader(values);
  const invoiceId = values.invoice_id;
  const amount = r.money("amount", { required: true });
  const reference = r.text("reference", { max: 60 });
  if (!isUuid(invoiceId) || Object.keys(r.errors).length > 0 || !amount || amount <= 0) {
    return fail(amount === 0 || r.errors.amount ? "invalid_amount" : "invalid_input", echo);
  }

  const file = formData.get("slip");
  if (!(file instanceof File)) return fail("slip_required", echo);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = checkSlip(file.size, bytes);
  if (!checked.ok)
    return fail(checked.code === "slip_missing" ? "slip_required" : checked.code, echo);

  const supabase = await createClient();

  // Cheap pre-check so a rejected submission does not leave an orphaned file behind.
  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .select("id, status, amount_lkr, payments ( amount_lkr, status )")
    .eq("id", invoiceId)
    .eq("student_id", student.id)
    .maybeSingle();
  if (invoiceError) return fail(paymentErrorCode(invoiceError), echo);
  if (!invoice) return fail("invoice_not_found", echo);
  if (invoice.status !== "unpaid" && invoice.status !== "pending_review") {
    return fail("invoice_not_open", echo);
  }
  const payments = (invoice.payments ?? []) as { amount_lkr: number; status: string }[];
  if (payments.some((p) => p.status === "pending")) return fail("duplicate_pending", echo);
  // Same rule as the database guard, checked first so an over-payment never uploads a file.
  const verified = payments
    .filter((p) => p.status === "verified")
    .reduce((sum, p) => sum + Number(p.amount_lkr), 0);
  if (amount > Number(invoice.amount_lkr) - verified) return fail("amount_exceeds_balance", echo);

  const path = slipObjectPath(student.id, randomUUID(), checked.kind);
  const upload = await supabase.storage
    .from("payment-slips")
    .upload(path, bytes, { contentType: checked.kind.mime, upsert: false });
  if (upload.error) {
    console.error("[billing] slip upload failed", upload.error);
    return fail("upload_failed", echo);
  }

  const { error } = await supabase.from("payments").insert({
    invoice_id: invoiceId,
    student_id: student.id,
    amount_lkr: amount,
    method: "bank_transfer",
    reference,
    slip_path: path,
    slip_sha256: createHash("sha256").update(bytes).digest("hex"),
  });
  if (error) {
    const code = paymentErrorCode(error);
    if (code === "unknown") console.error("[billing] payment insert failed", error);
    // The database refused the payment (e.g. duplicate reference or file, which only it can
    // see across students): remove the file just uploaded. Storage allows this only for an
    // unreferenced file in the student's own folder (20261119234012_a01_slip_orphan_cleanup).
    const cleanup = await supabase.storage.from("payment-slips").remove([path]);
    if (cleanup.error) console.error("[billing] could not remove refused slip", cleanup.error);
    return fail(code, echo);
  }

  revalidatePath("/student/payments");
  revalidatePath("/student");
  return { status: "success", message: t.payments.student.submitted };
}
