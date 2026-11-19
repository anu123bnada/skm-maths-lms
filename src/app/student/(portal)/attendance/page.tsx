import type { Metadata } from "next";

import { Panel } from "@/components/admin/ui";
import { EmptyState, ProgressBar } from "@/components/student/parts";
import { formatDate } from "@/components/student/ui";
import { getI18n } from "@/i18n/server";
import { pick } from "@/lib/public-content";
import { listMyAttendance } from "@/lib/student/records";
import { requireStudent } from "@/lib/student/session";
import { summariseAttendance, type AttendanceStatus } from "@/lib/student/summary";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Attendance" };

const STATUS_STYLE: Record<AttendanceStatus, string> = {
  present: "bg-success/12 text-success",
  late: "bg-warning/15 text-warning",
  absent: "bg-destructive/10 text-destructive",
  excused: "bg-muted text-muted-foreground",
};

export default async function AttendancePage() {
  const [{ student }, { locale, t }] = await Promise.all([requireStudent(), getI18n()]);
  const a = t.studentLms.attendance;
  const rows = await listMyAttendance(student.id);
  const summary = summariseAttendance(rows);

  return (
    <div>
      <h1 className="text-title font-extrabold">{a.title}</h1>
      <p className="text-muted-foreground mt-2">{a.lead}</p>

      {rows.length === 0 ? (
        <EmptyState className="mt-8">{a.empty}</EmptyState>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.6fr]">
          <Panel title={a.rate}>
            <p className="tabular text-4xl font-extrabold">
              {summary.ratePercent === null ? a.noRate : `${summary.ratePercent}%`}
            </p>
            {summary.ratePercent !== null && (
              <ProgressBar percent={summary.ratePercent} label={a.rate} className="mt-3" />
            )}
            <p className="text-muted-foreground mt-3 text-xs">{a.rateNote}</p>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              {(["present", "late", "absent", "excused"] as const).map((status) => (
                <div key={status} className="rounded-xl border px-3 py-2">
                  <dt className="text-muted-foreground text-xs">{a.status[status]}</dt>
                  <dd className="tabular text-lg font-bold">{summary[status]}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel>
            <ul className="divide-y rounded-xl border">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">
                      {formatDate(row.sessionDate, locale)}
                    </span>
                    <span className="text-muted-foreground block break-words">
                      {pick(locale, row.className) || "—"}
                    </span>
                    {row.note && (
                      <span className="text-muted-foreground block text-xs break-words">
                        {a.note}: {row.note}
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
                      STATUS_STYLE[row.status],
                    )}
                  >
                    {a.status[row.status]}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </div>
  );
}
