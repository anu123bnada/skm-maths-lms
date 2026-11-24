import "server-only";

import { createClient } from "@/lib/supabase/server";

import {
  MARK_STATUSES,
  summarise,
  type MarkEntry,
  type MarkStatus,
  type PaperSummary,
} from "./paper-marks";
import { AUDIT_PAGE_SIZE, changedColumns, type AuditFilters } from "./teaching";

/**
 * Read models for the teaching screens. Every query runs as the signed-in
 * staff member under RLS and throws on failure, so a broken query never looks
 * like an empty list.
 */

type Row = Record<string, unknown>;
type Db = Awaited<ReturnType<typeof createClient>>;

const s = (v: unknown): string => (typeof v === "string" ? v : "");
const sn = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const n = (v: unknown): number => (typeof v === "number" ? v : Number(v ?? 0));

async function run(
  label: string,
  query: PromiseLike<{ data: unknown; error: unknown; count?: number | null }>,
): Promise<{ rows: Row[]; count: number | null }> {
  const { data, error, count } = await query;
  if (error) {
    console.error(`[admin-teaching] ${label}`, error);
    throw new Error(`Could not load ${label}.`);
  }
  return { rows: Array.isArray(data) ? (data as Row[]) : [], count: count ?? null };
}

async function countOf(
  label: string,
  query: PromiseLike<{ data: unknown; error: unknown; count?: number | null }>,
): Promise<number> {
  return (await run(label, query)).count ?? 0;
}

// ------------------------------------------------------------------ classes

export type ClassOption = { id: string; title: string; gradeId: string; status: string };

export async function listClassOptions(): Promise<ClassOption[]> {
  const db = await createClient();
  const { rows } = await run(
    "classes",
    db
      .from("classes")
      .select("id, title_en, grade_id, status, academic_years(label)")
      .order("title_en"),
  );
  return rows.map((c) => {
    const year = Array.isArray(c.academic_years) ? c.academic_years[0] : c.academic_years;
    const label = year && typeof year === "object" ? s((year as Row).label) : "";
    return {
      id: s(c.id),
      title: `${s(c.title_en)}${label ? ` (${label})` : ""}`,
      gradeId: s(c.grade_id),
      status: s(c.status),
    };
  });
}

export async function listGradeOptions(): Promise<{ value: string; label: string }[]> {
  const db = await createClient();
  const { rows } = await run("grades", db.from("grades").select("id, level").order("level"));
  return rows.map((g) => ({ value: s(g.id), label: `Grade ${n(g.level)}` }));
}

export type RosterStudent = { id: string; name: string; admissionNo: string | null };

