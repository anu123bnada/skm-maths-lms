import "server-only";

import { getSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * Read models for the admin screens. Queries run as the signed-in staff
 * member, so RLS (the `*_staff_all` policies) returns every row, including
 * drafts. Unlike the public loaders these throw on failure: a staff member
 * editing content must not be shown an empty list that looks real.
 */

type Row = Record<string, unknown>;

async function rows(
  label: string,
  run: (
    s: Awaited<ReturnType<typeof createClient>>,
  ) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<Row[]> {
  const supabase = await createClient();
  const { data, error } = await run(supabase);
  if (error) {
    console.error(`[admin-data] ${label}`, error);
    throw new Error(`Could not load ${label}.`);
  }
  return Array.isArray(data) ? (data as Row[]) : data ? [data as Row] : [];
}

function one(value: unknown): Row | null {
  if (Array.isArray(value)) return (value[0] as Row | undefined) ?? null;
  return value && typeof value === "object" ? (value as Row) : null;
}

const s = (value: unknown): string => (typeof value === "string" ? value : "");
const sn = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

export type Option = { value: string; label: string };

export async function getClassFormOptions(): Promise<{
  years: Option[];
  grades: Option[];
  venues: Option[];
}> {
  const [years, grades, venues] = await Promise.all([
    rows("academic years", (db) =>
      db
        .from("academic_years")
        .select("id, label, is_current")
        .order("starts_on", { ascending: false }),
    ),
    rows("grades", (db) => db.from("grades").select("id, level").order("level")),
    rows("venues", (db) => db.from("venues").select("id, name, town, is_active").order("name")),
  ]);
  return {
    years: years.map((y) => ({
      value: s(y.id),
      label: `${s(y.label)}${y.is_current ? " (current)" : ""}`,
    })),
    grades: grades.map((g) => ({ value: s(g.id), label: `Grade ${String(g.level)}` })),
    venues: venues.map((v) => ({
      value: s(v.id),
      label: `${s(v.name)}, ${s(v.town)}${v.is_active ? "" : " (inactive)"}`,
    })),
  };
}

export type AdminClassRow = {
  id: string;
  slug: string;
  titleEn: string;
  titleSi: string;
  gradeLevel: number | null;
  mode: string;
  status: string;
  venue: string | null;
  sessions: number;
};

export async function listClasses(): Promise<AdminClassRow[]> {
  const data = await rows("classes", (db) =>
    db
      .from("classes")
      .select(
        "id, slug, title_en, title_si, mode, status, grades ( level ), venues ( name, town ), class_schedules ( id )",
      )
      .order("slug"),
  );
  return data
    .map((row) => {
      const venue = one(row.venues);
      const level = Number(one(row.grades)?.level);
      return {
        id: s(row.id),
        slug: s(row.slug),
        titleEn: s(row.title_en),
        titleSi: s(row.title_si),
        gradeLevel: Number.isInteger(level) ? level : null,
        mode: s(row.mode),
        status: s(row.status),
        venue: venue ? `${s(venue.name)}, ${s(venue.town)}` : null,
        sessions: Array.isArray(row.class_schedules) ? row.class_schedules.length : 0,
      };
    })
    .sort((a, b) => (a.gradeLevel ?? 99) - (b.gradeLevel ?? 99) || a.slug.localeCompare(b.slug));
}

export type AdminSchedule = {
  id: string;
  day: number;
  startsAt: string;
  endsAt: string;
  noteEn: string | null;
  noteSi: string | null;
};

export type AdminFeePlan = {
  id: string;
  classId: string;
  classLabel: string;
  name: string;
  monthlyFee: number;
  admissionFee: number;
  validFrom: string;
  validUntil: string | null;
  isActive: boolean;
};

export type AdminClass = {
  values: Record<string, string>;
  schedules: AdminSchedule[];
  feePlans: AdminFeePlan[];
};

/** A class with its values shaped for the form (all strings), or null if it does not exist. */
export async function getClass(id: string): Promise<AdminClass | null> {
  const data = await rows("class", (db) =>
    db
      .from("classes")
      .select(
        `id, academic_year_id, grade_id, venue_id, slug, title_en, title_si, description_en,
         description_si, mode, medium, capacity, status,
         class_schedules ( id, day_of_week, starts_at, ends_at, note_en, note_si ),
         fee_plans ( id, name, monthly_fee_lkr, admission_fee_lkr, valid_from, valid_until, is_active )`,
      )
      .eq("id", id)
      .maybeSingle(),
  );
  const row = data[0];
  if (!row) return null;

  const values: Record<string, string> = {};
  for (const key of [
    "id",
    "academic_year_id",
    "grade_id",
    "venue_id",
    "slug",
    "title_en",
    "title_si",
    "description_en",
    "description_si",
    "mode",
    "medium",
    "capacity",
    "status",
  ]) {
    const value = row[key];
    values[key] = value === null || value === undefined ? "" : String(value);
  }

  const schedules = (Array.isArray(row.class_schedules) ? (row.class_schedules as Row[]) : [])
    .map((sch) => ({
      id: s(sch.id),
      day: Number(sch.day_of_week),
      startsAt: s(sch.starts_at).slice(0, 5),
      endsAt: s(sch.ends_at).slice(0, 5),
      noteEn: sn(sch.note_en),
      noteSi: sn(sch.note_si),
    }))
    .sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7) || a.startsAt.localeCompare(b.startsAt));

  const feePlans = (Array.isArray(row.fee_plans) ? (row.fee_plans as Row[]) : []).map((fp) =>
    toFeePlan(fp, s(row.id), s(row.title_en)),
  );

  return { values, schedules, feePlans };
}

