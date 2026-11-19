"use server";

import { revalidatePath } from "next/cache";

import { formValues, isUuid, type FormState } from "@/lib/admin/form";
import { actionContext } from "@/lib/admin/guard";
import { getI18n } from "@/i18n/server";
import { parseBankDetailsInput } from "@/lib/billing/bank";
import { paymentErrorCode, type PaymentErrorCode } from "@/lib/billing/errors";

/**
 * Payment administration. Every action re-checks the role (server actions are public
 * endpoints), then relies on the database for the real rules: only pending payments
 * can be decided, a rejection needs a reason, the reviewer is recorded from the session
 * and not from the form, and waivers are admin-only.
 */

async function context(minimum: "staff" | "admin") {
  const [ctx, { t }] = await Promise.all([actionContext(minimum), getI18n()]);
  const fail = (code: PaymentErrorCode): FormState => ({
    status: "error",
    message: t.payments.errors[code],
  });
  return { ctx, t, fail };
}

function refresh() {
  revalidatePath("/admin/payments");
  revalidatePath("/student/payments");
  revalidatePath("/student");
}

export async function verifyPayment(_state: FormState, formData: FormData): Promise<FormState> {
  const { ctx, t, fail } = await context("staff");
  if (!ctx) return fail("forbidden");

  const id = formValues(formData).id;
  if (!isUuid(id)) return fail("invalid_input");

  const { data, error } = await ctx.supabase
    .from("payments")
    .update({ status: "verified" })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");
  if (error) return fail(paymentErrorCode(error));
  if (!data?.length) return fail("not_changed");
  refresh();
  return { status: "success", message: t.payments.admin.decided };
}

export async function rejectPayment(_state: FormState, formData: FormData): Promise<FormState> {
  const { ctx, t, fail } = await context("staff");
  if (!ctx) return fail("forbidden");

  const values = formValues(formData);
  const note = (values.note ?? "").trim();
  if (!isUuid(values.id)) return fail("invalid_input");
  if (note.length < 3 || note.length > 500) return fail("note_required");

  const { data, error } = await ctx.supabase
    .from("payments")
    .update({ status: "rejected", review_note: note })
    .eq("id", values.id)
    .eq("status", "pending")
    .select("id");
  if (error) return fail(paymentErrorCode(error));
  if (!data?.length) return fail("not_changed");
  refresh();
  return { status: "success", message: t.payments.admin.decided };
}

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

export async function generateInvoices(_state: FormState, formData: FormData): Promise<FormState> {
  const { ctx, t, fail } = await context("staff");
  if (!ctx) return fail("forbidden");

  const match = MONTH.exec(formValues(formData).month ?? "");
  if (!match) return fail("month_out_of_range");

  const { data, error } = await ctx.supabase.rpc("generate_monthly_invoices", {
    p_month: `${match[1]}-${match[2]}-01`,
  });
  if (error) return fail(paymentErrorCode(error));
  const row = (Array.isArray(data) ? data[0] : data) as
    { created: number; already_existed: number; no_fee_plan: number } | undefined;
  refresh();
  return {
    status: "success",
    message: t.payments.admin.generated
      .replace("{created}", String(row?.created ?? 0))
      .replace("{existing}", String(row?.already_existed ?? 0))
      .replace("{noPlan}", String(row?.no_fee_plan ?? 0)),
  };
}

export async function waiveInvoice(_state: FormState, formData: FormData): Promise<FormState> {
  const { ctx, t, fail } = await context("admin");
  if (!ctx) return fail("admin_only");

  const values = formValues(formData);
  if (!isUuid(values.id)) return fail("invalid_input");

  const { error } = await ctx.supabase.rpc("waive_invoice", {
    p_invoice_id: values.id,
    p_reason: values.reason ?? "",
  });
  if (error) return fail(paymentErrorCode(error));
  refresh();
  return { status: "success", message: t.payments.admin.waived };
}

export async function reopenInvoice(_state: FormState, formData: FormData): Promise<FormState> {
  const { ctx, t, fail } = await context("admin");
  if (!ctx) return fail("admin_only");

  const values = formValues(formData);
  if (!isUuid(values.id)) return fail("invalid_input");

  const { error } = await ctx.supabase.rpc("reopen_waived_invoice", {
    p_invoice_id: values.id,
    p_reason: values.reason ?? "",
  });
  if (error) return fail(paymentErrorCode(error));
  refresh();
  return { status: "success", message: t.payments.admin.reopened };
}

/**
 * Bank details shown to students on the payments page (admin only). Stored privately:
 * `is_public = false`, read back only through `get_payment_instructions()`, which serves
 * active students and staff. Added by Agent 01 at integration: there was no screen for it.
 */
export async function saveBankDetails(_state: FormState, formData: FormData): Promise<FormState> {
  const { ctx, t, fail } = await context("admin");
  if (!ctx) return fail("admin_only");

  const values = formValues(formData);
  const parsed = parseBankDetailsInput(values);
  if (!parsed.ok) {
    return {
      status: "error",
      message: t.payments.admin.bankInvalid,
      errors: Object.fromEntries(parsed.invalid.map((k) => [k, t.payments.admin.bankInvalid])),
      values,
    };
  }
  const { error } = await ctx.supabase.from("site_settings").upsert(
    {
      key: "payments.bank_details",
      value: parsed.stored,
      is_public: false,
      updated_by: ctx.profile.id,
    },
    { onConflict: "key" },
  );
  if (error) return fail(paymentErrorCode(error));
  refresh();
  return { status: "success", message: t.payments.admin.bankSaved };
}
