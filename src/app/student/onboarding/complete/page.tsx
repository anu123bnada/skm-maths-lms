import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ActionForm, Checkbox, Field, Select, SubmitButton } from "@/components/admin/form";
import { Panel } from "@/components/admin/ui";
import { PageHero } from "@/components/site/section";
import { getI18n } from "@/i18n/server";
import { requirePortal } from "@/lib/auth/session";
import { getOwnStudent } from "@/lib/student/session";
import { DISTRICTS } from "@/lib/student/validation";

import { completeClaimedProfile } from "./actions";

export const metadata: Metadata = { title: "Finish your profile", robots: { index: false } };

export default async function CompleteClaimedProfilePage() {
  const profile = await requirePortal("student");
  const student = await getOwnStudent(profile.id);
  if (!student) redirect("/student/onboarding");
  if (student.onboardedAt) redirect("/student");

  const { locale, t } = await getI18n();
  const o = t.student.onboarding;
  const c = t.claim;

  return (
    <>
      <PageHero eyebrow={c.moduleName} title={c.completeTitle} lead={c.completeLead} />
      <div className="container-page py-10">
        <ActionForm action={completeClaimedProfile} className="mx-auto max-w-2xl space-y-6">
          <Panel>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                name="phone"
                label={o.phone}
                type="tel"
                inputMode="tel"
                hint={o.optional}
                defaultValue={student.phone ?? ""}
              />
              <Field
                name="whatsapp"
                label={o.whatsapp}
                type="tel"
                inputMode="tel"
                hint={o.optional}
              />
              <Field
                name="school"
                label={o.school}
                maxLength={160}
                hint={o.optional}
                defaultValue={student.school ?? ""}
              />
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
          <SubmitButton>{c.completeSave}</SubmitButton>
        </ActionForm>
      </div>
    </>
  );
}
