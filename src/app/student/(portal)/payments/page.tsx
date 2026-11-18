import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, Field, SubmitButton } from "@/components/admin/form";
import { EmptyNote, Panel } from "@/components/admin/ui";
import { InvoiceBadge, money, monthLabel, PaymentBadge } from "@/components/billing/badges";
import { formatDate } from "@/components/student/ui";
import { getI18n } from "@/i18n/server";
import { invoiceReference } from "@/lib/billing/bank";
import { getBankDetails, listMyInvoices, type InvoiceRecord } from "@/lib/billing/data";
import { pick } from "@/lib/public-content";
import { requireStudent } from "@/lib/student/session";

import { submitPaymentSlip } from "./actions";

export const metadata: Metadata = { title: "Payments" };

const isOpen = (i: InvoiceRecord) => i.status === "unpaid" || i.status === "pending_review";

export default async function StudentPaymentsPage() {
  const [{ student }, { locale, t }] = await Promise.all([requireStudent(), getI18n()]);
  const m = t.payments.student;
  const invoices = await listMyInvoices(student.id);
  const open = invoices.filter(isOpen);
  const bank = open.length > 0 ? await getBankDetails() : null;
  const outstandingTotal = open.reduce((sum, i) => sum + i.remainingLkr, 0);
  const history = invoices
    .flatMap((i) => i.payments.map((p) => ({ ...p, invoice: i })))
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-title font-extrabold">{m.title}</h1>
        <p className="text-muted-foreground mt-2 max-w-2xl">{m.lead}</p>
        <p className="tabular mt-4 text-lg font-bold">
          {open.length > 0
            ? `${m.outstanding}: ${money(outstandingTotal, locale)}`
            : invoices.length > 0
              ? m.allClear
              : null}
        </p>
      </header>

      {open.length > 0 && (
        <Panel title={m.howTitle}>
          <ol className="text-muted-foreground list-decimal space-y-1.5 pl-5 text-sm">
            {m.howSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <h3 className="mt-5 font-semibold">{m.bankTitle}</h3>
          {bank ? (
            <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              <Row label={m.bank} value={bank.bank} />
              <Row label={m.branch} value={bank.branch} />
              <Row label={m.accountName} value={bank.accountName} />
              <Row label={m.accountNo} value={bank.accountNo} mono />
            </dl>
          ) : (
            <p className="bg-warning/15 text-warning mt-2 rounded-xl px-4 py-3 text-sm font-medium">
              {m.bankNotReady}
            </p>
          )}
        </Panel>
      )}

      <section aria-labelledby="invoices-h">
        <h2 id="invoices-h" className="text-lg font-bold">
          {m.invoicesTitle}
        </h2>
        {invoices.length === 0 ? (
          <div className="mt-4">
            <EmptyNote>{m.noInvoices}</EmptyNote>
          </div>
        ) : (
          <ul className="mt-4 space-y-4">
            {invoices.map((invoice) => {
              const title = invoice.classTitle ? pick(locale, invoice.classTitle) : "—";
              const waiting = invoice.payments.some((p) => p.status === "pending");
              const canPay =
                isOpen(invoice) && !waiting && invoice.remainingLkr > 0 && Boolean(bank);
              return (
                <li key={invoice.id}>
                  <Panel>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-bold">
                          {monthLabel(invoice.billingMonth, locale)} · {title}
                        </p>
                        <p className="text-muted-foreground tabular text-sm">
                          {m.invoiceNo} {invoiceReference(invoice.invoiceNo)}
                          {invoice.dueOn && ` · ${m.due} ${formatDate(invoice.dueOn, locale)}`}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="tabular text-lg font-extrabold">
                          {money(invoice.amountLkr, locale)}
                        </p>
                        <InvoiceBadge status={invoice.status} t={t} />
                      </div>
                    </div>

                    {invoice.status === "waived" && (
                      <p className="text-muted-foreground mt-3 text-sm">{m.waivedNote}</p>
                    )}
                    {invoice.status === "paid" && (
                      <p className="text-success mt-3 text-sm font-medium">
                        {m.paidNote}{" "}
                        <Link
                          href={`/student/payments/${invoice.id}/receipt`}
                          className="text-primary font-semibold hover:underline"
                        >
                          {m.receiptLink}
                        </Link>
                      </p>
                    )}
                    {waiting && (
                      <p className="bg-warning/15 text-warning mt-3 rounded-xl px-4 py-3 text-sm font-medium">
                        {m.waiting}
                      </p>
                    )}

                    {canPay && (
                      <div className="mt-5 border-t pt-5">
                        <h3 className="font-semibold">{m.payTitle}</h3>
                        <p className="text-muted-foreground tabular mt-1 text-sm">
                          {m.referenceTitle}:{" "}
                          <strong className="text-foreground">
                            {invoiceReference(invoice.invoiceNo)}
                          </strong>
                        </p>
                        <ActionForm action={submitPaymentSlip} className="mt-4">
                          <input type="hidden" name="invoice_id" value={invoice.id} />
                          <div className="grid gap-5 sm:grid-cols-2">
                            <Field
                              name="amount"
                              label={m.amountLabel}
                              hint={m.amountHint}
                              required
                              inputMode="decimal"
                              defaultValue={String(invoice.remainingLkr)}
                            />
                            <Field
                              name="reference"
                              label={m.referenceLabel}
                              hint={m.referenceHint}
                              maxLength={60}
                            />
                          </div>
                          <Field
                            name="slip"
                            label={m.slipLabel}
                            hint={m.slipHint}
                            type="file"
                            required
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                          />
                          <SubmitButton>{m.submit}</SubmitButton>
                        </ActionForm>
                      </div>
                    )}
                  </Panel>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="history-h">
        <h2 id="history-h" className="text-lg font-bold">
          {m.historyTitle}
        </h2>
        {history.length === 0 ? (
          <div className="mt-4">
            <EmptyNote>{m.noHistory}</EmptyNote>
          </div>
        ) : (
          <ul className="mt-4 divide-y rounded-2xl border">
            {history.map((p) => (
              <li key={p.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="tabular font-semibold">
                    {money(p.amountLkr, locale)} · {monthLabel(p.invoice.billingMonth, locale)}
                  </p>
                  <PaymentBadge status={p.status} t={t} />
                </div>
                <p className="text-muted-foreground tabular mt-0.5 text-sm">
                  {m.submittedOn} {formatDate(p.submittedAt, locale)}
                  {p.reviewedAt && ` · ${m.reviewedOn} ${formatDate(p.reviewedAt, locale)}`}
                  {p.reference && ` · ${p.reference}`}
                </p>
                {p.status === "rejected" && p.reviewNote && (
                  <p className="text-destructive mt-1 text-sm">
                    {m.reason}: {p.reviewNote}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 border-b py-1.5 sm:block sm:border-0 sm:py-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={mono ? "tabular font-semibold" : "font-semibold"}>{value}</dd>
    </div>
  );
}
