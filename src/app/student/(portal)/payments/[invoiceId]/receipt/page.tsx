import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { money, monthLabel } from "@/components/billing/badges";
import { PrintButton } from "@/components/billing/print-button";
import { formatDate } from "@/components/student/ui";
import { getI18n } from "@/i18n/server";
import { invoiceReference } from "@/lib/billing/bank";
import { getMyReceipt } from "@/lib/billing/data";
import { isUuid } from "@/lib/admin/form";
import { pick } from "@/lib/public-content";
import { requireStudent } from "@/lib/student/session";

export const metadata: Metadata = { title: "Payment receipt" };

/**
 * A receipt exists only for an invoice the signed-in student owns, that is `paid`, and
 * only lists payments staff verified. Waived invoices have no money to receipt. The
 * read runs under RLS, so another student's invoice id simply returns nothing.
 */
export default async function ReceiptPage({ params }: { params: Promise<{ invoiceId: string }> }) {
  const { invoiceId } = await params;
  if (!isUuid(invoiceId)) notFound();
  const [{ student }, { locale, t }] = await Promise.all([requireStudent(), getI18n()]);
  const m = t.payments.receipt;

  const receipt = await getMyReceipt(student.id, invoiceId);
  if (!receipt) notFound();
  const total = receipt.payments.reduce((sum, p) => sum + p.amountLkr, 0);

  return (
    <div className="mx-auto max-w-2xl">
      {/* The portal shell is not part of a receipt. */}
      <style>{`@media print { header, nav, aside, footer, .no-print { display: none !important; } }`}</style>

      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/student/payments"
          className="text-primary text-sm font-semibold hover:underline"
        >
          {m.back}
        </Link>
        <PrintButton label={m.print} />
      </div>

      <article className="bg-card rounded-2xl border p-6 sm:p-8 print:border-0 print:p-0">
        <p className="text-muted-foreground text-sm font-semibold">{m.issuer}</p>
        <h1 className="mt-1 text-2xl font-extrabold">{m.title}</h1>

        <dl className="mt-6 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          <Item label={m.invoice} value={invoiceReference(receipt.invoiceNo)} />
          <Item label={m.student} value={student.fullName} />
          <Item
            label={m.class}
            value={receipt.classTitle ? pick(locale, receipt.classTitle) : "—"}
          />
          <Item label={m.month} value={monthLabel(receipt.billingMonth, locale)} />
        </dl>

        <h2 className="mt-8 font-bold">{m.paymentsTitle}</h2>
        <ul className="mt-2 divide-y rounded-xl border">
          {receipt.payments.map((p) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm">
              <span className="tabular">
                {m.paidOn} {p.reviewedAt ? formatDate(p.reviewedAt, locale) : "—"}
                {p.reference && ` · ${m.reference}: ${p.reference}`}
              </span>
              <span className="tabular font-semibold">{money(p.amountLkr, locale)}</span>
            </li>
          ))}
        </ul>

        <p className="tabular mt-4 flex justify-between border-t pt-4 text-lg font-extrabold">
          <span>{m.total}</span>
          <span>{money(total, locale)}</span>
        </p>
        <p className="text-muted-foreground mt-6 text-xs">{m.note}</p>
      </article>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
