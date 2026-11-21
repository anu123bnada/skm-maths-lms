import type { Metadata } from "next";
import Link from "next/link";

import { AdminHeader, EmptyNote, Panel } from "@/components/admin/ui";
import { getMonthFinance } from "@/lib/admin/finance";
import {
  getDashboardMetrics,
  getPendingApprovals,
  getSetupChecklist,
} from "@/lib/admin/teaching-data";
import { adminTr } from "@/lib/admin/tr";
import { requirePortal } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Overview" };

const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
const lkrFormat = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 2 });
const rs = (value: number) => `Rs. ${lkrFormat.format(value)}`;

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Colombo",
});

export default async function AdminDashboardPage() {
  const tr = await adminTr();
  const profile = await requirePortal("admin");
  const [m, checklist, finance, pending] = await Promise.all([
    getDashboardMetrics(),
    getSetupChecklist(),
    getMonthFinance(),
    getPendingApprovals(),
  ]);
  const missing = checklist.filter((c) => !c.done);

  // Items that need a person to act come first; a count of zero is a good thing.
  const attention = [
    {
      label: "Pending registrations",
      value: m.pendingStudents,
      href: "/admin/students?status=pending",
    },
    { label: "Enrolment requests", value: m.pendingEnrollments, href: "/admin/enrollments" },
    { label: "Payments to verify", value: m.paymentsToVerify, href: "/admin/payments" },
    { label: "New messages", value: m.newMessages, href: "/admin/messages" },
    { label: "Results not published", value: m.unpublishedResults, href: "/admin/results" },
  ];
  const figures = [
    { label: "Active students", value: m.activeStudents, href: "/admin/students?status=active" },
    { label: "Active enrolments", value: m.activeEnrollments, href: "/admin/enrollments" },
    { label: "Published classes", value: m.publishedClasses, href: "/admin/classes" },
    { label: "Unpaid or in-review invoices", value: m.invoicesUnpaid, href: "/admin/payments" },
    { label: "Attendance marked today", value: m.attendanceToday, href: "/admin/attendance" },
  ];

  return (
    <div className="space-y-6">
      <AdminHeader
        title={`Welcome${profile.fullName ? `, ${profile.fullName}` : ""}`}
        description="What needs attention today, and a summary of the school."
      />

      {missing.length > 0 && (
        <Panel
          title="Finish setting up"
          description={`${missing.length} of ${checklist.length} items still need real information. Nothing is filled in for you.`}
        >
          <ul className="divide-y">
            {missing.map((c) => (
              <li key={c.label} className="py-2.5 text-sm">
                <Link href={c.href} className="font-semibold hover:underline">
                  {tr(c.label)}
                </Link>
                <span className="text-muted-foreground"> · {tr(c.hint)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {(pending.students.length > 0 || pending.enrollments.length > 0) && (
        <Panel
          title="Waiting for your approval"
          description="Oldest first. Showing up to five of each; the full lists are one click away."
        >
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-bold">
                Registrations{" "}
                <Link
                  href="/admin/students?status=pending"
                  className="text-primary font-normal hover:underline"
                >
                  ({tr("all")} {m.pendingStudents})
                </Link>
              </h3>
              <ul className="mt-2 divide-y text-sm">
                {pending.students.map((st) => (
                  <li key={st.id} className="py-2">
                    <Link
                      href={`/admin/students/${st.id}`}
                      className="font-semibold hover:underline"
                    >
                      {st.name}
                    </Link>
                    <span className="text-muted-foreground">
                      {st.grade ? ` · ${tr("Grade")} ${st.grade}` : ""} ·{" "}
                      {dateFormat.format(new Date(st.createdAt))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-bold">
                Class requests{" "}
                <Link
                  href="/admin/enrollments"
                  className="text-primary font-normal hover:underline"
                >
                  ({tr("all")} {m.pendingEnrollments})
                </Link>
              </h3>
              <ul className="mt-2 divide-y text-sm">
                {pending.enrollments.map((en) => (
                  <li key={en.id} className="py-2">
                    <Link
                      href={`/admin/students/${en.studentId}`}
                      className="font-semibold hover:underline"
                    >
                      {en.student}
                    </Link>
                    <span className="text-muted-foreground">
                      {" "}
                      → {en.className} · {dateFormat.format(new Date(en.createdAt))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Panel>
      )}

      <Panel title="Needs attention">
        <Grid items={attention} highlight tr={tr} />
      </Panel>
      <Panel
        title="This month's fees"
        description={`Invoices for ${monthLabel.format(new Date(`${finance.month}T00:00:00`))}. Billed excludes waived and void invoices; collected counts verified payments only.`}
      >
        {!finance.ok ? (
          <p role="alert" className="text-destructive text-sm">
            Could not load this month&rsquo;s figures. Reload the page.
          </p>
        ) : finance.data.invoices === 0 ? (
          <EmptyNote>
            {tr("No invoices issued for this month yet. Issue them in Payments.")}
          </EmptyNote>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: "Billed",
                value: rs(finance.data.billedLkr),
                note: tr(`${finance.data.invoices} invoice(s)`),
                href: "/admin/payments",
              },
              {
                label: "Collected",
                value: rs(finance.data.collectedLkr),
                note:
                  finance.data.collectedPercent === null
                    ? "—"
                    : tr(`${finance.data.collectedPercent}% of billed`),
                href: "/admin/payments?status=verified&inv=paid",
              },
              {
                label: "Outstanding",
                value: rs(finance.data.outstandingLkr),
                note: "Unpaid and in-review, less verified",
                href: "/admin/payments?inv=unpaid",
              },
              {
                label: "Waived",
                value: rs(finance.data.waivedLkr),
                note: "Not counted as billed",
                href: "/admin/payments?inv=waived",
              },
            ].map((item) => (
              <li key={item.label}>
                <Link href={item.href} className="hover:border-primary block rounded-xl border p-4">
                  <p className="tabular text-2xl font-extrabold">{item.value}</p>
                  <p className="mt-1 text-sm font-semibold">{tr(item.label)}</p>
                  <p className="text-muted-foreground text-xs">{tr(item.note)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="At a glance">
        <Grid items={figures} tr={tr} />
      </Panel>
      <Panel title="Upcoming live sessions">
        {m.upcomingLive.length === 0 ? (
          <EmptyNote>{tr("No live sessions scheduled.")}</EmptyNote>
        ) : (
          <ul className="divide-y">
            {m.upcomingLive.map((l) => (
              <li key={l.id} className="py-2.5 text-sm">
                <Link
                  href={`/admin/live-sessions?edit=${l.id}#form`}
                  className="font-semibold hover:underline"
                >
                  {l.title}
                </Link>
                <span className="text-muted-foreground">
                  {" "}
                  · {l.className} · {dateFormat.format(new Date(l.startsAt))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function Grid({
  items,
  highlight = false,
  tr,
}: {
  tr: (text: string) => string;
  items: { label: string; value: number; href: string }[];
  highlight?: boolean;
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <li key={item.label}>
          <Link
            href={item.href}
            className={
              highlight && item.value > 0
                ? "border-primary/40 bg-primary/5 hover:border-primary block rounded-xl border p-4"
                : "hover:border-primary block rounded-xl border p-4"
            }
          >
            <p className="tabular text-3xl font-extrabold">{item.value}</p>
            <p className="text-muted-foreground mt-1 text-sm">{tr(item.label)}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
