import type { FreeResource, Highlight } from "@/lib/public-content";

import { reader, type Parsed, type RawValues } from "./form";

/**
 * Parsers for every admin content form. Each returns the exact row shape that
 * is written to the database. Limits mirror the CHECK constraints in the
 * migrations, so most bad input is caught here with a clear message rather
 * than by a database error.
 */

export const CLASS_MODES = ["physical", "online", "hybrid"] as const;
export const PUBLISH_STATUSES = ["draft", "published", "archived"] as const;
export const MEDIUMS = ["si", "en"] as const;
export const RESOURCE_KIND_OPTIONS = ["pdf", "video", "link"] as const;

export const MAX_HIGHLIGHTS = 8;
export const MAX_RESOURCES = 100;

// ---------------------------------------------------------------- classes

export function parseClass(values: RawValues) {
  const r = reader(values);
  const mode = r.oneOf("mode", CLASS_MODES, { required: true });
  const venueId = r.uuid("venue_id");
  if (mode && mode !== "online" && !venueId && !r.errors.venue_id) {
    r.fail("venue_id", "Physical and hybrid classes need a venue.");
  }
  const slug = r.text("slug", { required: true, max: 80 });
  if (slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    r.fail("slug", "Use lowercase letters, numbers and single hyphens, e.g. grade-10-online.");
  }

  return r.done({
    academic_year_id: r.uuid("academic_year_id", { required: true }),
    grade_id: r.uuid("grade_id", { required: true }),
    venue_id: venueId,
    slug,
    title_en: r.text("title_en", { required: true, max: 160 }),
    title_si: r.text("title_si", { required: true, max: 160 }),
    description_en: r.text("description_en", { max: 2000 }),
    description_si: r.text("description_si", { max: 2000 }),
    mode,
    medium: r.oneOf("medium", MEDIUMS, { required: true }),
    capacity: r.int("capacity", { min: 1, max: 10000 }),
    status: r.oneOf("status", PUBLISH_STATUSES, { required: true }),
  });
}

export function parseSchedule(values: RawValues) {
  const r = reader(values);
  const startsAt = r.time("starts_at", { required: true });
  const endsAt = r.time("ends_at", { required: true });
  if (startsAt && endsAt && endsAt <= startsAt) r.fail("ends_at", "Must be after the start time.");

  return r.done({
    class_id: r.uuid("class_id", { required: true }),
    day_of_week: r.int("day_of_week", { required: true, min: 0, max: 6 }),
    starts_at: startsAt,
    ends_at: endsAt,
    note_en: r.text("note_en", { max: 200 }),
    note_si: r.text("note_si", { max: 200 }),
  });
}

export function parseVenue(values: RawValues) {
  const r = reader(values);
  return r.done({
    name: r.text("name", { required: true, max: 120 }),
    town: r.text("town", { required: true, max: 80 }),
    address: r.text("address", { max: 300 }),
    map_url: r.httpsUrl("map_url"),
  });
}

export function parseFeePlan(values: RawValues) {
  const r = reader(values);
  const validFrom = r.date("valid_from", { required: true });
  const validUntil = r.date("valid_until");
  if (validFrom && validUntil && validUntil < validFrom) {
    r.fail("valid_until", "Must be on or after the start date.");
  }

  return r.done({
    class_id: r.uuid("class_id", { required: true }),
    name: r.text("name", { required: true, max: 80 }),
    monthly_fee_lkr: r.money("monthly_fee_lkr", { required: true }),
    admission_fee_lkr: r.money("admission_fee_lkr") ?? 0,
    valid_from: validFrom,
    valid_until: validUntil,
    is_active: r.bool("is_active"),
  });
}

// ----------------------------------------------------------- site content

export function parseFaq(values: RawValues) {
  const r = reader(values);
  return r.done({
    question_en: r.text("question_en", { required: true, max: 300 }),
    question_si: r.text("question_si", { required: true, max: 300 }),
    answer_en: r.text("answer_en", { required: true, max: 3000 }),
    answer_si: r.text("answer_si", { required: true, max: 3000 }),
    sort_order: r.int("sort_order", { min: -1000, max: 1000 }) ?? 0,
    is_published: r.bool("is_published"),
  });
}

