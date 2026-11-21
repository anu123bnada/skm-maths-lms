import {
  BadgeCheck,
  CalendarCheck,
  ClipboardList,
  GraduationCap,
  Mail,
  Receipt,
  School,
  UserPlus,
  Users,
  WalletCards,
  FileBarChart,
  CircleCheck,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { CountUp } from "@/components/admin/count-up";
import { AdminHeader, EmptyNote, Panel } from "@/components/admin/ui";
import { getI18n } from "@/i18n/server";
import { fill } from "@/i18n/modules/teacher-admin";
import { getMonthFinance } from "@/lib/admin/finance";
import {
  getDashboardMetrics,
  getGradeDistribution,
  getSetupChecklist,
} from "@/lib/admin/teaching-data";
import { requirePortal } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.teacherAdmin.dashboard.metaTitle };
}

export default async function AdminDashboardPage() {
  const profile = await requirePortal("admin");
  const [{ locale, t }, m, checklist, finance, grades] = await Promise.all([
    getI18n(),
    getDashboardMetrics(),
    getSetupChecklist(),
    getMonthFinance(),
    getGradeDistribution(),
  ]);
  const d = t.teacherAdmin.dashboard;
  const tag = locale === "si" ? "si-LK" : "en-GB";
  const money = (value: number) =>
    `${d.currency} ${new Intl.NumberFormat(tag, { maximumFractionDigits: 2 }).format(value)}`;
  const monthLabel = new Intl.DateTimeFormat(tag, { month: "long", year: "numeric" });
  const dateFormat = new Intl.DateTimeFormat(tag, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Colombo",
  });

  const gradeTotal = grades.reduce((sum, g) => sum + g.students, 0);
  const gradeMax = Math.max(1, ...grades.map((g) => g.students));
  const missing = checklist.filter((c) => !c.done);
  const done = checklist.length - missing.length;

  // Items that need a person to act come first; a count of zero is a good thing.
  const attention: Kpi[] = [
    {
      label: d.attention.pendingStudents,
      value: m.pendingStudents,
      href: "/admin/students?status=pending",
      icon: UserPlus,
    },
    {
      label: d.attention.enrollments,
      value: m.pendingEnrollments,
      href: "/admin/enrollments",
      icon: ClipboardList,
    },
    {
      label: d.attention.payments,
      value: m.paymentsToVerify,
      href: "/admin/payments",
      icon: BadgeCheck,
    },
    { label: d.attention.messages, value: m.newMessages, href: "/admin/messages", icon: Mail },
    {
      label: d.attention.results,
      value: m.unpublishedResults,
      href: "/admin/results",
      icon: FileBarChart,
    },
  ];
  const figures: Kpi[] = [
    {
      label: d.glance.students,
      value: m.activeStudents,
      href: "/admin/students?status=active",
      icon: Users,
    },
    {
      label: d.glance.enrollments,
      value: m.activeEnrollments,
      href: "/admin/enrollments",
      icon: GraduationCap,
    },
    { label: d.glance.classes, value: m.publishedClasses, href: "/admin/classes", icon: School },
    { label: d.glance.invoices, value: m.invoicesUnpaid, href: "/admin/payments", icon: Receipt },
    {
      label: d.glance.attendance,
      value: m.attendanceToday,
      href: "/admin/attendance",
      icon: CalendarCheck,
    },
  ];

  return (
    <div className="space-y-6">
      <AdminHeader
        title={`${d.welcome}${profile.fullName ? `, ${profile.fullName}` : ""}`}
        description={d.lead}
      />

      {missing.length > 0 && (
        <Panel
          title={d.setupTitle}
          description={fill(d.setupProgress, { done, total: checklist.length })}
        >
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={checklist.length}
            aria-valuenow={done}
            aria-label={d.setupTitle}
            className="bg-muted mb-4 h-2 overflow-hidden rounded-full"
          >
            <div
              className="adm-bar bg-primary h-full rounded-full"
              style={{ width: `${Math.round((done / checklist.length) * 100)}%` }}
            />
          </div>
          <ul className="divide-y">
            {missing.map((c) => {
              const item = d.setupItems[c.key];
              return (
                <li key={c.key} className="py-2.5 text-sm">
                  <Link href={c.href} className="font-semibold hover:underline">
                    {item.label}
                  </Link>
                  <span className="text-muted-foreground"> · {item.hint}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      <Panel title={d.attentionTitle}>
        <KpiGrid items={attention} highlight />
      </Panel>

      <Panel
        title={d.feesTitle}
        description={fill(d.feesLead, {
          month: monthLabel.format(new Date(`${finance.month}T00:00:00`)),
        })}
      >
        {!finance.ok ? (
          <p role="alert" className="text-destructive text-sm">
            {d.feesFailed}
          </p>
        ) : finance.data.invoices === 0 ? (
          <EmptyNote>{d.feesEmpty}</EmptyNote>
        ) : (
          <>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: d.billed,
                  value: money(finance.data.billedLkr),
                  note: fill(d.billedNote, { n: finance.data.invoices }),
                  href: "/admin/payments",
                  icon: WalletCards,
                },
                {
                  label: d.collected,
                  value: money(finance.data.collectedLkr),
                  note:
                    finance.data.collectedPercent === null
                      ? "—"
                      : fill(d.collectedNote, { p: finance.data.collectedPercent }),
                  href: "/admin/payments?status=verified&inv=paid",
                  icon: CircleCheck,
                },
                {
                  label: d.outstanding,
                  value: money(finance.data.outstandingLkr),
                  note: d.outstandingNote,
                  href: "/admin/payments?inv=unpaid",
                  icon: Receipt,
                },
                {
                  label: d.waived,
                  value: money(finance.data.waivedLkr),
                  note: d.waivedNote,
                  href: "/admin/payments?inv=waived",
                  icon: BadgeCheck,
                },
              ].map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="bg-card hover:border-primary/50 flex h-full gap-3 rounded-xl border p-4 transition-colors"
                  >
                    <IconBadge icon={item.icon} />
                    <span className="min-w-0">
                      <span className="tabular block text-xl font-extrabold break-words">
                        {item.value}
                      </span>
                      <span className="block text-sm font-semibold">{item.label}</span>
                      <span className="text-muted-foreground block text-xs">{item.note}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {finance.data.collectedPercent !== null && (
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={finance.data.collectedPercent}
                aria-label={d.collectedBar}
                className="bg-muted mt-4 h-2 overflow-hidden rounded-full"
              >
                <div
                  className="adm-bar bg-primary h-full rounded-full"
                  style={{ width: `${finance.data.collectedPercent}%` }}
                />
              </div>
            )}
          </>
        )}
      </Panel>

      <Panel title={d.gradeTitle} description={d.gradeLead}>
        {gradeTotal === 0 ? (
          <EmptyNote>{d.gradeEmpty}</EmptyNote>
        ) : (
          <ul className="space-y-3">
            {grades.map((g) => (
              <li key={g.level} className="flex items-center gap-3 text-sm">
                <span className="w-24 shrink-0 font-semibold">
                  {fill(d.gradeLabel, { n: g.level })}
                </span>
                <span className="bg-muted h-2.5 min-w-0 flex-1 overflow-hidden rounded-full">
                  <span
                    className="adm-bar from-royal to-sky block h-full rounded-full bg-gradient-to-r"
                    style={{ width: `${Math.round((g.students / gradeMax) * 100)}%` }}
                  />
                </span>
                <span className="tabular w-8 shrink-0 text-right font-bold">{g.students}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={d.glanceTitle}>
        <KpiGrid items={figures} />
      </Panel>

      <Panel title={d.liveTitle}>
        {m.upcomingLive.length === 0 ? (
          <EmptyNote>{d.liveEmpty}</EmptyNote>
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

type Kpi = { label: string; value: number; href: string; icon: LucideIcon };

function IconBadge({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="bg-secondary text-primary grid size-10 shrink-0 place-items-center rounded-xl">
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

function KpiGrid({ items, highlight = false }: { items: Kpi[]; highlight?: boolean }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item, i) => (
        <li key={item.label} className="animate-fade-up" style={{ animationDelay: `${i * 60}ms` }}>
          <Link
            href={item.href}
            className={cn(
              "adm-glow bg-card hover:border-primary/50 flex h-full items-center gap-3 rounded-2xl border p-4 transition-all hover:-translate-y-0.5 hover:shadow-md",
              highlight && item.value > 0 && "border-primary/40 bg-primary/5",
            )}
          >
            <IconBadge icon={item.icon} />
            <span className="min-w-0">
              <span className="tabular block text-2xl leading-none font-extrabold">
                <CountUp value={item.value} />
              </span>
              <span className="text-muted-foreground mt-1 block text-sm">{item.label}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
