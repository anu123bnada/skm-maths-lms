import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EnrollmentCard } from "@/components/admin/enrollment-card";
import { ActionForm, Field, Select, SubmitButton, TextArea } from "@/components/admin/form";
import { Student360Panels } from "@/components/admin/student-360";
import { AdminHeader, EmptyNote, Panel } from "@/components/admin/ui";
import {
  getClassFormOptions,
  getStudentAudit,
  getStudentDetail,
  listClassOptions,
} from "@/lib/admin/data";
import { isUuid } from "@/lib/admin/form";
import { getStudent360 } from "@/lib/admin/student-360";
import { STUDENT_STATUSES } from "@/lib/admin/validation";
import { hasRole } from "@/lib/auth/roles";
import { adminTr } from "@/lib/admin/tr";
import type { Locale } from "@/i18n/config";
import { getI18n, getLocale } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePortal } from "@/lib/auth/session";

import { addStudentNote, enrollStudent, updateStudent } from "../actions";
import { studentHasPasswordLogin } from "@/lib/claims/service";
import { ClaimPanel } from "./claim-panel";
import { ConsentForm } from "./consent-form";
import { ReportPanel } from "./report-panel";

export const metadata: Metadata = { title: "Student" };

const dateFormat = (locale: Locale) =>
  new Intl.DateTimeFormat(locale === "si" ? "si-LK" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Colombo",
  });
/** Audit actions are INSERT / UPDATE / DELETE; show them as plain past-tense verbs. */
const AUDIT_VERB: Record<Locale, Record<string, string>> = {
  en: { INSERT: "created", UPDATE: "updated", DELETE: "deleted" },
  si: { INSERT: "සාදා ඇත:", UPDATE: "යාවත්කාලීන කර ඇත:", DELETE: "මකා ඇත:" },
};
const AUDIT_TABLE_SI: Record<string, string> = {
  students: "සිසු වාර්තාව",
  profiles: "පැතිකඩ",
  guardians: "භාරකරුවන්",
};
const AUDIT_COLUMN_SI: Record<string, string> = {
  status: "තත්ත්වය",
  phone: "දුරකථනය",
  whatsapp: "WhatsApp",
  full_name: "නම",
  grade_id: "ශ්‍රේණිය",
  academic_year_id: "අධ්‍යයන වර්ෂය",
  admission_no: "ඇතුළත් වීමේ අංකය",
  school: "පාසල",
  district: "දිස්ත්‍රික්කය",
  email: "ඊමේල්",
  role: "භූමිකාව",
  relationship: "සම්බන්ධතාව",
  is_primary: "ප්‍රධාන භාරකරු",
  onboarded_at: "ලියාපදිංචි වූ දිනය",
};

/** One audit line, e.g. "updated students: status" or its Sinhala equivalent. */
function auditLine(action: string, table: string, changed: string[], locale: Locale): string {
  const verb = AUDIT_VERB[locale][action] ?? action.toLowerCase();
  const name = locale === "si" ? (AUDIT_TABLE_SI[table] ?? table) : table;
  const columns = locale === "si" ? changed.map((c) => AUDIT_COLUMN_SI[c] ?? c) : changed;
  return `${verb} ${name}${columns.length > 0 ? `: ${columns.join(", ")}` : ""}`;
}

const STATUS_OPTIONS = STUDENT_STATUSES.map((s) => ({
  value: s,
  label: {
    pending: "Pending — registered, not yet approved",
    active: "Active",
    suspended: "Suspended — no class access",
    archived: "Archived — left the class",
  }[s],
}));

