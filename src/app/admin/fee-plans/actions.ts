"use server";

import { formValues, isUuid, type FormState } from "@/lib/admin/form";
import {
  actionContext,
  dbFailure,
  DENIED,
  INVALID,
  invalidFields,
  NOT_CHANGED,
  refreshContent,
} from "@/lib/admin/guard";
import { parseFeePlan } from "@/lib/admin/validation";

// Fees are admin-only, matching the `fee_plans_admin_all` RLS policy.

export async function addFeePlan(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseFeePlan(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const { error } = await ctx.supabase.from("fee_plans").insert(parsed.data);
  if (error) return dbFailure(error, values);
  refreshContent();
  return { status: "success", message: "Fee plan added." };
}

export async function setFeePlanActive(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  if (!isUuid(values.id) || !["true", "false"].includes(values.active ?? "")) return INVALID;

  const { data, error } = await ctx.supabase
    .from("fee_plans")
    .update({ is_active: values.active === "true" })
    .eq("id", values.id)
    .select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return { status: "success", message: values.active === "true" ? "Activated." : "Deactivated." };
}

export async function deleteFeePlan(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;

  const id = formValues(formData).id;
  if (!isUuid(id)) return INVALID;

  // Invoices keep their amount; their link to the plan is set to null.
  const { data, error } = await ctx.supabase.from("fee_plans").delete().eq("id", id).select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return { status: "success", message: "Deleted." };
}