export function parseTestimonial(values: RawValues) {
  const r = reader(values);
  const quoteEn = r.text("quote_en", { max: 1500 });
  const quoteSi = r.text("quote_si", { max: 1500 });
  if (!quoteEn && !quoteSi && !r.errors.quote_en && !r.errors.quote_si) {
    r.fail("quote_si", "Enter the quote in at least one language.");
  }
  const consent = r.bool("consent_recorded");
  const published = r.bool("is_published");
  if (published && !consent) {
    r.fail("is_published", "Record the student's or guardian's consent before publishing.");
  }

  return r.done({
    student_name: r.text("student_name", { required: true, max: 120 }),
    headline: r.text("headline", { max: 80 }),
    quote_en: quoteEn,
    quote_si: quoteSi,
    consent_recorded: consent,
    sort_order: r.int("sort_order", { min: -1000, max: 1000 }) ?? 0,
    is_published: published,
  });
}

export function parseGalleryItem(values: RawValues) {
  const r = reader(values);
  return r.done({
    caption_en: r.text("caption_en", { max: 200 }),
    caption_si: r.text("caption_si", { max: 200 }),
    taken_on: r.date("taken_on"),
    sort_order: r.int("sort_order", { min: -1000, max: 1000 }) ?? 0,
    is_published: r.bool("is_published"),
  });
}

/** Mirrors the `public-media` bucket limits (5 MB, these four types). */
export const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateImage(
  file: { type: string; size: number } | null,
): { ok: true; extension: string } | { ok: false; error: string } {
  if (!file || file.size === 0) return { ok: false, error: "Choose a photo to upload." };
  const extension = IMAGE_TYPES[file.type];
  if (!extension) return { ok: false, error: "Use a JPEG, PNG, WebP or AVIF image." };
  if (file.size > MAX_IMAGE_BYTES)
    return { ok: false, error: "The photo must be 5 MB or smaller." };
  return { ok: true, extension };
}

// ---------------------------------------------------------------- settings

/** One `site_settings` change: `value: null` means delete the row. */
export type SettingChange = { key: string; value: unknown };

export function parseSiteInfo(values: RawValues): Parsed<SettingChange[]> {
  const r = reader(values);
  const bioEn = r.text("teacher_bio_en", { max: 4000 });
  const bioSi = r.text("teacher_bio_si", { max: 4000 });
  const changes: SettingChange[] = [
    { key: "teacher.bio", value: bioEn || bioSi ? { en: bioEn, si: bioSi } : null },
    { key: "contact.phone", value: r.phone("contact_phone") },
    { key: "contact.whatsapp", value: r.phone("contact_whatsapp") },
    { key: "contact.email", value: r.email("contact_email") },
    { key: "contact.address", value: r.text("contact_address", { max: 300 }) },
    { key: "social.youtube", value: r.httpsUrl("social_youtube") },
    { key: "social.facebook", value: r.httpsUrl("social_facebook") },
  ];
  return r.done(changes);
}

export type StoredHighlight = { value: string; label_en: string | null; label_si: string | null };

export function parseHighlight(values: RawValues): Parsed<StoredHighlight> {
  const r = reader(values);
  const labelEn = r.text("label_en", { max: 120 });
  const labelSi = r.text("label_si", { max: 120 });
  if (!labelEn && !labelSi && !r.errors.label_en && !r.errors.label_si) {
    r.fail("label_si", "Enter a label in at least one language.");
  }
  if (!r.bool("verified")) {
    r.fail("verified", "Only verified results may be published. Confirm before adding.");
  }
  return r.done({
    value: r.text("value", { required: true, max: 20 }) ?? "",
    label_en: labelEn,
    label_si: labelSi,
  });
}

export type StoredResource = {
  title_en: string | null;
  title_si: string | null;
  url: string;
  kind: (typeof RESOURCE_KIND_OPTIONS)[number];
  grade: number | null;
};

export function parseResource(values: RawValues): Parsed<StoredResource> {
  const r = reader(values);
  const titleEn = r.text("title_en", { max: 160 });
  const titleSi = r.text("title_si", { max: 160 });
  if (!titleEn && !titleSi && !r.errors.title_en && !r.errors.title_si) {
    r.fail("title_si", "Enter a title in at least one language.");
  }
  return r.done({
    title_en: titleEn,
    title_si: titleSi,
    url: r.httpsUrl("url", { required: true }) ?? "",
    kind: r.oneOf("kind", RESOURCE_KIND_OPTIONS, { required: true }) ?? "link",
    grade: r.int("grade", { min: 6, max: 11 }),
  });
}

