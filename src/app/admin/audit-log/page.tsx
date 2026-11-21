import { adminTr } from "@/lib/admin/tr";
import type { Metadata } from "next";

import { Pagination } from "@/components/admin/pagination";
import { AdminHeader, EmptyNote, Panel, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { AUDIT_ACTIONS, AUDIT_PAGE_SIZE, parseAuditFilters } from "@/lib/admin/teaching";
import { searchAuditLog } from "@/lib/admin/teaching-data";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Audit log" };

const control =
  "bg-background border-input focus-visible:border-primary w-full rounded-xl border px-3.5 py-2.5 text-[0.9375rem]";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Asia/Colombo",
});

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tr = await adminTr();
  await requireAdmin();
  const filters = parseAuditFilters(await searchParams);
  const { rows, total, tables } = await searchAuditLog(filters);

  return (
    <div>
      <AdminHeader
        title="Audit log"
        description="A read-only record of changes to money, results, enrolments, students and settings. It lists which fields changed, not their values, because values can be personal data."
      />

      <Panel>
        <form method="get" className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
          <div>
            <label htmlFor="table" className="text-sm font-semibold">
              {tr("Table")}
            </label>
            <select
              id="table"
              name="table"
              defaultValue={filters.table}
              className={`${control} mt-1.5`}
            >
              <option value="">{tr("All tables")}</option>
              {tables.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="action" className="text-sm font-semibold">
              {tr("Action")}
            </label>
            <select
              id="action"
              name="action"
              defaultValue={filters.action}
              className={`${control} mt-1.5`}
            >
              <option value="">{tr("Any")}</option>
              {AUDIT_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="outline">
            {tr("Filter")}
          </Button>
        </form>
      </Panel>

      <Panel className="mt-6" title={`${total} entries`}>
        {rows.length === 0 ? (
          <EmptyNote>{tr("No entries match.")}</EmptyNote>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => (
              <li key={row.id} className="py-3">
                <p className="text-sm">
                  <StatusBadge status="archived" label={row.action} />{" "}
                  <span className="font-semibold">{row.table}</span>
                  {row.recordId && (
                    <span className="text-muted-foreground break-all"> · {row.recordId}</span>
                  )}
                </p>
                <p className="text-muted-foreground mt-1 text-sm">
                  {row.actor ?? "System"} · {dateFormat.format(new Date(row.createdAt))}
                  {row.changed.length > 0 && ` · changed: ${row.changed.join(", ")}`}
                </p>
              </li>
            ))}
          </ul>
        )}
        <Pagination
          basePath="/admin/audit-log"
          params={{ table: filters.table, action: filters.action, actor: filters.actor }}
          page={filters.page}
          pageSize={AUDIT_PAGE_SIZE}
          total={total}
        />
      </Panel>
    </div>
  );
}
