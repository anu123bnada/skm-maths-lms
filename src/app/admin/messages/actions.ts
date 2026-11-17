"use server";

import { formValues, isUuid, type FormState } from "@/lib/admin/form";
import {
  actionContext,
  dbFailure,
  DENIED,
  INVALID,
  NOT_CHANGED,
  refreshContent,
} from "@/lib/admin/guard";

export async function setMessageHandled(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  if (!isUuid(values.id) || !["true", "false"].includes(values.handled ?? "")) return INVALID;
  const handled = values.handled === "true";

  const { data, error } = await ctx.supabase
    .from("contact_messages")
    .update({ is_handled: handled, handled_by: handled ? ctx.profile.id : null })
    .eq("id", values.id)
    .select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return { status: "success", message: handled ? "Marked as handled." : "Marked as new." };
}
