"use server";

import { redirect } from "next/navigation";

import { getDictionary } from "@/i18n/dictionaries";
import { getLocale } from "@/i18n/server";
import { formValues, type FormState } from "@/lib/admin/form";
import { getSessionProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { DISTRICTS, PRIVACY_VERSION } from "@/lib/student/validation";

const PHONE = /^\+?[0-9]{9,15}$/;

/**
 * A student whose record staff created, after claiming the login: record the privacy notice and
 * guardian-consent confirmation and a few optional details, once. Everything is also enforced in the
 * database function (own row only, claimed and not yet onboarded only).
 */
export async function completeClaimedProfile(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const t = getDictionary(await getLocale()).student.onboarding;
  const profile = await getSessionProfile();
  if (!profile || profile.role !== "student") return { status: "error", message: t.errors.server };

  const values = formValues(formData);
  const errors: Record<string, string> = {};
  const clean = (v: string | undefined) => (v ?? "").replace(/[\s-]/g, "");
  const phone = clean(values.phone);
  const whatsapp = clean(values.whatsapp);
  if (phone && !PHONE.test(phone)) errors.phone = t.errors.phone;
  if (whatsapp && !PHONE.test(whatsapp)) errors.whatsapp = t.errors.phone;
  const district = (values.district ?? "").trim();
  if (district && !DISTRICTS.some((d) => d.value === district)) errors.district = t.errors.choice;
  if (values.privacy_accepted !== "on" || values.guardian_consent !== "on") {
    errors.guardian_consent = t.errors.consent;
  }
  if (Object.keys(errors).length > 0) {
    return { status: "error", message: t.errors.form, errors, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_claimed_profile", {
    p_phone: phone,
    p_whatsapp: whatsapp,
    p_school: (values.school ?? "").trim(),
    p_district: district,
    p_privacy_version: PRIVACY_VERSION,
    p_privacy_accepted: true,
    p_guardian_consent: true,
  });
  if (error) {
    // "nothing to complete" means it was already done: carry on to the dashboard.
    if (error.code !== "P0002") {
      console.error("[student] claimed profile failed", error.code);
      return { status: "error", message: t.errors.server, values };
    }
  }
  redirect("/student");
}
