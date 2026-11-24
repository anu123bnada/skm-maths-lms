import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { requirePortal, type SessionProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type StudentStatus = "pending" | "active" | "suspended" | "archived";

export type StudentRecord = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: StudentStatus;
  admissionNo: string | null;
  gradeLevel: number | null;
  academicYear: string | null;
  school: string | null;
  district: string | null;
  whatsapp: string | null;
  privacyVersion: string | null;
  privacyAcceptedAt: string | null;
  guardianConsentAt: string | null;
  onboardedAt: string | null;
  guardians: {
    fullName: string;
    relationship: string;
    phone: string;
    email: string | null;
    isPrimary: boolean;
  }[];
};

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
const one = (v: unknown): Row | null =>
  Array.isArray(v)
    ? ((v[0] as Row | undefined) ?? null)
    : v && typeof v === "object"
      ? (v as Row)
      : null;

/**
 * The signed-in student's own record, read under RLS (a student can only ever
 * read their own row). Null means onboarding has not been completed.
 */
export const getOwnStudent = cache(async (userId: string): Promise<StudentRecord | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .select(
      `id, status, admission_no, school, district, whatsapp_phone, privacy_version,
       privacy_accepted_at, guardian_consent_at, onboarded_at,
       profiles ( full_name, email, phone ),
       grades ( level ),
       academic_years ( label ),
       guardians ( full_name, relationship, phone, email, is_primary )`,
    )
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("[student] could not load own record", error);
    throw new Error("Could not load your student record.");
  }
  if (!data) return null;

  const row = data as Row;
  const profile = one(row.profiles);
  const level = Number(one(row.grades)?.level);
  const status = s(row.status);
  return {
    id: String(row.id),
    fullName: s(profile?.full_name) ?? "",
    email: s(profile?.email),
    phone: s(profile?.phone),
    status:
      status === "active" || status === "suspended" || status === "archived" ? status : "pending",
    admissionNo: s(row.admission_no),
    gradeLevel: Number.isInteger(level) ? level : null,
    academicYear: s(one(row.academic_years)?.label),
    school: s(row.school),
    district: s(row.district),
    whatsapp: s(row.whatsapp_phone),
    privacyVersion: s(row.privacy_version),
    privacyAcceptedAt: s(row.privacy_accepted_at),
    guardianConsentAt: s(row.guardian_consent_at),
    onboardedAt: s(row.onboarded_at),
    guardians: (Array.isArray(row.guardians) ? (row.guardians as Row[]) : []).map((g) => ({
      fullName: s(g.full_name) ?? "",
      relationship: s(g.relationship) ?? "",
      phone: s(g.phone) ?? "",
      email: s(g.email),
      isPrimary: g.is_primary === true,
    })),
  };
});

/**
 * Guard for every student page except onboarding: a student who has not
 * registered yet is sent to /student/onboarding.
 */
export async function requireStudent(): Promise<{
  profile: SessionProfile;
  student: StudentRecord;
}> {
  const profile = await requirePortal("student");
  const student = await getOwnStudent(profile.id);
  if (!student) redirect("/student/onboarding");
  // A record created by staff and claimed by the family still needs the privacy notice and the
  // guardian-consent confirmation that registration normally records.
  if (!student.onboardedAt) redirect("/student/onboarding/complete");
  return { profile, student };
}
