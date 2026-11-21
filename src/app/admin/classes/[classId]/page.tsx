import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionForm, Field, Select, SubmitButton } from "@/components/admin/form";
import {
  AdminHeader,
  DAY_LABEL,
  DAY_OPTIONS,
  EmptyNote,
  Pair,
  Panel,
  StatusBadge,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getClass, getClassFormOptions } from "@/lib/admin/data";
import { isUuid } from "@/lib/admin/form";
import { hasRole } from "@/lib/auth/roles";
import { adminTr } from "@/lib/admin/tr";
import { requirePortal } from "@/lib/auth/session";
import { formatLkr } from "@/lib/public-content";

import { addSchedule, deleteClass, deleteSchedule } from "../actions";
import { ClassForm } from "../class-form";

export const metadata: Metadata = { title: "Edit class" };

export default async function EditClassPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const tr = await adminTr();
  const [{ classId }, { created }] = await Promise.all([params, searchParams]);
  if (!isUuid(classId)) notFound();

  const [profile, item, options] = await Promise.all([
    requirePortal("admin"),
    getClass(classId),
    getClassFormOptions(),
  ]);
  if (!item) notFound();

  const { values, schedules, feePlans } = item;
  const gradeLevel = options.grades
    .find((g) => g.value === values.grade_id)
    ?.label.replace("Grade ", "");

  return (
    <div>
      <AdminHeader
        title={values.title_en || "Class"}
        description={`/${values.slug}`}
        back={{ href: "/admin/classes", label: "All classes" }}
        actions={
          values.status === "published" && gradeLevel ? (
            <Button asChild variant="outline" size="sm">
              <Link href={`/classes/${gradeLevel}`} target="_blank">
                {tr("View on website")} <ExternalLink aria-hidden />
              </Link>
            </Button>
          ) : (
            <StatusBadge status={values.status || "draft"} />
          )
        }
      />

      {created && (
        <p
          role="status"
          className="bg-success/10 text-success mb-6 rounded-xl px-4 py-3 text-sm font-medium"
        >
          Class created as {values.status}. Add its weekly sessions below, then publish it.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="Details">
          <ClassForm values={values} options={options} />
        </Panel>

        <div className="space-y-6">
          <Panel
            title="Weekly sessions"
            description="Shown on the timetable. Times are Sri Lanka time."
          >
            {schedules.length === 0 ? (
              <EmptyNote>
                {tr("No sessions yet. The website says “timetable to be announced”.")}
              </EmptyNote>
            ) : (
              <ul className="divide-y rounded-xl border">
                {schedules.map((sch) => (
                  <li
                    key={sch.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <p className="font-semibold">{DAY_LABEL[sch.day]}</p>
                      <p className="tabular text-muted-foreground text-sm">
                        {sch.startsAt} – {sch.endsAt}
                        {sch.noteEn && <span> · {sch.noteEn}</span>}
                      </p>
                    </div>
                    <ActionForm action={deleteSchedule} compact>
                      <input type="hidden" name="id" value={sch.id} />
                      <SubmitButton size="sm" variant="ghost" confirm="Remove this session?">
                        {tr("Remove")}
                      </SubmitButton>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 border-t pt-5">
              <h3 className="mb-4 text-sm font-bold">{tr("Add a session")}</h3>
              <ActionForm action={addSchedule}>
                <input type="hidden" name="class_id" value={classId} />
                <div className="grid gap-4 sm:grid-cols-3">
                  <Select
                    name="day_of_week"
                    label="Day"
                    required
                    options={DAY_OPTIONS}
                    defaultValue="6"
                  />
                  <Field name="starts_at" label="Starts" type="time" required />
                  <Field name="ends_at" label="Ends" type="time" required />
                </div>
                <Pair>
                  <Field
                    name="note_en"
                    label="Note (English)"
                    maxLength={200}
                    hint="Optional, e.g. Group A"
                  />
                  <Field name="note_si" label="Note (Sinhala)" lang="si" maxLength={200} />
                </Pair>
                <SubmitButton>{tr("Add session")}</SubmitButton>
              </ActionForm>
            </div>
          </Panel>

          <Panel title="Fees">
            {feePlans.length === 0 ? (
              <EmptyNote>{tr("No fee plan. The website shows no fee for this class.")}</EmptyNote>
            ) : (
              <ul className="space-y-2 text-sm">
                {feePlans.map((plan) => (
                  <li key={plan.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {plan.name}:{" "}
                      <span className="tabular font-semibold">
                        {formatLkr(plan.monthlyFee, "en")}
                      </span>{" "}
                      / month
                    </span>
                    <StatusBadge status={plan.isActive ? "active" : "inactive"} />
                  </li>
                ))}
              </ul>
            )}
            {hasRole(profile.role, "admin") ? (
              <Link
                href="/admin/fee-plans"
                className="text-primary mt-4 inline-block text-sm font-semibold hover:underline"
              >
                {tr("Manage fee plans")}
              </Link>
            ) : (
              <p className="text-muted-foreground mt-4 text-xs">
                {tr("Only an admin can change fees.")}
              </p>
            )}
          </Panel>

          <Panel title="Delete class">
            <p className="text-muted-foreground mb-4 text-sm">
              Only possible while nobody is enrolled and no invoices exist. Otherwise set the status
              to Archived.
            </p>
            <ActionForm action={deleteClass} compact>
              <input type="hidden" name="id" value={classId} />
              <SubmitButton
                variant="destructive"
                size="sm"
                confirm="Delete this class and its timetable? This cannot be undone."
              >
                {tr("Delete class")}
              </SubmitButton>
            </ActionForm>
          </Panel>
        </div>
      </div>
    </div>
  );
}
