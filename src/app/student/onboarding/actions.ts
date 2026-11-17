"use server";

import { redirect } from "next/navigation";

import { getDictionary } from "@/i18n/dictionaries";
import { getLocale } from "@/i18n/server";
import { formValues, type FormState } from "@/lib/admin/form";
import { getSessionProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { parseOnboarding, PRIVACY_VERSION } from "@/lib/student/validation";

export async function completeOnboarding(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const t = getDictionary(await getLocale()).student.onboarding;

  // Server actions are public endpoints: check the caller again here.
  const profile = await getSessionProfile();
  if (!profile || profile.role !== "student") {
    return { status: "error", message: t.errors.server };
  }

  const values = formValues(formData);
  const parsed = parseOnboarding(values);
  if (!parsed.ok) {
    const errors: Record<string, string> = {};
    for (const [field, code] of Object.entries(parsed.codes ?? {})) errors[field] = t.errors[code];
    return { status: "error", message: t.errors.form, errors, values };
  }

  const d = parsed.data;
  const supabase = await createClient();
  // One transaction, under the student's own RLS rights (see the migration).
  const { error } = await supabase.rpc("complete_student_onboarding", {
    p_full_name: d.full_name,
    p_phone: d.phone,
    p_whatsapp: d.whatsapp ?? "",
    p_grade_id: d.grade_id,
    p_academic_year_id: d.academic_year_id,
    p_school: d.school ?? "",
    p_district: d.district ?? "",
    p_guardian_name: d.guardian_name,
    p_guardian_relationship: d.guardian_relationship,
    p_guardian_phone: d.guardian_phone,
    p_guardian_email: d.guardian_email ?? "",
    p_privacy_version: PRIVACY_VERSION,
    p_privacy_accepted: true,
    p_guardian_consent: true,
  });

  if (error) {
    if (error.code === "P0001") redirect("/student");
    console.error("[onboarding] failed", error);
    return { status: "error", message: t.errors.server, values };
  }

  redirect("/student?welcome=1");
}
