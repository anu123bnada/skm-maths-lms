/**
 * Bank-transfer details come from `site_settings['payments.bank_details']`, edited by
 * the admin in Settings. Until the owner enters real details the seed holds the word
 * PLACEHOLDER; a student must never be told to pay into a placeholder account.
 */

export type BankDetails = {
  bank: string;
  branch: string;
  accountName: string;
  accountNo: string;
};

const field = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export function parseBankDetails(value: unknown): BankDetails | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const details = {
    bank: field(v.bank),
    branch: field(v.branch),
    accountName: field(v.account_name),
    accountNo: field(v.account_no),
  };
  if (Object.values(details).some((x) => x === "" || /placeholder/i.test(x))) return null;
  return details;
}

/** The reference a student writes on the bank transfer, e.g. SKM-000123. */
export function invoiceReference(invoiceNo: number): string {
  return `SKM-${String(Math.max(0, Math.trunc(invoiceNo))).padStart(6, "0")}`;
}

export type BankDetailsField = "bank" | "branch" | "account_name" | "account_no";
export type BankDetailsInput =
  | { ok: true; stored: Record<BankDetailsField, string> }
  | { ok: false; invalid: BankDetailsField[] };

/**
 * Validates the admin's bank-details form (Agent 01, integration). Every field is required,
 * "PLACEHOLDER" is refused, and the account number may hold digits, spaces and dashes only.
 * Returns the JSON stored in `site_settings['payments.bank_details']` (is_public = false).
 */
export function parseBankDetailsInput(
  values: Record<string, string | undefined>,
): BankDetailsInput {
  const read = (k: BankDetailsField) => (values[k] ?? "").trim().replace(/\s+/g, " ");
  const stored = {
    bank: read("bank"),
    branch: read("branch"),
    account_name: read("account_name"),
    account_no: read("account_no"),
  };
  const invalid = (Object.keys(stored) as BankDetailsField[]).filter((k) => {
    const v = stored[k];
    if (v.length < 2 || v.length > 80 || /placeholder/i.test(v)) return true;
    return k === "account_no" && !/^[0-9][0-9 -]{3,29}$/.test(v);
  });
  return invalid.length ? { ok: false, invalid } : { ok: true, stored };
}
