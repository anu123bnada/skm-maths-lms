import { isUuid, reader, type Parsed, type RawValues } from "./form";
import {
  ASSESSMENT_TYPES,
  examKindFor,
  MARK_STATUSES,
  type AssessmentType,
  type MarkStatus,
} from "./paper-marks";

/**
 * Pure parsing for the teaching screens: attendance, results, announcements and
 * live sessions. Server actions call these, then write through the signed-in
 * user's client so RLS has the last word. Unit tested in teaching.test.ts.
 */

// ------------------------------------------------------------- Sri Lanka time

const COLOMBO_OFFSET_MINUTES = 330; // UTC+05:30, no daylight saving

/** "2026-11-20T18:30" typed in a datetime-local box (Sri Lanka time) -> ISO instant. */
export function colomboLocalToIso(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number) as number[];
  const ms = Date.UTC(y!, mo! - 1, d!, h!, mi!) - COLOMBO_OFFSET_MINUTES * 60_000;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  // Reject rolled-over dates such as 2026-02-31.
  const back = new Date(ms + COLOMBO_OFFSET_MINUTES * 60_000).toISOString().slice(0, 16);
  return back === value.trim() ? date.toISOString() : null;
}

/** ISO instant -> value for a datetime-local box, in Sri Lanka time. */
export function isoToColomboLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return "";
  return new Date(ms + COLOMBO_OFFSET_MINUTES * 60_000).toISOString().slice(0, 16);
}

function dateTime(r: ReturnType<typeof reader>, name: string, required = false): string | null {
  const value = r.raw(name);
  if (!value) {
    if (required) r.fail(name, "Required.");
    return null;
  }
  const iso = colomboLocalToIso(value);
  if (!iso) r.fail(name, "Enter a valid date and time.");
  return iso;
}

// --------------------------------------------------------------- attendance