function toFeePlan(row: Row, classId: string, classLabel: string): AdminFeePlan {
  return {
    id: s(row.id),
    classId,
    classLabel,
    name: s(row.name),
    monthlyFee: Number(row.monthly_fee_lkr),
    admissionFee: Number(row.admission_fee_lkr),
    validFrom: s(row.valid_from),
    validUntil: sn(row.valid_until),
    isActive: row.is_active === true,
  };
}

export async function listFeePlans(): Promise<AdminFeePlan[]> {
  const data = await rows("fee plans", (db) =>
    db
      .from("fee_plans")
      .select(
        "id, class_id, name, monthly_fee_lkr, admission_fee_lkr, valid_from, valid_until, is_active, classes ( title_en )",
      )
      .order("valid_from", { ascending: false }),
  );
  return data.map((row) => toFeePlan(row, s(row.class_id), s(one(row.classes)?.title_en)));
}

export async function listClassOptions(): Promise<Option[]> {
  const data = await listClasses();
  return data.map((c) => ({
    value: c.id,
    label: `${c.gradeLevel ? `G${c.gradeLevel} · ` : ""}${c.titleEn}${c.status === "published" ? "" : ` (${c.status})`}`,
  }));
}

export type AdminVenue = {
  id: string;
  name: string;
  town: string;
  address: string | null;
  mapUrl: string | null;
  isActive: boolean;
};

export async function listVenues(): Promise<AdminVenue[]> {
  const data = await rows("venues", (db) =>
    db.from("venues").select("id, name, town, address, map_url, is_active").order("name"),
  );
  return data.map((row) => ({
    id: s(row.id),
    name: s(row.name),
    town: s(row.town),
    address: sn(row.address),
    mapUrl: sn(row.map_url),
    isActive: row.is_active === true,
  }));
}

/** Raw rows with every column as a form-ready string, for inline edit forms. */
function asValues(row: Row): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    if (value === null || value === undefined) values[key] = "";
    else if (typeof value === "boolean") values[key] = value ? "on" : "";
    else if (typeof value !== "object") values[key] = String(value);
  }
  return values;
}

export async function listFaqs(): Promise<Record<string, string>[]> {
  const data = await rows("FAQs", (db) =>
    db
      .from("faqs")
      .select("id, question_en, question_si, answer_en, answer_si, sort_order, is_published")
      .order("sort_order")
      .order("created_at"),
  );
  return data.map(asValues);
}

export async function listTestimonials(): Promise<Record<string, string>[]> {
  const data = await rows("testimonials", (db) =>
    db
      .from("testimonials")
      .select(
        "id, student_name, headline, quote_en, quote_si, consent_recorded, sort_order, is_published",
      )
      .order("sort_order")
      .order("created_at"),
  );
  return data.map(asValues);
}

