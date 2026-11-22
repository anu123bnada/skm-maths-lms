import { adminTr } from "@/lib/admin/tr";
import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Pagination } from "@/components/admin/pagination";
import { AdminHeader, EmptyNote, Panel, StatusBadge } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getStudentStatusCounts } from "@/lib/admin/teaching-data";
import { getClassFormOptions, searchStudents, STUDENT_PAGE_SIZE } from "@/lib/admin/data";
import { parseStudentFilters, STUDENT_STATUSES } from "@/lib/admin/validation";

export const metadata: Metadata = { title: "Students" };

const STATUS_BADGE: Record<string, string> = {
  pending: "new",
  active: "active",
  suspended: "draft",
  archived: "archived",
};

const controlClass =
  "bg-background border-input focus-visible:border-primary w-full rounded-xl border px-3.5 py-2.5 text-[0.9375rem]";

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const tr = await adminTr();
  const filters = parseStudentFilters(await searchParams);
  const [{ rows, total }, options, counts] = await Promise.all([
    searchStudents(filters),
    getClassFormOptions(),
    getStudentStatusCounts(),
  ]);
  const filtered = Boolean(filters.q || filters.grade || filters.year || filters.status);

  return (
    <div>
      <AdminHeader
        title="Students"
        description="Everyone who has completed registration. New registrations arrive as “pending” until staff activate them."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/admin/students/new">{tr("Add student")}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/admin/students/import">{tr("Import students")}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/admin/enrollments">{tr("Review enrolment requests")}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/admin/notifications">{tr("Notification history")}</Link>
            </Button>
          </div>
        }
      />

      {/* Class and enrolment-status views already exist on the Enrolments screen (paged,
          filterable by class); link straight to them instead of duplicating that search. */}
      <nav aria-label="Students by enrolment" className="mb-4 flex flex-wrap gap-2 text-sm">
        <span className="text-muted-foreground self-center">{tr("By enrolment:")}</span>
        {[
          { href: "/admin/enrollments?status=pending", label: "Waiting for approval" },
          { href: "/admin/enrollments?status=active", label: "Active (filter by class)" },
          { href: "/admin/enrollments?status=paused", label: "Paused" },
          { href: "/admin/enrollments?status=cancelled", label: "Cancelled" },
        ].map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="hover:border-primary rounded-full border px-3 py-1 font-medium"
          >
            {tr(l.label)}
          </Link>
        ))}
      </nav>

      <nav aria-label="Quick filters" className="mb-4 flex flex-wrap gap-2">
        {[
          { label: tr("All"), status: "" },
          ...STUDENT_STATUSES.map((st) => ({
            label: tr(st[0]!.toUpperCase() + st.slice(1)),
            status: st,
          })),
        ].map((chip) => {
          const active = (filters.status ?? "") === chip.status;
          const count = chip.status ? counts[chip.status] : undefined;
          return (
            <Link
              key={chip.label}
              href={chip.status ? `/admin/students?status=${chip.status}` : "/admin/students"}
              aria-current={active ? "true" : undefined}
              className={
                active
                  ? "bg-primary text-primary-foreground rounded-full px-3.5 py-1.5 text-sm font-semibold"
                  : "hover:bg-muted rounded-full border px-3.5 py-1.5 text-sm font-semibold"
              }
            >
              {chip.label}
              {count !== undefined && <span className="tabular ml-1.5 opacity-80">{count}</span>}
            </Link>
          );
        })}
      </nav>

      <Panel>
        {/* A plain GET form: filters live in the URL, so results can be bookmarked and shared. */}
        <form
          method="get"
          className="grid gap-3 md:grid-cols-[1fr_9rem_10rem_10rem_auto] md:items-end"
        >
          <div>
            <label htmlFor="q" className="text-sm font-semibold">
              {tr("Search")}
            </label>
            <input
              id="q"
              name="q"
              type="search"
              defaultValue={filters.q}
              placeholder="Name, email, phone or admission no."
              className={`${controlClass} mt-1.5`}
            />
          </div>
          <div>
            <label htmlFor="grade" className="text-sm font-semibold">
              {tr("Grade")}
            </label>
            <select
              id="grade"
              name="grade"
              defaultValue={filters.grade ?? ""}
              className={`${controlClass} mt-1.5`}
            >
              <option value="">{tr("All")}</option>
              {[6, 7, 8, 9, 10, 11].map((g) => (
                <option key={g} value={g}>
                  {tr("Grade")} {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="year" className="text-sm font-semibold">
              {tr("Batch")}
            </label>
            <select
              id="year"
              name="year"
              defaultValue={filters.year ?? ""}
              className={`${controlClass} mt-1.5`}
            >
              <option value="">{tr("All")}</option>
              {options.years.map((y) => (
                <option key={y.value} value={y.value}>
                  {tr(y.label)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="status" className="text-sm font-semibold">
              {tr("Status")}
            </label>
            <select
              id="status"
              name="status"
              defaultValue={filters.status ?? ""}
              className={`${controlClass} mt-1.5`}
            >
              <option value="">{tr("All")}</option>
              {STUDENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {tr(st[0]!.toUpperCase() + st.slice(1))}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <Button type="submit">
              <Search aria-hidden />
              {tr("Filter")}
            </Button>
            {filtered && (
              <Button asChild variant="ghost">
                <Link href="/admin/students">{tr("Clear")}</Link>
              </Button>
            )}
          </div>
        </form>
      </Panel>

      <Panel className="mt-6">
        {rows.length === 0 ? (
          <EmptyNote>
            {filtered ? "No students match these filters." : "No students have registered yet."}
          </EmptyNote>
        ) : (
          <>
            <ul className="divide-y md:hidden">
              {rows.map((st) => (
                <li key={st.id} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={`/admin/students/${st.id}`}
                      className="text-primary font-semibold hover:underline"
                    >
                      {st.fullName || tr("(no name)")}
                    </Link>
                    <StatusBadge status={STATUS_BADGE[st.status] ?? st.status} label={st.status} />
                  </div>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {st.gradeLevel ? `${tr("Grade")} ${st.gradeLevel}` : tr("No grade")}
                    {st.academicYear && ` · ${st.academicYear}`} ·{" "}
                    {tr(`${st.activeEnrollments} active`)}
                    {st.pendingEnrollments > 0 && ` · ${tr(`${st.pendingEnrollments} requested`)}`}
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-xs break-all">
                    {st.phone ?? st.email ?? tr("No contact")}
                  </p>
                </li>
              ))}
            </ul>
            <div className="-mx-5 hidden overflow-x-auto sm:-mx-6 md:block">
              <table className="w-full min-w-[46rem] text-left text-sm">
                <thead className="text-muted-foreground border-b text-xs">
                  <tr>
                    <th scope="col" className="px-5 py-2.5 font-semibold sm:px-6">
                      {tr("Student")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      {tr("Batch")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      {tr("Contact")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">
                      {tr("Classes")}
                    </th>
                    <th scope="col" className="px-5 py-2.5 font-semibold sm:px-6">
                      {tr("Status")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((st) => (
                    <tr key={st.id} className="hover:bg-muted/50">
                      <td className="px-5 py-3 sm:px-6">
                        <Link
                          href={`/admin/students/${st.id}`}
                          className="text-primary font-semibold hover:underline"
                        >
                          {st.fullName || tr("(no name)")}
                        </Link>
                        <span className="text-muted-foreground block text-xs">
                          {st.admissionNo ?? tr("No admission no.")}
                          {st.school && ` · ${st.school}`}
                        </span>
                      </td>
                      <td className="tabular px-3 py-3">
                        {st.gradeLevel ? `${tr("Grade")} ${st.gradeLevel}` : "—"}
                        {st.academicYear && (
                          <span className="text-muted-foreground block text-xs">
                            {st.academicYear}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span className="tabular">{st.phone ?? "—"}</span>
                        {st.email && (
                          <span className="text-muted-foreground block text-xs break-all">
                            {st.email}
                          </span>
                        )}
                      </td>
                      <td className="tabular px-3 py-3">
                        {tr(`${st.activeEnrollments} active`)}
                        {st.pendingEnrollments > 0 && (
                          <span className="text-warning block text-xs font-semibold">
                            {tr(`${st.pendingEnrollments} requested`)}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 sm:px-6">
                        <StatusBadge
                          status={STATUS_BADGE[st.status] ?? st.status}
                          label={st.status}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <Pagination
          basePath="/admin/students"
          params={{
            q: filters.q,
            grade: filters.grade,
            year: filters.year,
            status: filters.status,
          }}
          page={filters.page}
          pageSize={STUDENT_PAGE_SIZE}
          total={total}
        />
      </Panel>
    </div>
  );
}
