import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import type { InvoiceStatus } from "@/lib/billing/summarise";
import { cn } from "@/lib/utils";

const chip = "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";

const INVOICE_STYLE: Record<InvoiceStatus, string> = {
  unpaid: "bg-destructive/10 text-destructive",
  pending_review: "bg-warning/15 text-warning",
  paid: "bg-success/12 text-success",
  waived: "bg-secondary text-secondary-foreground",
  void: "bg-muted text-muted-foreground",
};

const PAYMENT_STYLE: Record<string, string> = {
  pending: "bg-warning/15 text-warning",
  verified: "bg-success/12 text-success",
  rejected: "bg-destructive/10 text-destructive",
  refunded: "bg-muted text-muted-foreground",
};

export function InvoiceBadge({ status, t }: { status: InvoiceStatus; t: Dictionary }) {
  return (
    <span className={cn(chip, INVOICE_STYLE[status])}>{t.payments.invoiceStatus[status]}</span>
  );
}

export function PaymentBadge({
  status,
  t,
}: {
  status: "pending" | "verified" | "rejected" | "refunded";
  t: Dictionary;
}) {
  return (
    <span className={cn(chip, PAYMENT_STYLE[status])}>{t.payments.paymentStatus[status]}</span>
  );
}

/** "2027-01-01" -> "January 2027" / Sinhala equivalent. */
export function monthLabel(value: string, locale: Locale): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00+05:30`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "si" ? "si-LK" : "en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Colombo",
  }).format(date);
}

export function money(amount: number, locale: Locale): string {
  const formatted = new Intl.NumberFormat("en-LK", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return locale === "si" ? `රු. ${formatted}` : `Rs. ${formatted}`;
}