export const ATTENDANCE_STATUSES = ["present", "late", "absent", "excused"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export type AttendanceSheet = {
  class_id: string;
  session_date: string;
  entries: { student_id: string; status: AttendanceStatus; note: string | null }[];
};

const MAX_SHEET_ROWS = 500;

export function parseAttendance(values: RawValues): Parsed<AttendanceSheet> {
  const r = reader(values);
  const class_id = r.uuid("class_id", { required: true });
  const session_date = r.date("date", { required: true });

  const entries: AttendanceSheet["entries"] = [];
  for (const key of Object.keys(values)) {
    if (!key.startsWith("status_")) continue;
    const student_id = key.slice("status_".length);
    if (!isUuid(student_id)) {
      r.fail("sheet", "The sheet contains an unknown student. Reload and try again.");
      continue;
    }
    const status = values[key]?.trim() ?? "";
    if (!(ATTENDANCE_STATUSES as readonly string[]).includes(status)) {
      r.fail("sheet", "Every student needs a valid status.");
      continue;
    }
    const note = (values[`note_${student_id}`] ?? "").trim();
    if (note.length > 300) r.fail("sheet", "Notes can be at most 300 characters.");
    entries.push({
      student_id,
      status: status as AttendanceStatus,
      note: note ? note.slice(0, 300) : null,
    });
  }
  if (entries.length === 0) r.fail("sheet", "There are no students to save.");
  if (entries.length > MAX_SHEET_ROWS) r.fail("sheet", "Too many students in one sheet.");

  return r.done({ class_id: class_id ?? "", session_date: session_date ?? "", entries });
}

// ------------------------------------------------------------------ results

export const EXAM_KINDS = ["monthly_paper", "term_test", "model_paper", "national_exam"] as const;
export type ExamKind = (typeof EXAM_KINDS)[number];
export const EXAM_KIND_LABEL: Record<ExamKind, string> = {
  monthly_paper: "Monthly paper",
  term_test: "Term test",
  model_paper: "Model paper",
  national_exam: "National exam",
};

export type ResultSheet = {
  class_id: string;
  title: string;
  exam_date: string;
  exam_kind: ExamKind;
  assessment_type: AssessmentType;
  topic: string | null;
  max_marks: number;
  pass_marks: number | null;
  is_published: boolean;
  entries: {
    student_id: string;
    marks: number | null;
    status: MarkStatus;
    /** Short teacher note, shown to the student once published. */
    feedback: string | null;
  }[];
};

const MARKS = /^\d{1,4}(\.\d{1,2})?$/;

/**
 * Sheet fields: `marks_<studentId>` (blank = nothing recorded, "0" = a real zero) and an
 * optional `status_<studentId>` (graded | absent | not_submitted). Absent and not-submitted
 * entries are stored without a mark; any number typed beside them is ignored.
 */
export function parseResults(values: RawValues): Parsed<ResultSheet> {
  const r = reader(values);
  const class_id = r.uuid("class_id", { required: true });
  const title = r.text("title", { required: true, max: 120 });
  const exam_date = r.date("exam_date", { required: true });
  const assessment_type = r.oneOf("assessment_type", ASSESSMENT_TYPES) ?? "custom";
  const kind = r.oneOf("exam_kind", EXAM_KINDS, { required: !values.assessment_type });
  const topic = r.text("topic", { max: 200 });
  const max_marks = r.money("max_marks", { required: true });
  if (max_marks !== null && (max_marks <= 0 || max_marks > 9999)) {
    r.fail("max_marks", "Enter a maximum between 1 and 9999.");
  }
  const pass_marks = r.money("pass_marks");
  if (pass_marks !== null && max_marks !== null && pass_marks > max_marks) {
    r.fail("pass_marks", `Cannot be more than ${max_marks}.`);
  }

  const studentIds = new Set<string>();
  for (const key of Object.keys(values)) {
    for (const prefix of ["marks_", "status_", "feedback_"]) {
      if (key.startsWith(prefix)) studentIds.add(key.slice(prefix.length));
    }
  }

  const entries: ResultSheet["entries"] = [];
  for (const student_id of studentIds) {
    const key = `marks_${student_id}`;
    const raw = (values[key] ?? "").trim();
    const statusRaw = (values[`status_${student_id}`] ?? "").trim() || "graded";
    if (!isUuid(student_id)) {
      if (raw || statusRaw !== "graded") {
        r.fail("sheet", "The sheet contains an unknown student. Reload and try again.");
      }
      continue;
    }
    if (!(MARK_STATUSES as readonly string[]).includes(statusRaw)) {
      r.fail(`status_${student_id}`, "Choose one of the listed options.");
      continue;
    }
    const status = statusRaw as MarkStatus;
    const feedbackRaw = (values[`feedback_${student_id}`] ?? "").trim();
    if (feedbackRaw.length > 500) {
      r.fail(`feedback_${student_id}`, "Feedback can be at most 500 characters.");
      continue;
    }
    const feedback = feedbackRaw === "" ? null : feedbackRaw;
    if (status !== "graded") {
      entries.push({ student_id, marks: null, status, feedback });
      continue;
    }
    if (!raw) continue; // blank = no result for this student
    if (!MARKS.test(raw)) {
      r.fail(key, "Enter marks such as 72 or 72.5.");
      continue;
    }
    const marks = Number(raw);
    if (max_marks !== null && marks > max_marks) {
      r.fail(key, `Cannot be more than ${max_marks}.`);
      continue;
    }
    entries.push({ student_id, marks, status, feedback });
  }
  if (entries.length === 0 && Object.keys(r.errors).length === 0) {
    r.fail("sheet", "Enter marks for at least one student.");
  }

  return r.done({
    class_id: class_id ?? "",
    title: title ?? "",
    exam_date: exam_date ?? "",
    assessment_type,
    exam_kind: kind ?? examKindFor(assessment_type),
    topic,
    max_marks: max_marks ?? 100,
    pass_marks,
    is_published: r.bool("is_published"),
    entries,
  });
}

// ------------------------------------------------------------ announcements

export const AUDIENCES = ["public", "students", "class", "grade"] as const;
export const PUBLISH_STATUSES = ["draft", "published", "archived"] as const;

export type AnnouncementInput = {
  audience: (typeof AUDIENCES)[number];
  class_id: string | null;
  grade_id: string | null;
  title_en: string;
  title_si: string;
  body_en: string | null;
  body_si: string | null;
  is_pinned: boolean;
  status: (typeof PUBLISH_STATUSES)[number];
  publish_at: string | null;
  expires_at: string | null;
};

export function parseAnnouncement(values: RawValues): Parsed<AnnouncementInput> {
  const r = reader(values);
  const audience = r.oneOf("audience", AUDIENCES, { required: true });
  const class_id = audience === "class" ? r.uuid("class_id", { required: true }) : null;
  const grade_id = audience === "grade" ? r.uuid("grade_id", { required: true }) : null;
  const title_en = r.text("title_en", { required: true, max: 140 });
  const title_si = r.text("title_si", { required: true, max: 140 });
  const body_en = r.text("body_en", { max: 4000 });
  const body_si = r.text("body_si", { max: 4000 });
  const status = r.oneOf("status", PUBLISH_STATUSES, { required: true });
  const publish_at = dateTime(r, "publish_at");
  const expires_at = dateTime(r, "expires_at");
  if (publish_at && expires_at && expires_at <= publish_at) {
    r.fail("expires_at", "Must be after the publish time.");
  }
  if (expires_at && !publish_at && new Date(expires_at).getTime() <= Date.now()) {
    r.fail("expires_at", "Must be in the future.");
  }

  return r.done({
    audience: audience ?? "students",
    class_id,
    grade_id,
    title_en: title_en ?? "",
    title_si: title_si ?? "",
    body_en,
    body_si,
    is_pinned: r.bool("is_pinned"),
    status: status ?? "draft",
    publish_at,
    expires_at,
  });
}

// ------------------------------------------------------------ live sessions

export const LIVE_STATUSES = ["scheduled", "live", "ended", "cancelled"] as const;

export type LiveSessionInput = {
  class_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  join_url: string | null;
  status: (typeof LIVE_STATUSES)[number];
  recording_lesson_id: string | null;
};

export function parseLiveSession(values: RawValues): Parsed<LiveSessionInput> {
  const r = reader(values);
  const class_id = r.uuid("class_id", { required: true });
  const title = r.text("title", { required: true, max: 140 });
  const starts_at = dateTime(r, "starts_at", true);
  const ends_at = dateTime(r, "ends_at", true);
  if (starts_at && ends_at && ends_at <= starts_at) {
    r.fail("ends_at", "Must be after the start time.");
  }
  const join_url = r.httpsUrl("join_url");
  const status = r.oneOf("status", LIVE_STATUSES, { required: true });
  const recording_lesson_id = r.uuid("recording_lesson_id");

  return r.done({
    class_id: class_id ?? "",
    title: title ?? "",
    starts_at: starts_at ?? "",
    ends_at: ends_at ?? "",
    join_url,
    status: status ?? "scheduled",
    recording_lesson_id,
  });
}

// ---------------------------------------------------------------- audit log

export const AUDIT_PAGE_SIZE = 50;
export const AUDIT_ACTIONS = ["INSERT", "UPDATE", "DELETE"] as const;

export type AuditFilters = { table: string; action: string; actor: string; page: number };

export function parseAuditFilters(
  raw: Record<string, string | string[] | undefined>,
): AuditFilters {
  const one = (k: string) => {
    const v = raw[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
  };
  const table = /^[a-z_]{1,64}$/.test(one("table")) ? one("table") : "";
  const action = (AUDIT_ACTIONS as readonly string[]).includes(one("action")) ? one("action") : "";
  const actor = isUuid(one("actor")) ? one("actor") : "";
  const page = /^\d{1,5}$/.test(one("page")) ? Math.max(1, Number(one("page"))) : 1;
  return { table, action, actor, page };
}

/** Column names whose value differs between old and new (never their values: they may be personal data). */
export function changedColumns(oldData: unknown, newData: unknown): string[] {
  if (!oldData || !newData || typeof oldData !== "object" || typeof newData !== "object") return [];
  const a = oldData as Record<string, unknown>;
  const b = newData as Record<string, unknown>;
  return Object.keys(b)
    .filter((k) => k !== "updated_at" && JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .sort();
}

// ------------------------------------------------------------ bank details

export type BankForm = { bank: string; branch: string; account_name: string; account_no: string };

/**
 * The account students are told to pay into. Nothing is invented: every field is
 * required, the word "placeholder" is refused, and the account number must be digits.
 */
export function parseBankForm(values: RawValues): Parsed<BankForm> {
  const r = reader(values);
  const field = (name: string, max: number) => {
    const value = r.text(name, { required: true, max });
    if (value && /placeholder/i.test(value)) r.fail(name, "Enter the real value.");
    return value ?? "";
  };
  const bank = field("bank", 80);
  const branch = field("branch", 80);
  const account_name = field("account_name", 120);
  const account_no = field("account_no", 30).replace(/[\s-]/g, "");
  if (account_no && !/^\d{6,20}$/.test(account_no)) {
    r.fail("account_no", "Use digits only, 6 to 20 of them.");
  }
  return r.done({ bank, branch, account_name, account_no });
}

// ----------------------------------------------------------- qualifications

export const MAX_QUALIFICATIONS = 12;
export type QualificationEntry = { en: string; si: string };

/**
 * Two boxes, one qualification per line; line N of each box is the same entry in
 * the two languages. Stored as `site_settings['teacher.qualifications']`, an array
 * of { en, si } that the public About page already reads. Nothing is invented:
 * blank lines are dropped and the word "placeholder" is refused.
 */
export function parseQualificationsForm(values: RawValues): Parsed<QualificationEntry[]> {
  const r = reader(values);
  const lines = (name: string) => (values[name] ?? "").split(/\r?\n/).map((l) => l.trim());
  const en = lines("qualifications_en");
  const si = lines("qualifications_si");
  const entries: QualificationEntry[] = [];
  for (let i = 0; i < Math.max(en.length, si.length); i++) {
    const e = en[i] ?? "";
    const s = si[i] ?? "";
    if (!e && !s) continue;
    if (e.length > 160 || s.length > 160) {
      r.fail(
        e.length > 160 ? "qualifications_en" : "qualifications_si",
        "Use at most 160 characters per line.",
      );
    }
    if (/placeholder/i.test(e) || /placeholder/i.test(s)) {
      r.fail("qualifications_en", "Enter real qualifications only.");
    }
    entries.push({ en: e, si: s });
  }
  if (entries.length > MAX_QUALIFICATIONS) {
    r.fail("qualifications_en", `At most ${MAX_QUALIFICATIONS} entries.`);
  }
  return r.done(entries);
}
