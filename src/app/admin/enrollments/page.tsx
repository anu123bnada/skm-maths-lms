import { adminTr } from "@/lib/admin/tr";
import type { Metadata } from "next";
import Link from "next/link";

import { EnrollmentCard } from "@/components/admin/enrollment-card";
import { Pagination } from "@/components/admin/pagination";
import { AdminHeader, EmptyNote, Panel } from "@/components/admin/ui";
import { ENROLLMENT_PAGE_SIZE, listClassOptions, listEnrollments } from "@/lib/admin/data";
import { ENROLLMENT_STATUSES } from "@/lib/admin/enrollment";
import { isUuid } from "@/lib/admin/form";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Enrolments" };

const TABS = [
  { value: "pending", label: "Requests" },
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "cancelled", label: "Cancelled" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All" },
] as const;

export default async function EnrollmentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tr = await adminTr();
  const params = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const statusParam = first(params.status) || "pending";
  const status = (ENROLLMENT_STATUSES as readonly string[]).includes(statusParam)
    ? statusParam
    : null;
  const classId = isUuid(first(params.class)) ? first(params.class) : null;
  const pageRaw = Number(first(params.page));
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;

  const [{ rows, total }, classOptions] = await Promise.all([
    listEnrollments({ status, classId, page }),
    listClassOptions(),
  ]);
  const tab = status ?? "all";
  const link = (value: string) => {
    const search = new URLSearchParams({ status: value });
    if (classId) search.set("class", classId);
    return `/admin/enrollments?${search.toString()}`;
  };

  return (
    <div>
      <AdminHeader
        title="Enrolments"
        description="Approve or reject class requests, and manage active enrolments. An active enrolment only gives access to a month's lessons once that month's invoice is paid or waived."
      />

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <nav aria-label="Enrolment status" className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <Link
              key={t.value}
              href={link(t.value)}
              aria-current={tab === t.value ? "page" : undefined}
              className={cn(
                "rounded-full border px-4 py-2 text-sm font-semibold",
                tab === t.value
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card hover:bg-muted",
              )}
            >
              {tr(t.label)}
            </Link>
          ))}
        </nav>
        <form method="get" className="flex items-end gap-2">
          <input type="hidden" name="status" value={tab} />
          <div>
            <label htmlFor="class" className="text-sm font-semibold">
              {tr("Class")}
            </label>
            <select
              id="class"
              name="class"
              defaultValue={classId ?? ""}
              className="bg-background border-input mt-1.5 block w-full max-w-xs rounded-xl border px-3.5 py-2.5 text-sm"
            >
              <option value="">{tr("All classes")}</option>
              {classOptions.map((c) => (
                <option key={c.value} value={c.value}>
                  {tr(c.label)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="hover:bg-muted h-11 rounded-full border px-4 text-sm font-semibold"
          >
            {tr("Apply")}
          </button>
        </form>
      </div>

      <Panel>
        {rows.length === 0 ? (
          <EmptyNote>
            {tab === "pending" ? "No requests waiting for review." : "Nothing here."}
          </EmptyNote>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {rows.map((e) => (
              <EnrollmentCard key={e.id} enrollment={e} show="student" />
            ))}
          </div>
        )}
        <Pagination
          basePath="/admin/enrollments"
          params={{ status: tab, class: classId }}
          page={page}
          pageSize={ENROLLMENT_PAGE_SIZE}
          total={total}
        />
      </Panel>
    </div>
  );
}
