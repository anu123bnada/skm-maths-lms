import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, Field, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Panel } from "@/components/admin/ui";
import { InvoiceBadge, money, monthLabel, PaymentBadge } from "@/components/billing/badges";
import { formatDate } from "@/components/student/ui";
import { getI18n } from "@/i18n/server";
import { hasRole } from "@/lib/auth/roles";
import { requirePortal } from "@/lib/auth/session";
import { invoiceReference } from "@/lib/billing/bank";
import {
  getBankDetails,
  INVOICE_FILTERS,
  listAdminInvoices,
  listAdminPayments,
  PAYMENT_FILTERS,
  type InvoiceFilter,
  type PaymentFilter,
} from "@/lib/billing/data";
import { cn } from "@/lib/utils";

import {
  generateInvoices,
  reopenInvoice,
  rejectPayment,
  saveBankDetails,
  verifyPayment,
  waiveInvoice,
} from "./actions";

export const metadata: Metadata = { title: "Payments" };

type Search = Promise<{ status?: string; inv?: string }>;

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Search }) {
  const profile = await requirePortal("admin");
  const [{ locale, t }, params] = await Promise.all([getI18n(), searchParams]);
  const m = t.payments.admin;
  const isAdmin = hasRole(profile.role, "admin");

  const filter: PaymentFilter = PAYMENT_FILTERS.includes(params.status as PaymentFilter)
    ? (params.status as PaymentFilter)
    : "pending";
  const invFilter: InvoiceFilter = INVOICE_FILTERS.includes(params.inv as InvoiceFilter)
    ? (params.inv as InvoiceFilter)
    : "unpaid";
  const [payments, invoices, bank] = await Promise.all([
    listAdminPayments(filter),
    listAdminInvoices(invFilter),
    getBankDetails(),
  ]);

  const filterLabel: Record<PaymentFilter, string> = {
    pending: m.filterPending,
    verified: m.filterVerified,
    rejected: m.filterRejected,
    all: m.filterAll,
  };
  const invFilterLabel: Record<InvoiceFilter, string> = {
    unpaid: m.invoiceFilterOpen,
    waived: m.invoiceFilterWaived,
    paid: m.invoiceFilterPaid,
  };
  const thisMonth = new Date().toISOString().slice(0, 7);

  return (
    <div className="space-y-8">
      <AdminHeader title={m.title} description={m.lead} />

      <Panel title={m.queueTitle} description={m.checkHint}>
        <nav aria-label={m.queueTitle} className="mb-4 flex flex-wrap gap-2">
          {PAYMENT_FILTERS.map((f) => (
            <Link
              key={f}
              href={`/admin/payments?status=${f}&inv=${invFilter}`}
              aria-current={f === filter ? "page" : undefined}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-semibold",
                f === filter
                  ? "bg-primary text-primary-foreground border-primary"
                  : "hover:bg-muted",
              )}
            >
              {filterLabel[f]}
            </Link>
          ))}
        </nav>

        {payments.length === 0 ? (
          <EmptyNote>{m.queueEmpty}</EmptyNote>
        ) : (
          <ul className="space-y-4">
            {payments.map((p) => (
              <li key={p.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      <Link
                        href={`/admin/students/${p.studentId}`}
                        className="text-primary hover:underline"
                      >
                        {p.studentName}
                      </Link>{" "}
                      · {p.classTitle}
                    </p>
                    <p className="text-muted-foreground tabular text-sm">
                      {m.invoice} {invoiceReference(p.invoiceNo)} ·{" "}
                      {monthLabel(p.billingMonth, locale)} · {m.invoiceAmount}{" "}
                      {money(p.invoiceAmountLkr, locale)}
                    </p>
                    <p className="text-muted-foreground tabular text-sm">
                      {m.submitted} {formatDate(p.submittedAt, locale)}
                      {p.reference && ` · ${m.reference}: ${p.reference}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="tabular text-lg font-extrabold">{money(p.amountLkr, locale)}</p>
                    <PaymentBadge status={p.status} t={t} />
                  </div>
                </div>

                <div className="mt-3">
                  {p.slipUrl ? (
                    <a
                      href={p.slipUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary text-sm font-semibold hover:underline"
                    >
                      {m.viewSlip}
                    </a>
                  ) : (
                    <p className="text-destructive text-sm">{m.slipUnavailable}</p>
                  )}
                </div>

                {p.status === "pending" ? (
                  <div className="mt-4 flex flex-wrap items-start gap-4 border-t pt-4">
                    <ActionForm action={verifyPayment} compact>
                      <input type="hidden" name="id" value={p.id} />
                      <SubmitButton size="sm" confirm={m.verifyConfirm}>
                        {m.verify}
                      </SubmitButton>
                    </ActionForm>
                    <ActionForm action={rejectPayment} compact className="flex-1 sm:min-w-72">
                      <input type="hidden" name="id" value={p.id} />
                      <Field
                        name="note"
                        label={m.rejectNote}
                        required
                        maxLength={500}
                        className="w-full sm:w-72"
                      />
                      <SubmitButton size="sm" variant="outline">
                        {m.reject}
                      </SubmitButton>
                    </ActionForm>
                  </div>
                ) : (
                  p.reviewedAt && (
                    <p className="text-muted-foreground mt-3 border-t pt-3 text-sm">
                      {m.reviewedBy} {p.reviewedByName ?? "—"} · {formatDate(p.reviewedAt, locale)}
                      {p.reviewNote && ` · ${m.note}: ${p.reviewNote}`}
                    </p>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={m.generateTitle} description={m.generateLead}>
        <ActionForm action={generateInvoices}>
          <Field name="month" label={m.monthLabel} type="month" required defaultValue={thisMonth} />
          <SubmitButton>{m.generate}</SubmitButton>
        </ActionForm>
      </Panel>

      <Panel title={m.invoicesTitle}>
        <nav aria-label={m.invoicesTitle} className="mb-4 flex flex-wrap gap-2">
          {INVOICE_FILTERS.map((f) => (
            <Link
              key={f}
              href={`/admin/payments?status=${filter}&inv=${f}`}
              aria-current={f === invFilter ? "page" : undefined}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-semibold",
                f === invFilter
                  ? "bg-primary text-primary-foreground border-primary"
                  : "hover:bg-muted",
              )}
            >
              {invFilterLabel[f]}
            </Link>
          ))}
        </nav>

        {invoices.length === 0 ? (
          <EmptyNote>{m.invoicesEmpty}</EmptyNote>
        ) : (
          <ul className="divide-y rounded-xl border">
            {invoices.map((i) => (
              <li key={i.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {i.studentName} · {i.classTitle}
                    </p>
                    <p className="text-muted-foreground tabular text-sm">
                      {invoiceReference(i.invoiceNo)} · {monthLabel(i.billingMonth, locale)} ·{" "}
                      {money(i.amountLkr, locale)}
                      {i.note && ` · ${i.note}`}
                    </p>
                  </div>
                  <InvoiceBadge status={i.status} t={t} />
                </div>

                {isAdmin && i.status === "unpaid" && (
                  <ActionForm action={waiveInvoice} compact className="mt-3">
                    <input type="hidden" name="id" value={i.id} />
                    <Field
                      name="reason"
                      label={m.waiveReason}
                      required
                      minLength={5}
                      maxLength={300}
                      className="w-full sm:w-80"
                    />
                    <SubmitButton size="sm" variant="outline" confirm={m.waiveConfirm}>
                      {m.waive}
                    </SubmitButton>
                  </ActionForm>
                )}
                {isAdmin && i.status === "waived" && (
                  <ActionForm action={reopenInvoice} compact className="mt-3">
                    <input type="hidden" name="id" value={i.id} />
                    <Field
                      name="reason"
                      label={m.reopenReason}
                      required
                      minLength={5}
                      maxLength={300}
                      className="w-full sm:w-80"
                    />
                    <SubmitButton size="sm" variant="outline">
                      {m.reopen}
                    </SubmitButton>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        )}
        {!isAdmin && <p className="text-muted-foreground mt-3 text-sm">{m.adminOnly}</p>}
      </Panel>

      {isAdmin && (
        <Panel title={m.bankTitle} description={m.bankLead}>
          {!bank && <p className="text-destructive mb-4 text-sm font-medium">{m.bankMissing}</p>}
          <ActionForm action={saveBankDetails}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="bank" label={m.bankName} required defaultValue={bank?.bank} />
              <Field name="branch" label={m.bankBranch} required defaultValue={bank?.branch} />
              <Field
                name="account_name"
                label={m.bankAccountName}
                required
                defaultValue={bank?.accountName}
              />
              <Field
                name="account_no"
                label={m.bankAccountNo}
                required
                inputMode="numeric"
                defaultValue={bank?.accountNo}
              />
            </div>
            <SubmitButton className="mt-4">{m.bankSave}</SubmitButton>
          </ActionForm>
        </Panel>
      )}

      <Panel title={m.gatewayTitle}>
        <p className="text-muted-foreground text-sm">{m.gatewayBody}</p>
      </Panel>
    </div>
  );
}
