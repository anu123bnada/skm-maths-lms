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
