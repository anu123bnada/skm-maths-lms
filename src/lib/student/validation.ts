import { reader, type Parsed, type RawValues } from "@/lib/admin/form";

/**
 * Onboarding input. Errors are returned as codes (not text) so the server
 * action can show them in the student's language.
 */

/** Bump when the privacy notice changes; stored with each student's consent. */
export const PRIVACY_VERSION = "2026-11-17-draft";

/** Sri Lanka's 25 administrative districts. The English name is stored. */
export const DISTRICTS = [
  { value: "Ampara", si: "අම්පාර" },
  { value: "Anuradhapura", si: "අනුරාධපුර" },
  { value: "Badulla", si: "බදුල්ල" },
  { value: "Batticaloa", si: "මඩකලපුව" },
  { value: "Colombo", si: "කොළඹ" },
  { value: "Galle", si: "ගාල්ල" },
  { value: "Gampaha", si: "ගම්පහ" },
  { value: "Hambantota", si: "හම්බන්තොට" },
  { value: "Jaffna", si: "යාපනය" },
  { value: "Kalutara", si: "කළුතර" },
  { value: "Kandy", si: "මහනුවර" },
  { value: "Kegalle", si: "කෑගල්ල" },
  { value: "Kilinochchi", si: "කිලිනොච්චිය" },
  { value: "Kurunegala", si: "කුරුණෑගල" },
  { value: "Mannar", si: "මන්නාරම" },
  { value: "Matale", si: "මාතලේ" },
  { value: "Matara", si: "මාතර" },
  { value: "Monaragala", si: "මොණරාගල" },
  { value: "Mullaitivu", si: "මුලතිව්" },
  { value: "Nuwara Eliya", si: "නුවරඑළිය" },
  { value: "Polonnaruwa", si: "පොළොන්නරුව" },
  { value: "Puttalam", si: "පුත්තලම" },
  { value: "Ratnapura", si: "රත්නපුර" },
  { value: "Trincomalee", si: "ත්‍රිකුණාමලය" },
  { value: "Vavuniya", si: "වවුනියාව" },
] as const;

export const RELATIONSHIPS = ["mother", "father", "guardian", "other"] as const;

export type OnboardingErrorCode =
  "required" | "name" | "phone" | "email" | "choice" | "text" | "consent";

/** Which message a problem with each field gets. */
const FIELD_CODES: Record<string, OnboardingErrorCode> = {
  full_name: "name",
  guardian_name: "name",
  phone: "phone",
  whatsapp: "phone",
  guardian_phone: "phone",
  guardian_email: "email",
  grade_id: "choice",
  academic_year_id: "choice",
  district: "choice",
  guardian_relationship: "choice",
  school: "text",
  privacy_accepted: "consent",
  guardian_consent: "consent",
};

export type OnboardingData = {
  full_name: string;
  phone: string;
  whatsapp: string | null;
  grade_id: string;
  academic_year_id: string;
  school: string | null;
  district: string | null;
  guardian_name: string;
  guardian_relationship: (typeof RELATIONSHIPS)[number];
  guardian_phone: string;
  guardian_email: string | null;
};

export function parseOnboarding(
  values: RawValues,
): Parsed<OnboardingData> & { codes?: Record<string, OnboardingErrorCode> } {
  const r = reader(values);

  const fullName = r.text("full_name", { required: true, min: 2, max: 120 });
  const phone = r.phone("phone");
  if (!phone && !r.errors.phone) r.fail("phone", "Required.");
  const whatsapp = r.phone("whatsapp");
  const gradeId = r.uuid("grade_id", { required: true });
  const yearId = r.uuid("academic_year_id", { required: true });
  const school = r.text("school", { max: 160 });
  const district = r.oneOf(
    "district",
    DISTRICTS.map((d) => d.value),
  );
  const guardianName = r.text("guardian_name", { required: true, min: 2, max: 120 });
  const relationship = r.oneOf("guardian_relationship", RELATIONSHIPS, { required: true });
  const guardianPhone = r.phone("guardian_phone");
  if (!guardianPhone && !r.errors.guardian_phone) r.fail("guardian_phone", "Required.");
  const guardianEmail = r.email("guardian_email");
  if (!r.bool("privacy_accepted")) r.fail("privacy_accepted", "Required.");
  if (!r.bool("guardian_consent")) r.fail("guardian_consent", "Required.");

  const result = r.done({
    full_name: fullName ?? "",
    phone: phone ?? "",
    whatsapp,
    grade_id: gradeId ?? "",
    academic_year_id: yearId ?? "",
    school,
    district,
    guardian_name: guardianName ?? "",
    guardian_relationship: relationship ?? "guardian",
    guardian_phone: guardianPhone ?? "",
    guardian_email: guardianEmail,
  });
  if (result.ok) return result;

  const codes: Record<string, OnboardingErrorCode> = {};
  for (const field of Object.keys(result.errors)) {
    codes[field] =
      result.errors[field] === "Required." ? "required" : (FIELD_CODES[field] ?? "text");
  }
  return { ...result, codes };
}

// ------------------------------------------------------------------- profile

export type ContactErrorCode = "required" | "phone";

export type ContactData = {
  phone: string;
  whatsapp: string | null;
  guardian_phone: string;
};

/**
 * What a student may change themselves: their own mobile and WhatsApp numbers
 * and the primary guardian's mobile. Everything else is staff-managed.
 */
export function parseContactUpdate(
  values: RawValues,
): Parsed<ContactData> & { codes?: Record<string, ContactErrorCode> } {
  const r = reader(values);
  const phone = r.phone("phone");
  if (!phone && !r.errors.phone) r.fail("phone", "Required.");
  const whatsapp = r.phone("whatsapp");
  const guardianPhone = r.phone("guardian_phone");
  if (!guardianPhone && !r.errors.guardian_phone) r.fail("guardian_phone", "Required.");

  const result = r.done({
    phone: phone ?? "",
    whatsapp,
    guardian_phone: guardianPhone ?? "",
  });
  if (result.ok) return result;

  const codes: Record<string, ContactErrorCode> = {};
  for (const field of Object.keys(result.errors)) {
    codes[field] = result.errors[field] === "Required." ? "required" : "phone";
  }
  return { ...result, codes };
}
