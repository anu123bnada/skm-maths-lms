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
import { parseLiveSession } from "@/lib/admin/teaching";

export async function saveLiveSession(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const id = values.id || null;
  if (id && !isUuid(id)) return INVALID;
  const parsed = parseLiveSession(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);
  const input = parsed.data;

  // A recording must be a lesson of the same class.
  if (input.recording_lesson_id) {
    const { data } = await ctx.supabase
      .from("lessons")
      .select("id")
      .eq("id", input.recording_lesson_id)
      .eq("class_id", input.class_id);
    if (!data?.length) {
      return invalidFields({ recording_lesson_id: "Choose a lesson from the same class." }, values);
    }
  }

  if (id) {
    const { data, error } = await ctx.supabase
      .from("live_sessions")
      .update(input)
      .eq("id", id)
      .select("id");
    if (error) return dbFailure(error, values);
    if (!data?.length) return NOT_CHANGED;
    refreshContent();
    return { status: "success", message: "Live session saved." };
  }

  const { error } = await ctx.supabase.from("live_sessions").insert(input);
  if (error) return dbFailure(error, values);
  refreshContent();
  redirect("/admin/live-sessions?saved=1");
}

export async function deleteLiveSession(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;
  const id = formValues(formData).id;
  if (!isUuid(id)) return INVALID;
  const { data, error } = await ctx.supabase
    .from("live_sessions")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return { status: "success", message: "Live session deleted." };
}
