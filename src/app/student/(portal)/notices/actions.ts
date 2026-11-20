"use server";

import { revalidatePath } from "next/cache";

import { getDictionary } from "@/i18n/dictionaries";
import { getLocale } from "@/i18n/server";
import { isUuid, type FormState } from "@/lib/admin/form";
import { getSessionProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * Marks one of the caller's notifications as read. Server actions are public
 * endpoints, so the caller is checked again here; RLS and the column guard
 * (only read_at may change) also stop anyone touching another user's rows.
 */
export async function markNotificationRead(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const t = getDictionary(await getLocale()).studentLms.notices;
  const profile = await getSessionProfile();
  if (!profile || profile.role !== "student") return { status: "error", message: t.errors.server };

  const id = formData.get("id");
  if (!isUuid(id)) return { status: "error", message: t.errors.server };

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", profile.id)
    .is("read_at", null);

  if (error) {
    console.error("[student] could not mark notification read", error);
    return { status: "error", message: t.errors.server };
  }

  revalidatePath("/student/notices");
  revalidatePath("/student");
  return { status: "success", message: t.marked };
}

export async function markAllNotificationsRead(): Promise<FormState> {
  const t = getDictionary(await getLocale()).studentLms.notices;
  const profile = await getSessionProfile();
  if (!profile || profile.role !== "student") return { status: "error", message: t.errors.server };

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", profile.id)
    .is("read_at", null);

  if (error) {
    console.error("[student] could not mark notifications read", error);
    return { status: "error", message: t.errors.server };
  }

  revalidatePath("/student/notices");
  revalidatePath("/student");
  return { status: "success", message: t.allRead };
}
