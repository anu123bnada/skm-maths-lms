import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ActionForm, Checkbox, Field, Select, SubmitButton } from "@/components/admin/form";
import { FormDraft } from "@/components/student/form-draft";
import { Panel } from "@/components/admin/ui";
import { getI18n } from "@/i18n/server";
import { requirePortal } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getOwnStudent } from "@/lib/student/session";
import { DISTRICTS, RELATIONSHIPS } from "@/lib/student/validation";

import { completeOnboarding } from "./actions";

export const metadata: Metadata = { title: "Registration" };

async function loadOptions() {
  const supabase = await createClient();
  const [grades, years] = await Promise.all([
    supabase.from("grades").select("id, level").eq("is_active", true).order("level"),
    supabase
      .from("academic_years")
      .select("id, label, is_current")
      .order("starts_on", { ascending: false }),
  ]);
  if (grades.error || years.error) throw new Error("Could not load registration options.");
  return {
    grades: (grades.data ?? []).map((g) => ({ id: String(g.id), level: Number(g.level) })),
    years: (years.data ?? []).map((y) => ({
      id: String(y.id),
      label: String(y.label),
      current: y.is_current === true,
    })),
  };
}

/** Text fields kept across a refresh (consent checkboxes are never saved). */
const DRAFT_FIELDS = [
  "full_name",
  "phone",
  "whatsapp",
  "grade_id",
  "academic_year_id",
  "school",
  "district",
  "guardian_name",
  "guardian_relationship",
  "guardian_phone",
  "guardian_email",
];

export default async function OnboardingPage() {
  const profile = await requirePortal("student");
  if (await getOwnStudent(profile.id)) redirect("/student");

  const [{ locale, t }, options] = await Promise.all([getI18n(), loadOptions()]);
  const o = t.student.onboarding;
  const currentYear = options.years.find((y) => y.current)?.id;

  return (
    <div className="mx-auto max-w-3xl">
      <p className="eyebrow">{o.eyebrow}</p>
      <h1 className="text-title mt-2 font-extrabold">{o.title}</h1>
      <p className="text-muted-foreground mt-2">{o.lead}</p>

      <ActionForm action={completeOnboarding} className="mt-8 space-y-6">
        <FormDraft storageKey={`skm-onboarding-draft:${profile.id}`} fields={DRAFT_FIELDS} />
        <Panel title={o.studentSection}>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              name="full_name"
              label={o.fullName}
              required
              autoComplete="name"
              maxLength={120}
              defaultValue={profile.fullName}
              className="sm:col-span-2"
            />
            <Field
              name="phone"
              label={o.phone}
              type="tel"
              required
              autoComplete="tel"
              inputMode="tel"
            />
            <Field
              name="whatsapp"
              label={o.whatsapp}
              type="tel"
              inputMode="tel"
              hint={o.whatsappHint}
            />
          </div>
        </Panel>

        <Panel title={o.gradeSection}>
          <div className="grid gap-5 sm:grid-cols-2">
            <Select
              name="grade_id"
              label={o.grade}
              required
              placeholder={o.choose}
              options={options.grades.map((g) => ({
                value: g.id,
                label:
                  locale === "si" ? `${g.level} ${t.common.grade}` : `${t.common.grade} ${g.level}`,
              }))}
            />
            <Select
              name="academic_year_id"
              label={o.year}
              required
              hint={o.yearHint}
              defaultValue={currentYear}
              placeholder={o.choose}
              options={options.years.map((y) => ({ value: y.id, label: y.label }))}
            />
            <Field name="school" label={o.school} maxLength={160} hint={o.optional} />
            <Select
              name="district"
              label={o.district}
              hint={o.optional}
              placeholder={o.choose}
              options={DISTRICTS.map((d) => ({
                value: d.value,
                label: locale === "si" ? d.si : d.value,
              }))}
            />
          </div>
        </Panel>

        <Panel title={o.guardianSection} description={o.guardianLead}>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field name="guardian_name" label={o.guardianName} required maxLength={120} />
            <Select
              name="guardian_relationship"
              label={o.relationship}
              required
              placeholder={o.choose}
              options={RELATIONSHIPS.map((r) => ({ value: r, label: t.student.relationships[r] }))}
            />
            <Field
              name="guardian_phone"
              label={o.guardianPhone}
              type="tel"
              required
              inputMode="tel"
            />
            <Field name="guardian_email" label={o.guardianEmail} type="email" hint={o.optional} />
          </div>
        </Panel>

        <Panel title={o.consentSection}>
          <div className="flex gap-3">
            <ShieldCheck className="text-primary mt-0.5 size-5 shrink-0" aria-hidden />
            <p className="text-muted-foreground text-sm">
              {o.consentLead}{" "}
              <Link
                href="/privacy"
                target="_blank"
                className="text-primary font-semibold underline-offset-4 hover:underline"
              >
                {o.privacyLink}
              </Link>
            </p>
          </div>
          <div className="mt-5 space-y-4">
            <Checkbox name="privacy_accepted" label={o.privacyAccept} />
            <Checkbox name="guardian_consent" label={o.guardianConsent} />
          </div>
        </Panel>

        <SubmitButton size="lg" className="w-full sm:w-auto">
          {o.submit}
        </SubmitButton>
      </ActionForm>
    </div>
  );
}
