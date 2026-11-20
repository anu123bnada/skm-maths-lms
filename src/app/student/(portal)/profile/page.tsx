import type { Metadata } from "next";

import { ActionForm, Field, SubmitButton } from "@/components/admin/form";
import { Panel } from "@/components/admin/ui";
import { formatDate, gradeLabel, StudentStatusBadge } from "@/components/student/ui";
import { getI18n } from "@/i18n/server";
import { requireStudent } from "@/lib/student/session";
import { DISTRICTS, RELATIONSHIPS } from "@/lib/student/validation";

import { updateContact } from "./actions";

export const metadata: Metadata = { title: "My profile" };

export default async function ProfilePage() {
  const [{ student }, { locale, t }] = await Promise.all([requireStudent(), getI18n()]);
  const p = t.student.profile;
  const o = t.student.onboarding;
  const e = t.studentLms.profile;
  const primaryGuardian = student.guardians.find((g) => g.isPrimary) ?? student.guardians[0];
  const district = DISTRICTS.find((d) => d.value === student.district);
  const relationship = (value: string) =>
    (RELATIONSHIPS as readonly string[]).includes(value)
      ? t.student.relationships[value as (typeof RELATIONSHIPS)[number]]
      : value;

  const rows: [string, string | null][] = [
    [o.fullName, student.fullName],
    [p.email, student.email],
    [o.phone, student.phone],
    [o.whatsapp, student.whatsapp],
    [
      t.student.dashboard.batch,
      student.gradeLevel
        ? `${gradeLabel(student.gradeLevel, locale, t)}${student.academicYear ? ` · ${student.academicYear}` : ""}`
        : null,
    ],
    [o.school, student.school],
    [o.district, district ? (locale === "si" ? district.si : district.value) : student.district],
    [t.student.dashboard.admissionNo, student.admissionNo],
  ];

  return (
    <div>
      <h1 className="text-title font-extrabold">{p.title}</h1>
      <p className="text-muted-foreground mt-2">{p.lead}</p>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Panel title={p.details}>
          <div className="mb-4">
            <StudentStatusBadge status={student.status} t={t} />
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium break-words">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <div className="space-y-6">
          <Panel title={p.guardian}>
            <ul className="space-y-3 text-sm">
              {student.guardians.map((g, index) => (
                <li key={index}>
                  <p className="font-semibold">
                    {g.fullName}{" "}
                    <span className="text-muted-foreground font-normal">
                      · {relationship(g.relationship)}
                    </span>
                  </p>
                  <p className="tabular text-muted-foreground">{g.phone}</p>
                  {g.email && <p className="text-muted-foreground break-all">{g.email}</p>}
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title={p.consent}>
            <dl className="grid gap-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
              <dt className="text-muted-foreground">{p.privacyAccepted}</dt>
              <dd>
                {student.privacyAcceptedAt ? formatDate(student.privacyAcceptedAt, locale) : "—"}
              </dd>
              <dt className="text-muted-foreground">{p.guardianConsent}</dt>
              <dd>
                {student.guardianConsentAt ? formatDate(student.guardianConsentAt, locale) : "—"}
              </dd>
              <dt className="text-muted-foreground">{p.version}</dt>
              <dd className="font-mono text-xs">{student.privacyVersion ?? "—"}</dd>
            </dl>
          </Panel>

          <Panel title={e.editTitle} description={e.editLead}>
            <ActionForm action={updateContact}>
              <Field
                name="phone"
                label={o.phone}
                defaultValue={student.phone ?? ""}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
              />
              <Field
                name="whatsapp"
                label={o.whatsapp}
                hint={e.whatsappHint}
                defaultValue={student.whatsapp ?? ""}
                type="tel"
                inputMode="tel"
              />
              <Field
                name="guardian_phone"
                label={e.guardianPhone}
                defaultValue={primaryGuardian?.phone ?? ""}
                type="tel"
                inputMode="tel"
                required
              />
              <SubmitButton>{e.save}</SubmitButton>
            </ActionForm>
          </Panel>

          <p className="text-muted-foreground text-sm">{e.lockedNote}</p>
        </div>
      </div>
    </div>
  );
}