/** Students with an active enrolment in the class, sorted by name. */
export async function listActiveRoster(db: Db, classId: string): Promise<RosterStudent[]> {
  const { rows } = await run(
    "class roster",
    db
      .from("enrollments")
      .select("student_id, students(admission_no, profiles(full_name))")
      .eq("class_id", classId)
      .eq("status", "active"),
  );
  return rows
    .map((e) => {
      const st = Array.isArray(e.students) ? e.students[0] : e.students;
      const row = (st ?? {}) as Row;
      const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      return {
        id: s(e.student_id),
        name: s((prof as Row | undefined)?.full_name) || "(no name)",
        admissionNo: sn(row.admission_no),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getRoster(classId: string): Promise<RosterStudent[]> {
  return listActiveRoster(await createClient(), classId);
}

// --------------------------------------------------------------- attendance

export async function getAttendanceFor(
  classId: string,
  date: string,
): Promise<Map<string, { status: string; note: string | null }>> {
  const db = await createClient();
  const { rows } = await run(
    "attendance",
    db
      .from("attendance")
      .select("student_id, status, note")
      .eq("class_id", classId)
      .eq("session_date", date),
  );
  return new Map(rows.map((a) => [s(a.student_id), { status: s(a.status), note: sn(a.note) }]));
}

// ------------------------------------------------------------------ results

export type ExamSummary = {
  title: string;
  examDate: string;
  examKind: string;
  assessmentType: string;
  topic: string | null;
  maxMarks: number;
  passMarks: number | null;
  /** Rows entered, of every status. */
  entered: number;
  published: number;
  summary: PaperSummary;
  /** Mean percentage of graded papers only (absent / not submitted excluded). */
  average: number | null;
};

const statusOf = (v: unknown): MarkStatus =>
  (MARK_STATUSES as readonly string[]).includes(String(v)) ? (v as MarkStatus) : "graded";
const nn = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

export async function listExams(classId: string): Promise<ExamSummary[]> {
  const db = await createClient();
  const { rows } = await run(
    "results",
    db
      .from("results")
      .select(
        "title, exam_date, exam_kind, assessment_type, topic, marks, mark_status, max_marks, pass_marks, is_published",
      )
      .eq("class_id", classId)
      .order("exam_date", { ascending: false })
      .limit(2000),
  );
  const groups = new Map<
    string,
    Omit<ExamSummary, "summary" | "average"> & { entries: MarkEntry[] }
  >();
  for (const r of rows) {
    const key = `${s(r.title)}|${s(r.exam_date)}`;
    const g = groups.get(key) ?? {
      title: s(r.title),
      examDate: s(r.exam_date),
      examKind: s(r.exam_kind),
      assessmentType: s(r.assessment_type) || "custom",
      topic: sn(r.topic),
      maxMarks: n(r.max_marks),
      passMarks: nn(r.pass_marks),
      entered: 0,
      published: 0,
      entries: [],
    };
    g.entered += 1;
    g.entries.push({
      status: statusOf(r.mark_status),
      marks: nn(r.marks),
      maxMarks: n(r.max_marks),
      passMarks: nn(r.pass_marks),
    });
    if (r.is_published === true) g.published += 1;
    groups.set(key, g);
  }
  return [...groups.values()].map(({ entries, ...g }) => {
    const summary = summarise(entries);
    return { ...g, summary, average: summary.averagePercent };
  });
}

export type ExamMarkEntry = {
  marks: number | null;
  status: MarkStatus;
  feedback: string | null;
};

export async function getExamMarks(
  classId: string,
  title: string,
  examDate: string,
): Promise<{
  marks: Map<string, ExamMarkEntry>;
  meta: {
    examKind: string;
    assessmentType: string;
    topic: string | null;
    maxMarks: number;
    passMarks: number | null;
    published: boolean;
  } | null;
}> {
  const db = await createClient();
  const { rows } = await run(
    "exam marks",
    db
      .from("results")
      .select(
        "student_id, marks, mark_status, teacher_feedback, max_marks, pass_marks, exam_kind, assessment_type, topic, is_published",
      )
      .eq("class_id", classId)
      .eq("title", title)
      .eq("exam_date", examDate),
  );
  const first = rows[0];
  return {
    marks: new Map(
      rows.map((r) => [
        s(r.student_id),
        { marks: nn(r.marks), status: statusOf(r.mark_status), feedback: sn(r.teacher_feedback) },
      ]),
    ),
    meta: first
      ? {
          examKind: s(first.exam_kind),
          assessmentType: s(first.assessment_type) || "custom",
          topic: sn(first.topic),
          maxMarks: n(first.max_marks),
          passMarks: nn(first.pass_marks),
          published: rows.every((r) => r.is_published === true),
        }
      : null,
  };
}

export type ResultRevision = {
  id: number;
  studentId: string;
  studentName: string;
  action: string;
  oldMarks: number | null;
  newMarks: number | null;
  oldStatus: string;
  newStatus: string | null;
  oldMax: number;
  newMax: number | null;
  changedBy: string;
  changedAt: string;
};

/** Edits to already-published marks for one exam, newest first. */
export async function listExamRevisions(
  classId: string,
  title: string,
  examDate: string,
): Promise<ResultRevision[]> {
  const db = await createClient();
  const { rows } = await run(
    "mark revisions",
    db
      .from("result_revisions")
      .select(
        "id, student_id, action, old_marks, new_marks, old_status, new_status, old_max_marks, new_max_marks, changed_at, changed_by",
      )
      .eq("class_id", classId)
      .eq("title", title)
      .eq("exam_date", examDate)
      .order("id", { ascending: false })
      .limit(100),
  );
  const profileIds = [...new Set(rows.flatMap((r) => [s(r.student_id), s(r.changed_by)]))].filter(
    Boolean,
  );
  const names = new Map<string, string>();
  if (profileIds.length) {
    const people = await run(
      "revision names",
      db.from("profiles").select("id, full_name").in("id", profileIds),
    );
    for (const p of people.rows) names.set(s(p.id), s(p.full_name));
  }
  return rows.map((r) => ({
    id: n(r.id),
    studentId: s(r.student_id),
    studentName: names.get(s(r.student_id)) || s(r.student_id).slice(0, 8),
    action: s(r.action),
    oldMarks: nn(r.old_marks),
    newMarks: nn(r.new_marks),
    oldStatus: s(r.old_status),
    newStatus: sn(r.new_status),
    oldMax: n(r.old_max_marks),
    newMax: nn(r.new_max_marks),
    changedBy: names.get(s(r.changed_by)) || "—",
    changedAt: s(r.changed_at),
  }));
}

// ------------------------------------------------------------ announcements

export type AdminAnnouncement = {
  id: string;
  audience: string;
  classId: string | null;
  gradeId: string | null;
  titleEn: string;
  titleSi: string;
  bodyEn: string | null;
  bodySi: string | null;
  isPinned: boolean;
  status: string;
  publishAt: string | null;
  expiresAt: string | null;
  createdAt: string;
};

function toAnnouncement(a: Row): AdminAnnouncement {
  return {
    id: s(a.id),
    audience: s(a.audience),
    classId: sn(a.class_id),
    gradeId: sn(a.grade_id),
    titleEn: s(a.title_en),
    titleSi: s(a.title_si),
    bodyEn: sn(a.body_en),
    bodySi: sn(a.body_si),
    isPinned: a.is_pinned === true,
    status: s(a.status),
    publishAt: sn(a.publish_at),
    expiresAt: sn(a.expires_at),
    createdAt: s(a.created_at),
  };
}

export async function listAnnouncements(): Promise<AdminAnnouncement[]> {
  const db = await createClient();
  const { rows } = await run(
    "announcements",
    db.from("announcements").select("*").order("created_at", { ascending: false }).limit(200),
  );
  return rows.map(toAnnouncement);
}

export async function getAnnouncement(id: string): Promise<AdminAnnouncement | null> {
  const db = await createClient();
  const { rows } = await run("announcement", db.from("announcements").select("*").eq("id", id));
  return rows[0] ? toAnnouncement(rows[0]) : null;
}

// ------------------------------------------------------------ live sessions

export type AdminLiveSession = {
  id: string;
  classId: string;
  className: string;
  title: string;
  startsAt: string;
  endsAt: string;
  joinUrl: string | null;
  status: string;
  recordingLessonId: string | null;
};

function toLive(l: Row): AdminLiveSession {
  const cls = Array.isArray(l.classes) ? l.classes[0] : l.classes;
  return {
    id: s(l.id),
    classId: s(l.class_id),
    className: cls && typeof cls === "object" ? s((cls as Row).title_en) : "",
    title: s(l.title),
    startsAt: s(l.starts_at),
    endsAt: s(l.ends_at),
    joinUrl: sn(l.join_url),
    status: s(l.status),
    recordingLessonId: sn(l.recording_lesson_id),
  };
}

export async function listLiveSessions(): Promise<AdminLiveSession[]> {
  const db = await createClient();
  const { rows } = await run(
    "live sessions",
    db
      .from("live_sessions")
      .select("*, classes(title_en)")
      .order("starts_at", { ascending: false })
      .limit(200),
  );
  return rows.map(toLive);
}

export async function getLiveSession(id: string): Promise<AdminLiveSession | null> {
  const db = await createClient();
  const { rows } = await run(
    "live session",
    db.from("live_sessions").select("*, classes(title_en)").eq("id", id),
  );
  return rows[0] ? toLive(rows[0]) : null;
}

export async function listLessonOptions(): Promise<
  { value: string; label: string; classId: string }[]
> {
  const db = await createClient();
  const { rows } = await run(
    "lessons",
    db
      .from("lessons")
      .select("id, title_en, class_id, billing_month")
      .order("billing_month", { ascending: false })
      .limit(500),
  );
  return rows.map((l) => ({
    value: s(l.id),
    label: `${s(l.title_en)} (${s(l.billing_month).slice(0, 7)})`,
    classId: s(l.class_id),
  }));
}

// ---------------------------------------------------------------- audit log

export type AuditRow = {
  id: number;
  actor: string | null;
  action: string;
  table: string;
  recordId: string | null;
  createdAt: string;
  changed: string[];
};

export async function searchAuditLog(
  filters: AuditFilters,
): Promise<{ rows: AuditRow[]; total: number; tables: string[] }> {
  const db = await createClient();
  let query = db
    .from("audit_logs")
    .select(
      "id, actor_id, action, table_name, record_id, old_data, new_data, created_at, profiles(full_name, email)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (filters.table) query = query.eq("table_name", filters.table);
  if (filters.action) query = query.eq("action", filters.action);
  if (filters.actor) query = query.eq("actor_id", filters.actor);
  const from = (filters.page - 1) * AUDIT_PAGE_SIZE;
  const { rows, count } = await run("audit log", query.range(from, from + AUDIT_PAGE_SIZE - 1));

  const tablesRes = await run(
    "audit tables",
    db.from("audit_logs").select("table_name").order("table_name").limit(1000),
  );

  return {
    total: count ?? 0,
    tables: [...new Set(tablesRes.rows.map((t) => s(t.table_name)))],
    rows: rows.map((r) => {
      const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
      const prof = (p ?? {}) as Row;
      return {
        id: n(r.id),
        actor: sn(prof.full_name) ?? sn(prof.email) ?? sn(r.actor_id),
        action: s(r.action),
        table: s(r.table_name),
        recordId: sn(r.record_id),
        createdAt: s(r.created_at),
        changed: changedColumns(r.old_data, r.new_data),
      };
    }),
  };
}

// ---------------------------------------------------------------- dashboard

export type DashboardMetrics = {
  activeStudents: number;
  pendingStudents: number;
  pendingEnrollments: number;
  activeEnrollments: number;
  paymentsToVerify: number;
  invoicesUnpaid: number;
  newMessages: number;
  publishedClasses: number;
  upcomingLive: { id: string; title: string; startsAt: string; className: string }[];
  attendanceToday: number;
  unpublishedResults: number;
};

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  const db = await createClient();
  const head = { count: "exact", head: true } as const;
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const [
    activeStudents,
    pendingStudents,
    pendingEnrollments,
    activeEnrollments,
    paymentsToVerify,
    invoicesUnpaid,
    newMessages,
    publishedClasses,
    attendanceToday,
    unpublishedResults,
    live,
  ] = await Promise.all([
    countOf("students", db.from("students").select("id", head).eq("status", "active")),
    countOf("pending students", db.from("students").select("id", head).eq("status", "pending")),
    countOf(
      "enrolment requests",
      db.from("enrollments").select("id", head).eq("status", "pending"),
    ),
    countOf("enrolments", db.from("enrollments").select("id", head).eq("status", "active")),
    countOf("payments", db.from("payments").select("id", head).eq("status", "pending")),
    countOf(
      "invoices",
      db.from("invoices").select("id", head).in("status", ["unpaid", "pending_review"]),
    ),
    countOf("messages", db.from("contact_messages").select("id", head).eq("is_handled", false)),
    countOf("classes", db.from("classes").select("id", head).eq("status", "published")),
    countOf("attendance", db.from("attendance").select("id", head).eq("session_date", today)),
    countOf("results", db.from("results").select("id", head).eq("is_published", false)),
    run(
      "upcoming live sessions",
      db
        .from("live_sessions")
        .select("id, title, starts_at, classes(title_en)")
        .in("status", ["scheduled", "live"])
        .gte("ends_at", new Date().toISOString())
        .order("starts_at")
        .limit(5),
    ),
  ]);
  return {
    activeStudents,
    pendingStudents,
    pendingEnrollments,
    activeEnrollments,
    paymentsToVerify,
    invoicesUnpaid,
    newMessages,
    publishedClasses,
    attendanceToday,
    unpublishedResults,
    upcomingLive: live.rows.map((l) => {
      const cls = Array.isArray(l.classes) ? l.classes[0] : l.classes;
      return {
        id: s(l.id),
        title: s(l.title),
        startsAt: s(l.starts_at),
        className: cls && typeof cls === "object" ? s((cls as Row).title_en) : "",
      };
    }),
  };
}

// ---------------------------------------------------------- setup checklist

/** `key` identifies the item for translation (t.teacherAdmin.dashboard.setupItems); label/hint are the English fallback. */
export type SetupItem = {
  key: "grades" | "year" | "phone" | "email" | "bio" | "bank" | "class" | "plan";
  label: string;
  done: boolean;
  href: string;
  hint: string;
};

/**
 * What must exist before the academy can run without a developer. Derived from the
 * database only; "done" never means the values are correct, only that real ones
 * (not the seed's PLACEHOLDER markers) have been entered.
 */
export async function getSetupChecklist(): Promise<SetupItem[]> {
  const db = await createClient();
  const head = { count: "exact", head: true } as const;
  const [settings, grades, years, classes, plans] = await Promise.all([
    run("site settings", db.from("site_settings").select("key, value")),
    countOf("grades", db.from("grades").select("id", head)),
    countOf("academic years", db.from("academic_years").select("id", head).eq("is_current", true)),
    countOf("classes", db.from("classes").select("id", head).eq("status", "published")),
    countOf("fee plans", db.from("fee_plans").select("id", head).eq("is_active", true)),
  ]);
  const map = new Map(settings.rows.map((r) => [s(r.key), r.value]));
  const real = (v: unknown): boolean => {
    if (typeof v === "string") return v.trim() !== "" && !/^placeholder\b/i.test(v.trim());
    if (v && typeof v === "object") {
      return Object.values(v as Record<string, unknown>).some((x) => real(x));
    }
    return false;
  };
  const bank = map.get("payments.bank_details");
  const bankOk =
    !!bank &&
    typeof bank === "object" &&
    ["bank", "branch", "account_name", "account_no"].every((k) =>
      real((bank as Record<string, unknown>)[k]),
    );

  return [
    {
      key: "grades",
      label: "Grades 6 to 11 exist",
      done: grades >= 6,
      href: "/admin/classes",
      hint: "Ask the developer to run the approved seed.",
    },
    {
      key: "year",
      label: "A current academic year exists",
      done: years === 1,
      href: "/admin/classes",
      hint: "Ask the developer to run the approved seed.",
    },
    {
      key: "phone",
      label: "Contact phone entered",
      done: real(map.get("contact.phone")),
      href: "/admin/settings",
      hint: "Settings → Teacher and contact details.",
    },
    {
      key: "email",
      label: "Contact email entered",
      done: real(map.get("contact.email")),
      href: "/admin/settings",
      hint: "Settings → Teacher and contact details.",
    },
    {
      key: "bio",
      label: "Teacher biography entered",
      done: real(map.get("teacher.bio")),
      href: "/admin/settings",
      hint: "Write it yourself; nothing is invented.",
    },
    {
      key: "bank",
      label: "Bank details for fees entered",
      done: bankOk,
      href: "/admin/settings",
      hint: "Students cannot pay until this is set.",
    },
    {
      key: "class",
      label: "At least one published class",
      done: classes > 0,
      href: "/admin/classes",
      hint: "Classes & timetable.",
    },
    {
      key: "plan",
      label: "At least one active fee plan",
      done: plans > 0,
      href: "/admin/fee-plans",
      hint: "Admin only.",
    },
  ];
}

// -------------------------------------------------------- pending approvals

export type PendingApprovals = {
  students: { id: string; name: string; grade: number | null; createdAt: string }[];
  enrollments: {
    id: string;
    studentId: string;
    student: string;
    className: string;
    createdAt: string;
  }[];
};

/** The few oldest/newest items waiting on staff. Bounded: five of each. */
export async function getPendingApprovals(): Promise<PendingApprovals> {
  const db = await createClient();
  const [students, enrollments] = await Promise.all([
    run(
      "pending students",
      db
        .from("students")
        .select("id, created_at, profiles(full_name), grades(level)")
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(5),
    ),
    run(
      "pending enrolments",
      db
        .from("enrollments")
        .select("id, student_id, created_at, classes(title_en), students(profiles(full_name))")
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(5),
    ),
  ]);
  const first = (v: unknown): Row => ((Array.isArray(v) ? v[0] : v) ?? {}) as Row;
  return {
    students: students.rows.map((r) => ({
      id: s(r.id),
      name: s(first(r.profiles).full_name) || "(no name)",
      grade: first(r.grades).level === undefined ? null : n(first(r.grades).level),
      createdAt: s(r.created_at),
    })),
    enrollments: enrollments.rows.map((r) => ({
      id: s(r.id),
      studentId: s(r.student_id),
      student: s(first(first(r.students).profiles).full_name) || "(no name)",
      className: s(first(r.classes).title_en),
      createdAt: s(r.created_at),
    })),
  };
}

/** Head-only counts per student status, for the directory's quick filters. */
export async function getStudentStatusCounts(): Promise<Record<string, number>> {
  const db = await createClient();
  const head = { count: "exact", head: true } as const;
  const statuses = ["pending", "active", "suspended", "archived"] as const;
  const counts = await Promise.all(
    statuses.map((st) =>
      countOf("students", db.from("students").select("id", head).eq("status", st)),
    ),
  );
  return Object.fromEntries(statuses.map((st, i) => [st, counts[i]!]));
}

// -------------------------------------------------------- grade distribution

/** Active students per grade (6 to 11), counted from the database. Grades with none show 0. */
export async function getGradeDistribution(): Promise<{ level: number; students: number }[]> {
  const db = await createClient();
  const { rows } = await run(
    "grade distribution",
    db.from("students").select("grades(level)").eq("status", "active").limit(5000),
  );
  const counts = new Map<number, number>();
  for (const row of rows) {
    const g = row.grades as { level?: unknown } | { level?: unknown }[] | null;
    const level = n(Array.isArray(g) ? g[0]?.level : g?.level);
    if (level >= 6 && level <= 11) counts.set(level, (counts.get(level) ?? 0) + 1);
  }
  return [6, 7, 8, 9, 10, 11].map((level) => ({ level, students: counts.get(level) ?? 0 }));
}