/** Back to the stored JSON shape, after the public parser has cleaned the list. */
export function highlightToStored(item: Highlight): StoredHighlight {
  return { value: item.value, label_en: item.label.en, label_si: item.label.si };
}

export function resourceToStored(item: FreeResource): StoredResource {
  return {
    title_en: item.title.en,
    title_si: item.title.si,
    url: item.url,
    kind: item.kind,
    grade: item.grade,
  };
}

/** Removes the item at `index`, or returns null when the index is out of range. */
export function removeAt<T>(items: readonly T[], index: number): T[] | null {
  if (!Number.isInteger(index) || index < 0 || index >= items.length) return null;
  return items.filter((_, i) => i !== index);
}

// ---------------------------------------------------------------- students

export const STUDENT_STATUSES = ["pending", "active", "suspended", "archived"] as const;

/** Staff-managed student fields: status, batch (grade + academic year) and admission number. */
export function parseStudentAdmin(values: RawValues) {
  const r = reader(values);
  const admissionNo = r.text("admission_no", { max: 30 });
  if (admissionNo && !/^[A-Za-z0-9][A-Za-z0-9/-]*$/.test(admissionNo)) {
    r.fail("admission_no", "Use letters, numbers, hyphens or slashes, e.g. SKM-2027-001.");
  }
  return r.done({
    status: r.oneOf("status", STUDENT_STATUSES, { required: true }),
    grade_id: r.uuid("grade_id", { required: true }),
    academic_year_id: r.uuid("academic_year_id", { required: true }),
    admission_no: admissionNo,
  });
}

export function parseStudentNote(values: RawValues) {
  const r = reader(values);
  return r.done({
    student_id: r.uuid("student_id", { required: true }),
    body: r.text("body", { required: true, max: 4000 }),
  });
}

/** Staff enrol a student directly (e.g. after a phone call). */
export function parseStaffEnrollment(values: RawValues) {
  const r = reader(values);
  return r.done({
    student_id: r.uuid("student_id", { required: true }),
    class_id: r.uuid("class_id", { required: true }),
    access_expires_on: r.date("access_expires_on"),
    review_note: r.text("review_note", { max: 500 }),
  });
}

/** List filters from the URL. Anything invalid is dropped rather than rejected. */
export function parseStudentFilters(params: Record<string, string | string[] | undefined>) {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = first(params.q).trim().slice(0, 100);
  const gradeRaw = first(params.grade);
  const grade =
    /^\d{1,2}$/.test(gradeRaw) && Number(gradeRaw) >= 6 && Number(gradeRaw) <= 11
      ? Number(gradeRaw)
      : null;
  const year = /^[0-9a-f-]{36}$/i.test(first(params.year)) ? first(params.year) : null;
  const statusRaw = first(params.status);
  const status = (STUDENT_STATUSES as readonly string[]).includes(statusRaw)
    ? (statusRaw as (typeof STUDENT_STATUSES)[number])
    : null;
  const pageRaw = Number(first(params.page));
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 && pageRaw <= 10000 ? pageRaw : 1;
  return { q, grade, year, status, page };
}

/**
 * Staff create a student who has no login (no Gmail, no phone sign-in). The guardian's phone is
 * the contact for reports; nothing here creates an authentication user.
 */
export function parseNewStudent(values: RawValues) {
  const r = reader(values);
  const admissionNo = r.text("admission_no", { max: 30 });
  if (admissionNo && !/^[A-Za-z0-9][A-Za-z0-9/-]*$/.test(admissionNo)) {
    r.fail("admission_no", "Use letters, numbers, hyphens or slashes, e.g. SKM-2027-001.");
  }
  const guardianPhone = r.phone("guardian_phone");
  if (!guardianPhone && !r.errors.guardian_phone) r.fail("guardian_phone", "Required.");
  return r.done({
    full_name: r.text("full_name", { required: true, max: 120 }),
    admission_no: admissionNo,
    grade_id: r.uuid("grade_id", { required: true }),
    academic_year_id: r.uuid("academic_year_id", { required: true }),
    school: r.text("school", { max: 160 }),
    student_phone: r.phone("student_phone"),
    guardian_name: r.text("guardian_name", { required: true, max: 120 }),
    guardian_relationship: r.text("guardian_relationship", { max: 40 }) ?? "parent",
    guardian_phone: guardianPhone,
    guardian_whatsapp: r.phone("guardian_whatsapp"),
    guardian_email: r.email("guardian_email"),
    confirm_duplicate: r.raw("confirm_duplicate") === "on",
  });
}
