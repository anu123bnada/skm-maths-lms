/** Pure helpers for the notification history screen. */

/**
 * Hides most of a phone number or email so the history screen never lists full contact details:
 * a phone keeps its last three digits, an email keeps its first letter and its domain.
 */
export function maskAddress(address: string): string {
  const value = address.trim();
  const at = value.indexOf("@");
  if (at > 0) return `${value[0]}***${value.slice(at)}`;
  const digits = value.replace(/\D/g, "");
  if (digits.length <= 3) return "***";
  return `${"•".repeat(Math.min(digits.length - 3, 7))}${digits.slice(-3)}`;
}

export const KIND_LABEL: Record<string, string> = {
  claim_invitation: "Login activation link",
  claim_code: "Activation code",
  report_link: "Guardian report link",
  report_code: "Guardian report code",
  marks_published: "Marks published",
  marks_corrected: "Marks corrected",
  test: "Test message",
};

export const CHANNEL_LABEL: Record<string, string> = {
  sms: "SMS",
  whatsapp: "WhatsApp",
  email: "Email",
};

/** Reason codes written by the outbox, in words staff can act on. */
export const REASON_LABEL: Record<string, string> = {
  provider_not_configured: "No message provider is set up yet",
  no_consent: "The guardian has not agreed to this channel",
};

export function reasonLabel(reason: string | null): string | null {
  if (!reason) return null;
  return REASON_LABEL[reason] ?? reason;
}
