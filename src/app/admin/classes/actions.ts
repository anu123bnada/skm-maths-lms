"use server";

import { redirect } from "next/navigation";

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
import { parseClass, parseSchedule, parseVenue } from "@/lib/admin/validation";

// ------------------------------------------------------------------ classes

export async function saveClass(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const id = values.id || null;
  if (id && !isUuid(id)) return INVALID;

  const parsed = parseClass(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  if (id) {
    const { data, error } = await ctx.supabase
      .from("classes")
      .update(parsed.data)
      .eq("id", id)
      .select("id");
    if (error) return dbFailure(error, values);
    if (!data?.length) return NOT_CHANGED;
    refreshContent();
    return { status: "success", message: "Class saved." };
  }

  const { data, error } = await ctx.supabase
    .from("classes")
    .insert(parsed.data)
    .select("id")
    .single();
  if (error || !data) return dbFailure(error, values);
  refreshContent();
  redirect(`/admin/classes/${data.id}?created=1`);
}

export async function deleteClass(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const id = formValues(formData).id;
  if (!isUuid(id)) return INVALID;

  // Enrolments and invoices reference classes with ON DELETE RESTRICT, so a
  // class that has been used cannot be deleted; the error tells staff to archive it.
  const { data, error } = await ctx.supabase.from("classes").delete().eq("id", id).select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  redirect("/admin/classes");
}

// ---------------------------------------------------------------- schedules

export async function addSchedule(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseSchedule(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const { error } = await ctx.supabase.from("class_schedules").insert(parsed.data);
  if (error) return dbFailure(error, values);
  refreshContent();
  return { status: "success", message: "Session added." };
}

export async function deleteSchedule(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const id = formValues(formData).id;
  if (!isUuid(id)) return INVALID;

  const { data, error } = await ctx.supabase
    .from("class_schedules")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return { status: "success", message: "Removed." };
}

// ------------------------------------------------------------------- venues

export async function addVenue(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const parsed = parseVenue(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  const { error } = await ctx.supabase.from("venues").insert(parsed.data);
  if (error) return dbFailure(error, values);
  refreshContent();
  return { status: "success", message: "Venue added." };
}

export async function setVenueActive(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  if (!isUuid(values.id) || !["true", "false"].includes(values.active ?? "")) return INVALID;

  const { data, error } = await ctx.supabase
    .from("venues")
    .update({ is_active: values.active === "true" })
    .eq("id", values.id)
    .select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return { status: "success", message: values.active === "true" ? "Activated." : "Deactivated." };
}
