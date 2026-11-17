import type { Metadata } from "next";
import Link from "next/link";

import { ActionForm, Checkbox, Field, Select, SubmitButton } from "@/components/admin/form";
import { AdminHeader, EmptyNote, Panel, StatusBadge } from "@/components/admin/ui";
import { listClassOptions, listFeePlans } from "@/lib/admin/data";
import { requireAdmin } from "@/lib/auth/session";
import { formatLkr } from "@/lib/public-content";

import { addFeePlan, deleteFeePlan, setFeePlanActive } from "./actions";

export const metadata: Metadata = { title: "Fee plans" };

export default async function FeePlansPage() {
  await requireAdmin();
  const [plans, classOptions] = await Promise.all([listFeePlans(), listClassOptions()]);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <AdminHeader
        title="Fee plans"
        description="The website shows the monthly fee from a class's active plan. Changing a plan does not change invoices that already exist."
      />

      <Panel title="Plans">
        {plans.length === 0 ? (
          <EmptyNote>No fee plans. Classes are shown on the website without a fee.</EmptyNote>
        ) : (
          <ul className="divide-y rounded-xl border">
            {plans.map((plan) => (
              <li
                key={plan.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold">
                    <Link
                      href={`/admin/classes/${plan.classId}`}
                      className="text-primary hover:underline"
                    >
                      {plan.classLabel || "Class"}
                    </Link>{" "}
                    · {plan.name} <StatusBadge status={plan.isActive ? "active" : "inactive"} />
                  </p>
                  <p className="tabular text-muted-foreground text-sm">
                    {formatLkr(plan.monthlyFee, "en")} / month
                    {plan.admissionFee > 0 &&
                      ` · admission ${formatLkr(plan.admissionFee, "en")}`}{" "}
                    · from {plan.validFrom}
                    {plan.validUntil && ` until ${plan.validUntil}`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ActionForm action={setFeePlanActive} compact>
                    <input type="hidden" name="id" value={plan.id} />
                    <input type="hidden" name="active" value={plan.isActive ? "false" : "true"} />
                    <SubmitButton size="sm" variant="outline">
                      {plan.isActive ? "Deactivate" : "Activate"}
                    </SubmitButton>
                  </ActionForm>
                  <ActionForm action={deleteFeePlan} compact>
                    <input type="hidden" name="id" value={plan.id} />
                    <SubmitButton
                      size="sm"
                      variant="ghost"
                      confirm="Delete this fee plan? Existing invoices keep their amounts."
                    >
                      Delete
                    </SubmitButton>
                  </ActionForm>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Add a fee plan" className="mt-6">
        {classOptions.length === 0 ? (
          <EmptyNote>Create a class first.</EmptyNote>
        ) : (
          <ActionForm action={addFeePlan}>
            <div className="grid gap-5 sm:grid-cols-2">
              <Select
                name="class_id"
                label="Class"
                required
                options={classOptions}
                placeholder="Choose…"
              />
              <Field
                name="name"
                label="Plan name"
                required
                maxLength={80}
                hint="e.g. Standard 2027"
              />
              <Field
                name="monthly_fee_lkr"
                label="Monthly fee (Rs.)"
                required
                inputMode="decimal"
              />
              <Field
                name="admission_fee_lkr"
                label="Admission fee (Rs.)"
                inputMode="decimal"
                hint="Optional."
              />
              <Field
                name="valid_from"
                label="Valid from"
                type="date"
                required
                defaultValue={today}
              />
              <Field name="valid_until" label="Valid until" type="date" hint="Optional." />
            </div>
            <Checkbox name="is_active" label="Active (shown on the website)" defaultChecked />
            <SubmitButton>Add fee plan</SubmitButton>
          </ActionForm>
        )}
      </Panel>
    </div>
  );
}
