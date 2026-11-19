import type { Metadata } from "next";
import Link from "next/link";

import { AdminHeader, EmptyNote, Panel } from "@/components/admin/ui";
import { getDashboardMetrics, getSetupChecklist } from "@/lib/admin/teaching-data";
import { requirePortal } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Overview" };

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Colombo",
});

export default async function AdminDashboardPage() {
  const profile = await requirePortal("admin");
  const [m, checklist] = await Promise.all([getDashboardMetrics(), getSetupChecklist()]);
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
                  {c.label}
                </Link>
                <span className="text-muted-foreground"> · {c.hint}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Needs attention">
        <Grid items={attention} highlight />
      </Panel>
      <Panel title="At a glance">
        <Grid items={figures} />
      </Panel>
      <Panel title="Upcoming live sessions">
        {m.upcomingLive.length === 0 ? (
          <EmptyNote>No live sessions scheduled.</EmptyNote>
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
}: {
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
            <p className="text-muted-foreground mt-1 text-sm">{item.label}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