export function publicMediaUrl(path: string): string {
  return `${getSupabaseEnv().url}/storage/v1/object/public/public-media/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export async function listGallery(): Promise<(Record<string, string> & { imageUrl: string })[]> {
  const data = await rows("gallery", (db) =>
    db
      .from("gallery_items")
      .select("id, image_path, caption_en, caption_si, taken_on, sort_order, is_published")
      .order("sort_order")
      .order("created_at", { ascending: false }),
  );
  return data.map((row) => ({ ...asValues(row), imageUrl: publicMediaUrl(s(row.image_path)) }));
}

export type AdminMessage = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  message: string;
  isHandled: boolean;
  createdAt: string;
};

export async function listMessages(): Promise<AdminMessage[]> {
  const data = await rows("messages", (db) =>
    db
      .from("contact_messages")
      .select("id, full_name, phone, email, message, is_handled, created_at")
      .order("is_handled")
      .order("created_at", { ascending: false })
      .limit(200),
  );
  return data.map((row) => ({
    id: s(row.id),
    fullName: s(row.full_name),
    phone: sn(row.phone),
    email: sn(row.email),
    message: s(row.message),
    isHandled: row.is_handled === true,
    createdAt: s(row.created_at),
  }));
}

export async function getSettings(): Promise<Map<string, unknown>> {
  const data = await rows("settings", (db) => db.from("site_settings").select("key, value"));
  return new Map(data.map((row) => [s(row.key), row.value]));
}

// ---------------------------------------------------------------- students

export const STUDENT_PAGE_SIZE = 25;

export type StudentListRow = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  admissionNo: string | null;
  gradeLevel: number | null;
  academicYear: string | null;
  status: string;
  school: string | null;
  createdAt: string;
  activeEnrollments: number;
  pendingEnrollments: number;
};

/** Paged, filtered student list via the search_students() RPC (runs under RLS). */
export async function searchStudents(filters: {
  q: string;
  grade: number | null;
  year: string | null;
  status: string | null;
  page: number;
}): Promise<{ rows: StudentListRow[]; total: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_students", {
    p_query: filters.q || null,
    p_grade: filters.grade,
    p_academic_year_id: filters.year,
    p_status: filters.status,
    p_limit: STUDENT_PAGE_SIZE,
    p_offset: (filters.page - 1) * STUDENT_PAGE_SIZE,
  });
  if (error) {
    console.error("[admin-data] students", error);
    throw new Error("Could not load students.");
  }
  const list = (Array.isArray(data) ? data : []) as Row[];
  return {
    total: list.length > 0 ? Number(list[0]!.total_count) : 0,
    rows: list.map((row) => ({
      id: s(row.id),
      fullName: s(row.full_name),
      email: sn(row.email),
      phone: sn(row.phone),
      admissionNo: sn(row.admission_no),
      gradeLevel: row.grade_level === null ? null : Number(row.grade_level),
      academicYear: sn(row.academic_year),
      status: s(row.status),
      school: sn(row.school),
      createdAt: s(row.created_at),
      activeEnrollments: Number(row.active_enrollments),
      pendingEnrollments: Number(row.pending_enrollments),
    })),
  };
}

export type AdminEnrollment = {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  classTitle: string;
  classGrade: number | null;
  status: "pending" | "active" | "paused" | "cancelled" | "completed";
  enrolledOn: string;
  endedOn: string | null;
  accessExpiresOn: string | null;
  requestNote: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  events: {
    fromStatus: string | null;
    toStatus: string;
    note: string | null;
    at: string;
    expires: string | null;
  }[];
};

const ENROLLMENT_SELECT = `id, student_id, class_id, status, enrolled_on, ended_on, access_expires_on,
  request_note, review_note, reviewed_at, created_at,
  students ( profiles ( full_name ) ),
  classes ( title_en, grades ( level ) ),
  enrollment_events ( from_status, to_status, note, created_at, access_expires_on )`;

function toEnrollment(row: Row): AdminEnrollment {
  const cls = one(row.classes);
  const level = Number(one(cls?.grades)?.level);
  return {
    id: s(row.id),
    studentId: s(row.student_id),
    studentName: s(one(one(row.students)?.profiles)?.full_name),
    classId: s(row.class_id),
    classTitle: s(cls?.title_en),
    classGrade: Number.isInteger(level) ? level : null,
    status: s(row.status) as AdminEnrollment["status"],
    enrolledOn: s(row.enrolled_on),
    endedOn: sn(row.ended_on),
    accessExpiresOn: sn(row.access_expires_on),
    requestNote: sn(row.request_note),
    reviewNote: sn(row.review_note),
    reviewedAt: sn(row.reviewed_at),
    createdAt: s(row.created_at),
    events: (Array.isArray(row.enrollment_events) ? (row.enrollment_events as Row[]) : [])
      .map((e) => ({
        fromStatus: sn(e.from_status),
        toStatus: s(e.to_status),
        note: sn(e.note),
        at: s(e.created_at),
        expires: sn(e.access_expires_on),
      }))
      .sort((a, b) => a.at.localeCompare(b.at)),
  };
}

export const ENROLLMENT_PAGE_SIZE = 25;

export async function listEnrollments(filters: {
  status: string | null;
  classId: string | null;
  page: number;
}): Promise<{ rows: AdminEnrollment[]; total: number }> {
  const supabase = await createClient();
  let query = supabase
    .from("enrollments")
    .select(ENROLLMENT_SELECT, { count: "exact" })
    .order("created_at", { ascending: filters.status === "pending" })
    .range((filters.page - 1) * ENROLLMENT_PAGE_SIZE, filters.page * ENROLLMENT_PAGE_SIZE - 1);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.classId) query = query.eq("class_id", filters.classId);
  const { data, error, count } = await query;
  if (error) {
    console.error("[admin-data] enrollments", error);
    throw new Error("Could not load enrolments.");
  }
  return { rows: ((data ?? []) as Row[]).map(toEnrollment), total: count ?? 0 };
}

export type StudentDetail = {
  values: Record<string, string>;
  fullName: string;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  school: string | null;
  district: string | null;
  status: string;
  privacyVersion: string | null;
  privacyAcceptedAt: string | null;
  guardianConsentAt: string | null;
  onboardedAt: string | null;
  createdAt: string;
  guardians: {
    id: string;
    fullName: string;
    relationship: string;
    phone: string;
    email: string | null;
    isPrimary: boolean;
  }[];
  notes: { id: string; body: string; author: string; at: string }[];
  enrollments: AdminEnrollment[];
};

export async function getStudentDetail(id: string): Promise<StudentDetail | null> {
  const data = await rows("student", (db) =>
    db
      .from("students")
      .select(
        `id, status, admission_no, grade_id, academic_year_id, school, district, whatsapp_phone,
         privacy_version, privacy_accepted_at, guardian_consent_at, onboarded_at, created_at,
         profiles ( full_name, email, phone ),
         guardians ( id, full_name, relationship, phone, email, is_primary ),
         student_notes ( id, body, created_at, profiles ( full_name ) )`,
      )
      .eq("id", id)
      .maybeSingle(),
  );
  const row = data[0];
  if (!row) return null;

  const enrollments = await rows("student enrolments", (db) =>
    db
      .from("enrollments")
      .select(ENROLLMENT_SELECT)
      .eq("student_id", id)
      .order("created_at", { ascending: false }),
  );
  const profile = one(row.profiles);

  return {
    values: {
      id: s(row.id),
      status: s(row.status),
      grade_id: s(row.grade_id),
      academic_year_id: s(row.academic_year_id),
      admission_no: s(row.admission_no),
    },
    fullName: s(profile?.full_name),
    email: sn(profile?.email),
    phone: sn(profile?.phone),
    whatsapp: sn(row.whatsapp_phone),
    school: sn(row.school),
    district: sn(row.district),
    status: s(row.status),
    privacyVersion: sn(row.privacy_version),
    privacyAcceptedAt: sn(row.privacy_accepted_at),
    guardianConsentAt: sn(row.guardian_consent_at),
    onboardedAt: sn(row.onboarded_at),
    createdAt: s(row.created_at),
    guardians: (Array.isArray(row.guardians) ? (row.guardians as Row[]) : []).map((g) => ({
      id: s(g.id),
      fullName: s(g.full_name),
      relationship: s(g.relationship),
      phone: s(g.phone),
      email: sn(g.email),
      isPrimary: g.is_primary === true,
    })),
    notes: (Array.isArray(row.student_notes) ? (row.student_notes as Row[]) : [])
      .map((n) => ({
        id: s(n.id),
        body: s(n.body),
        author: s(one(n.profiles)?.full_name),
        at: s(n.created_at),
      }))
      .sort((a, b) => b.at.localeCompare(a.at)),
    enrollments: enrollments.map(toEnrollment),
  };
}

export type AuditEntry = {
  action: string;
  table: string;
  at: string;
  actor: string;
  changed: string[];
};

/** Admin-only (RLS returns nothing to staff). Changes to the student row, profile and guardians. */
export async function getStudentAudit(
  studentId: string,
  guardianIds: string[],
): Promise<AuditEntry[]> {
  const ids = [studentId, ...guardianIds];
  const data = await rows("audit log", (db) =>
    db
      .from("audit_logs")
      .select("action, table_name, created_at, old_data, new_data, profiles ( full_name )")
      .in("table_name", ["students", "profiles", "guardians"])
      .in("record_id", ids)
      .order("created_at", { ascending: false })
      .limit(50),
  );
  return data.map((row) => {
    const before = (one(row.old_data) ?? {}) as Row;
    const after = (one(row.new_data) ?? {}) as Row;
    const changed =
      row.action === "UPDATE"
        ? Object.keys(after).filter(
            (k) => k !== "updated_at" && JSON.stringify(after[k]) !== JSON.stringify(before[k]),
          )
        : [];
    return {
      action: s(row.action),
      table: s(row.table_name),
      at: s(row.created_at),
      actor: s(one(row.profiles)?.full_name) || "System",
      changed,
    };
  });
}
