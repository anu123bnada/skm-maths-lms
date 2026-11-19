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
import { parseAnnouncement } from "@/lib/admin/teaching";

export async function saveAnnouncement(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;

  const values = formValues(formData);
  const id = values.id || null;
  if (id && !isUuid(id)) return INVALID;
  const parsed = parseAnnouncement(values);
  if (!parsed.ok) return invalidFields(parsed.errors, values);

  if (id) {
    const { data, error } = await ctx.supabase
      .from("announcements")
      .update(parsed.data)
      .eq("id", id)
      .select("id");
    if (error) return dbFailure(error, values);
    if (!data?.length) return NOT_CHANGED;
    refreshContent();
    return { status: "success", message: "Announcement saved." };
  }

  const { error } = await ctx.supabase
    .from("announcements")
    .insert({ ...parsed.data, created_by: ctx.profile.id });
  if (error) return dbFailure(error, values);
  refreshContent();
  redirect("/admin/announcements?saved=1");
}

export async function setAnnouncementPinned(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;
  const v = formValues(formData);
  if (!isUuid(v.id) || !["true", "false"].includes(v.pinned ?? "")) return INVALID;
  const { data, error } = await ctx.supabase
    .from("announcements")
    .update({ is_pinned: v.pinned === "true" })
    .eq("id", v.id)
    .select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return { status: "success", message: v.pinned === "true" ? "Pinned." : "Unpinned." };
}

export async function deleteAnnouncement(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const ctx = await actionContext("staff");
  if (!ctx) return DENIED;
  const id = formValues(formData).id;
  if (!isUuid(id)) return INVALID;
  const { data, error } = await ctx.supabase
    .from("announcements")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return NOT_CHANGED;
  refreshContent();
  return { status: "success", message: "Announcement deleted." };
}
