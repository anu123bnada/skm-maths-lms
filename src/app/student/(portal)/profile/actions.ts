"use server";

import { revalidatePath } from "next/cache";

import { getDictionary } from "@/i18n/dictionaries";
import { getLocale } from "@/i18n/server";
import { formValues, type FormState } from "@/lib/admin/form";
import { getSessionProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { parseContactUpdate } from "@/lib/student/validation";

/**
 * A student edits only their own mobile, WhatsApp and primary guardian
 * mobile. The `update_my_contact` function runs under the student's own RLS
 * rights and the column guards, so grade, batch, status and consent cannot be
 * changed this way even by a crafted request. The profile phone change is
 * written to audit_logs by the existing profiles trigger.
 */
export async function updateContact(_state: FormState, formData: FormData): Promise<FormState> {
  const t = getDictionary(await getLocale()).studentLms.profile;

  // Server actions are public endpoints: check the caller again here.
  const profile = await getSessionProfile();
  if (!profile || profile.role !== "student") return { status: "error", message: t.errors.server };

  const values = formValues(formData);
  const parsed = parseContactUpdate(values);
  if (!parsed.ok) {
    const errors: Record<string, string> = {};
    for (const [field, code] of Object.entries(parsed.codes ?? {})) errors[field] = t.errors[code];
    return { status: "error", message: t.errors.form, errors, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_my_contact", {
    p_phone: parsed.data.phone,
    p_whatsapp: parsed.data.whatsapp ?? "",
    p_guardian_phone: parsed.data.guardian_phone,
  });

  if (error) {
    console.error("[student] could not update contact numbers", error);
    return { status: "error", message: t.errors.server, values };
  }

  revalidatePath("/student/profile");
  return { status: "success", message: t.saved };
}
