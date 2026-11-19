import "server-only";

import { createClient } from "@/lib/supabase/server";
import { colomboToday } from "@/lib/student/access";

import { lockReason, type LockReason } from "./access";
import { embedUrlFor } from "./video";

/**
 * Student-side reads for lessons. Everything runs under the signed-in student's
 * session, so RLS decides what comes back: unpublished lessons and other classes
 * are never returned, and resources of an unpaid month come back empty.
 * `lockReason` only explains a locked lesson; it never grants anything.
 */

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
const one = (v: unknown): Row | null =>
  Array.isArray(v)
    ? ((v[0] as Row | undefined) ?? null)
    : v && typeof v === "object"
      ? (v as Row)
      : null;

export type Bilingual = { en: string; si: string };

export type LessonListItem = {
  id: string;
  classId: string;
  title: Bilingual;
  summary: { en: string | null; si: string | null };
  /** First day of the billing month, YYYY-MM-01. */
  billingMonth: string;
  unit: { id: string; unitNo: number; title: Bilingual } | null;
  isFreePreview: boolean;
  sortOrder: number;
  locked: boolean;
  lockReason: LockReason | null;
  /** 0 to 100. */
  progressPercent: number;
  completed: boolean;
};

type Enrollment = { status: string; accessExpiresOn: string | null } | null;

async function accessFacts(classId: string) {
  const supabase = await createClient();
  const [enrollments, invoices] = await Promise.all([
    supabase
      .from("enrollments")
      .select("status, access_expires_on, created_at")
      .eq("class_id", classId)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("invoices")
      .select("billing_month")
      .eq("class_id", classId)
      .in("status", ["paid", "waived"]),
  ]);
  if (enrollments.error || invoices.error) {
    console.error("[content] could not load access facts", enrollments.error ?? invoices.error);
    throw new Error("Could not load your lessons.");
  }
  // Prefer a current enrolment if the student has more than one row for the class.
  const rows = (enrollments.data ?? []) as Row[];
  const best = rows.find((r) => r.status === "active") ?? rows[0] ?? null;
  const enrollment: Enrollment = best
    ? { status: String(best.status), accessExpiresOn: str(best.access_expires_on) }
    : null;
  const paidMonths = new Set(((invoices.data ?? []) as Row[]).map((r) => String(r.billing_month)));
  return { enrollment, paidMonths };
}

/**
 * The published lessons of a class that the signed-in student may see, with a locked flag and
 * progress. Provided to Agent 03 (class pages). Locked lessons are listed (title and month)
 * but their resources stay hidden by the database.
 */
export async function listLessonsForClass(classId: string): Promise<LessonListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .select(
      `id, class_id, title_en, title_si, summary_en, summary_si, billing_month, is_free_preview,
       sort_order, units ( id, unit_no, title_en, title_si )`,
    )
    .eq("class_id", classId)
    .order("billing_month", { ascending: true })
    .order("sort_order", { ascending: true });
  if (error) {
    console.error("[content] could not list lessons", error);
    throw new Error("Could not load the lessons.");
  }
  const lessons = (data ?? []) as Row[];
  if (lessons.length === 0) return [];

  const ids = lessons.map((l) => String(l.id));
  const [{ enrollment, paidMonths }, progress] = await Promise.all([
    accessFacts(classId),
    supabase
      .from("lesson_progress")
      .select("lesson_id, progress_percent, completed_at")
      .in("lesson_id", ids),
  ]);
  const progressById = new Map(
    ((progress.data ?? []) as Row[]).map((p) => [String(p.lesson_id), p]),
  );
  const today = colomboToday();

  return lessons.map((l) => {
    const unit = one(l.units);
    const month = String(l.billing_month);
    const reason = lockReason({
      isFreePreview: l.is_free_preview === true,
      enrollment,
      monthPaid: paidMonths.has(month),
      today,
    });
    const p = progressById.get(String(l.id));
    return {
      id: String(l.id),
      classId: String(l.class_id),
      title: { en: String(l.title_en), si: String(l.title_si) },
      summary: { en: str(l.summary_en), si: str(l.summary_si) },
      billingMonth: month,
      unit: unit
        ? {
            id: String(unit.id),
            unitNo: Number(unit.unit_no),
            title: { en: String(unit.title_en), si: String(unit.title_si) },
          }
        : null,
      isFreePreview: l.is_free_preview === true,
      sortOrder: Number(l.sort_order),
      locked: reason !== null,
      lockReason: reason,
      progressPercent: p ? Number(p.progress_percent) : 0,
      completed: p ? p.completed_at !== null : false,
    };
  });
}

export type LessonResourceView = {
  id: string;
  kind: "video" | "pdf" | "worksheet" | "link";
  title: string;
  durationSeconds: number | null;
  /** Set for videos from an allowed host; the page puts it in an iframe. */
  embedUrl: string | null;
  /** Set for links, and for videos that cannot be embedded (shown as a plain link). */
  externalUrl: string | null;
  /** A private file: opened only through the access-checked file route, never by a stored URL. */
  hasFile: boolean;
};

export type LessonView = {
  lesson: LessonListItem;
  /** Empty when the lesson is locked (the database hides them), or has none yet. */
  resources: LessonResourceView[];
  progress: { percent: number; positionSeconds: number; completed: boolean };
};

/** One lesson for the viewer, or null when the student cannot see it at all. */
export async function getLessonView(lessonId: string): Promise<LessonView | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .select("class_id")
    .eq("id", lessonId)
    .maybeSingle();
  if (error) {
    console.error("[content] could not load lesson", error);
    throw new Error("Could not load the lesson.");
  }
  if (!data) return null;

  const classId = String((data as Row).class_id);
  const lesson = (await listLessonsForClass(classId)).find((l) => l.id === lessonId);
  if (!lesson) return null;

  let resources: LessonResourceView[] = [];
  let progress = { percent: 0, positionSeconds: 0, completed: false };

  if (!lesson.locked) {
    const [res, prog] = await Promise.all([
      supabase
        .from("lesson_resources")
        .select("id, kind, title, external_url, storage_path, duration_seconds, sort_order")
        .eq("lesson_id", lessonId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("lesson_progress")
        .select("progress_percent, last_position_seconds, completed_at")
        .eq("lesson_id", lessonId)
        .maybeSingle(),
    ]);
    resources = ((res.data ?? []) as Row[]).map((r) => {
      const kind = String(r.kind) as LessonResourceView["kind"];
      const url = str(r.external_url);
      const embedUrl = kind === "video" ? embedUrlFor(url) : null;
      return {
        id: String(r.id),
        kind,
        title: String(r.title),
        durationSeconds: r.duration_seconds === null ? null : Number(r.duration_seconds),
        embedUrl,
        externalUrl: embedUrl ? null : url,
        hasFile: str(r.storage_path) !== null,
      };
    });
    const p = prog.data as Row | null;
    if (p) {
      progress = {
        percent: Number(p.progress_percent),
        positionSeconds: Number(p.last_position_seconds),
        completed: p.completed_at !== null,
      };
    }
  }
  return { lesson, resources, progress };
}
