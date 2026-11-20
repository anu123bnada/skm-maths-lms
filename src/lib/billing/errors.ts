/**
 * The database raises short machine codes for billing rules (see migration
 * `a06_payments_billing`). This maps a Supabase error to one of those codes, or to a
 * code for a unique-index violation, so the UI can show a translated message and never
 * a raw database message.
 */

export const PAYMENT_ERROR_CODES = [
  "payment_must_be_pending",
  "gateway_method_forbidden",
  "invoice_not_found",
  "invoice_not_open",
  "amount_exceeds_balance",
  "slip_required",
  "slip_path_invalid",
  "payment_immutable",
  "self_review",
  "note_required",
  "slip_missing",
  "invoice_not_payable",
  "invalid_transition",
  "admin_only",
  "staff_only",
  "month_out_of_range",
  "reason_required",
  "invoice_not_waivable",
  "overpayment",
  "too_many_rejections",
  // from unique indexes
  "duplicate_pending",
  "duplicate_slip",
  "duplicate_reference",
  // from the application
  "slip_too_large",
  "slip_type",
  "invalid_amount",
  "invalid_input",
  "forbidden",
  "not_changed",
  "upload_failed",
  "unknown",
] as const;

export type PaymentErrorCode = (typeof PAYMENT_ERROR_CODES)[number];

const INDEX_CODES: [string, PaymentErrorCode][] = [
  ["payments_one_pending_per_invoice_idx", "duplicate_pending"],
  ["payments_slip_hash_idx", "duplicate_slip"],
  ["payments_slip_path_idx", "duplicate_slip"],
  ["payments_bank_reference_idx", "duplicate_reference"],
  ["payments_amount_lkr_check", "invalid_amount"],
];

export function paymentErrorCode(
  error: { code?: string; message?: string } | null | undefined,
): PaymentErrorCode {
  const message = error?.message ?? "";
  for (const code of PAYMENT_ERROR_CODES) {
    if (message === code) return code;
  }
  for (const [needle, code] of INDEX_CODES) {
    if (message.includes(needle)) return code;
  }
  if (error?.code === "42501" || error?.code === "PGRST301") return "forbidden";
  if (error?.code === "23514") return "invalid_amount";
  return "unknown";
}