export default async function StudentPage({ params }: { params: Promise<{ studentId: string }> }) {
  const tr = await adminTr();
  const locale = await getLocale();
  const dateFmt = dateFormat(locale);
  const when = (value: string | null) => (value ? dateFmt.format(new Date(value)) : "—");
  const { studentId } = await params;
  if (!isUuid(studentId)) notFound();

  const profile = await requirePortal("admin");
  const [student, options, classOptions, overview] = await Promise.all([
    getStudentDetail(studentId),
    getClassFormOptions(),
    listClassOptions(),
    getStudent360(studentId),
  ]);
  if (!student) notFound();

  const isAdmin = hasRole(profile.role, "admin");
  const { t: dict } = await getI18n();
  const claimCopy = dict.claim.staff;
  const claimRow = await (
    await createClient()
  )
    .from("students")
    .select("claim_status")
    .eq("id", studentId)
    .maybeSingle();
  const claimStatus = (claimRow.data?.claim_status as string | undefined) ?? "claimed";
  // The reset button is only for students who sign in with email + password (not Google-only).
  const hasPasswordLogin = claimStatus === "claimed" && (await studentHasPasswordLogin(studentId));
  const primaryGuardian = student.guardians[0];
  const consentRows = primaryGuardian
    ? await (
        await createClient()
      )
        .from("guardian_notification_prefs")
        .select("channel, consented")
        .eq("guardian_id", primaryGuardian.id)
    : { data: [] as { channel: string; consented: boolean }[] };
  const historyRows = await (
    await createClient()
  )
    .from("notification_outbox")
    .select("id, kind, channel, status, skipped_reason, created_at")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false })
    .limit(10);
  const consented = new Set(
    (consentRows.data ?? []).filter((r) => r.consented).map((r) => r.channel as string),
  );
  const audit = isAdmin
    ? await getStudentAudit(
        studentId,
        student.guardians.map((g) => g.id),
      )
    : [];

  const details: [string, string | null][] = [
    ["Email", student.email],
    ["Mobile", student.phone],
    ["WhatsApp", student.whatsapp],
    ["School", student.school],
    ["District", student.district],
    ["Registered", when(student.onboardedAt ?? student.createdAt)],
  ];

  return (
    <div>
      <AdminHeader
        title={student.fullName || "Student"}
        description={
          student.values.admission_no
            ? `Admission no. ${student.values.admission_no}`
            : "No admission number yet"
        }
        back={{ href: "/admin/students", label: "All students" }}
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_1.2fr]">
        <div className="space-y-6">
          <Panel
            title="Status and batch"
            description="Grade and academic year together form the student's batch."
          >
            <ActionForm action={updateStudent}>
              <input type="hidden" name="id" value={studentId} />
              <Select
                name="status"
                label="Status"
                required
                options={STATUS_OPTIONS}
                defaultValue={student.values.status}
              />
              <div className="grid gap-5 sm:grid-cols-2">
                <Select
                  name="grade_id"
                  label="Grade"
                  required
                  options={options.grades}
                  placeholder="Choose…"
                  defaultValue={student.values.grade_id}
                />
                <Select
                  name="academic_year_id"
                  label="Batch (academic year)"
                  required
                  options={options.years}
                  placeholder="Choose…"
                  defaultValue={student.values.academic_year_id}
                />
              </div>
              <Field
                name="admission_no"
                label="Admission number"
                maxLength={30}
                defaultValue={student.values.admission_no}
                hint="Optional, e.g. SKM-2027-001."
              />
              <SubmitButton>{tr("Save")}</SubmitButton>
            </ActionForm>
          </Panel>

          <Panel title={claimCopy.panelTitle}>
            <p className="text-muted-foreground mb-3 text-sm">
              {claimStatus === "unclaimed"
                ? claimCopy.unclaimed
                : claimStatus === "claim_pending"
                  ? claimCopy.pending
                  : claimCopy.claimed}
            </p>
            {claimStatus === "unclaimed" && (
              <ClaimPanel studentId={studentId} copy={{ ...claimCopy, resetNote: undefined }} />
            )}
            {claimStatus === "claimed" && hasPasswordLogin && (
              <ClaimPanel
                studentId={studentId}
                copy={{
                  ...claimCopy,
                  create: claimCopy.resetCreate,
                  created: claimCopy.resetCreated,
                  resetNote: claimCopy.resetNote,
                }}
              />
            )}
          </Panel>

          <Panel title={dict.claim.report.staffTitle} description={dict.claim.report.staffLead}>
            <ReportPanel
              studentId={studentId}
              copy={{
                send: dict.claim.report.staffSend,
                note: dict.claim.report.staffNote,
                failed: dict.claim.report.staffFailed,
                delivery: claimCopy.delivery,
                noMessaging: claimCopy.noMessaging,
              }}
            />
            <div className="mt-5 border-t pt-4">
              <h3 className="text-sm font-bold">{dict.claim.report.historyTitle}</h3>
              {(historyRows.data ?? []).length === 0 ? (
                <p className="text-muted-foreground mt-1 text-sm">
                  {dict.claim.report.historyEmpty}
                </p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm">
                  {(historyRows.data ?? []).map((row) => {
                    const r = dict.claim.report;
                    const kind =
                      (r.historyKinds as Record<string, string>)[row.kind as string] ?? row.kind;
                    const status =
                      (r.historyStatus as Record<string, string>)[row.status as string] ??
                      row.status;
                    const reason = row.skipped_reason
                      ? ` · ${(r.historyReason as Record<string, string>)[row.skipped_reason as string] ?? row.skipped_reason}`
                      : "";
                    return (
                      <li key={row.id as string} className="flex flex-wrap justify-between gap-2">
                        <span>
                          {kind} · {row.channel as string}
                        </span>
                        <span className="text-muted-foreground">
                          {status}
                          {reason} · {when(row.created_at as string)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {primaryGuardian && (
              <div className="mt-5 border-t pt-4">
                <ConsentForm
                  studentId={studentId}
                  guardianId={primaryGuardian.id}
                  initial={{
                    sms: consented.has("sms"),
                    whatsapp: consented.has("whatsapp"),
                    email: consented.has("email"),
                  }}
                  copy={{
                    title: dict.claim.report.consentTitle,
                    lead: dict.claim.report.consentLead,
                    sms: dict.claim.report.consentSms,
                    whatsapp: dict.claim.report.consentWhatsapp,
                    email: dict.claim.report.consentEmail,
                    save: dict.claim.report.consentSave,
                    saved: dict.claim.report.consentSaved,
                    failed: dict.claim.report.consentFailed,
                  }}
                />
              </div>
            )}
          </Panel>

          <Panel title="Contact details">
            <dl className="grid gap-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
              {details.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{tr(label)}</dt>
                  <dd className="font-medium break-words">{value || "—"}</dd>
                </div>
              ))}
            </dl>
            <h3 className="mt-6 text-sm font-bold">{tr("Parent or guardian")}</h3>
            {student.guardians.length === 0 ? (
              <p className="text-muted-foreground mt-2 text-sm">{tr("None recorded.")}</p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {student.guardians.map((g) => (
                  <li key={g.id}>
                    <span className="font-semibold">{g.fullName}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      · {tr(g.relationship)}
                      {g.isPrimary && ` · ${tr("primary")}`}
                    </span>
                    <span className="tabular block">{g.phone}</span>
                    {g.email && (
                      <span className="text-muted-foreground block break-all">{g.email}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <h3 className="mt-6 text-sm font-bold">{tr("Consent record")}</h3>
            <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
              <dt className="text-muted-foreground">{tr("Privacy policy")}</dt>
              <dd>{when(student.privacyAcceptedAt)}</dd>
              <dt className="text-muted-foreground">{tr("Guardian consent")}</dt>
              <dd>{when(student.guardianConsentAt)}</dd>
              <dt className="text-muted-foreground">{tr("Policy version")}</dt>
              <dd className="font-mono text-xs">{student.privacyVersion ?? "—"}</dd>
            </dl>
          </Panel>

          <Panel title="Staff notes" description="Visible to staff only. Students never see these.">
            <ActionForm action={addStudentNote}>
              <input type="hidden" name="student_id" value={studentId} />
              <TextArea name="body" label="Add a note" required rows={3} maxLength={4000} />
              <SubmitButton size="sm">{tr("Add note")}</SubmitButton>
            </ActionForm>
            {student.notes.length > 0 && (
              <ul className="mt-5 space-y-3 border-t pt-5">
                {student.notes.map((n) => (
                  <li key={n.id} className="text-sm">
                    <p className="whitespace-pre-line">{n.body}</p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {n.author || tr("Staff")} · {when(n.at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Enrolments">
            {student.enrollments.length === 0 ? (
              <EmptyNote>{tr("No enrolments or requests.")}</EmptyNote>
            ) : (
              <div className="space-y-3">
                {student.enrollments.map((e) => (
                  <EnrollmentCard key={e.id} enrollment={e} show="class" />
                ))}
              </div>
            )}

            <details className="mt-5 rounded-xl border">
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
                {tr("Enrol in a class")}
              </summary>
              <div className="border-t p-4">
                {classOptions.length === 0 ? (
                  <EmptyNote>{tr("Create a class first.")}</EmptyNote>
                ) : (
                  <ActionForm action={enrollStudent}>
                    <input type="hidden" name="student_id" value={studentId} />
                    <Select
                      name="class_id"
                      label="Class"
                      required
                      options={classOptions}
                      placeholder="Choose…"
                    />
                    <div className="grid gap-5 sm:grid-cols-2">
                      <Field
                        name="access_expires_on"
                        label="Access until"
                        type="date"
                        hint="Optional end date."
                      />
                      <Field name="review_note" label="Note to student" maxLength={500} />
                    </div>
                    <p className="text-muted-foreground text-xs">
                      Enrolling does not unlock paid lessons: each month still needs a paid or
                      waived invoice.
                    </p>
                    <SubmitButton size="sm">{tr("Enrol")}</SubmitButton>
                  </ActionForm>
                )}
              </div>
            </details>
          </Panel>

          <Student360Panels data={overview} locale={locale} />

          {isAdmin && (
            <Panel
              title="Audit trail"
              description="Changes to this student's record, profile and guardians (admins only)."
            >
              {audit.length === 0 ? (
                <EmptyNote>{tr("No recorded changes.")}</EmptyNote>
              ) : (
                <ol className="space-y-2 text-sm">
                  {audit.map((entry, index) => (
                    <li key={index} className="border-b pb-2 last:border-0">
                      <span className="font-semibold">
                        {entry.actor === "System" ? tr("System") : entry.actor}
                      </span>{" "}
                      <span className="text-muted-foreground">
                        {auditLine(entry.action, entry.table, entry.changed, locale)}
                      </span>
                      <span className="text-muted-foreground block text-xs">{when(entry.at)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
