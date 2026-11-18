import "server-only";

import { createClient } from "@/lib/supabase/server";

/** Staff-side reads for lesson authoring. Runs under the staff member's session (RLS). */

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);

export type ClassOption = { id: string; gradeId: string; label: string; gradeLevel: number | null };

export async function listClassesForContent(): Promise<ClassOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("classes")
    .select("id, grade_id, title_en, status, grades ( level )")
    .order("title_en");
  if (error) {
    console.error("[content] could not list classes", error);
    throw new Error("Could not load classes.");
  }
  return ((data ?? []) as Row[]).map((c) => {
    const grade = Array.isArray(c.grades) ? (c.grades[0] as Row | undefined) : (c.grades as Row);
    const level = grade ? Number(grade.level) : null;
    return {
      id: String(c.id),
      gradeId: String(c.grade_id),
      gradeLevel: level,
      label: `${level ? `G${level} · ` : ""}${String(c.title_en)}${c.status === "published" ? "" : ` (${String(c.status)})`}`,
    };
  });
}

export type AdminUnit = {
  id: string;
  gradeId: string;
  unitNo: number;
  titleEn: string;
  titleSi: string;
  term: number | null;
};

export async function listUnits(gradeId: string): Promise<AdminUnit[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("units")
    .select("id, grade_id, unit_no, title_en, title_si, term")
    .eq("grade_id", gradeId)
    .order("unit_no");
  if (error) {
    console.error("[content] could not list units", error);
    throw new Error("Could not load units.");
  }
  return ((data ?? []) as Row[]).map((u) => ({
    id: String(u.id),
    gradeId: String(u.grade_id),
    unitNo: Number(u.unit_no),
    titleEn: String(u.title_en),
    titleSi: String(u.title_si),
    term: u.term === null ? null : Number(u.term),
  }));
}

export type AdminResource = {
  id: string;
  kind: "video" | "pdf" | "worksheet" | "link";
  title: string;
  externalUrl: string | null;
  hasFile: boolean;
  videoProvider: string | null;
  durationSeconds: number | null;
  sortOrder: number;
};

export type AdminLesson = {
  id: string;
  classId: string;
  unitId: string | null;
  titleEn: string;
  titleSi: string;
  summaryEn: string | null;
  summarySi: string | null;
  billingMonth: string;
  isFreePreview: boolean;
  sortOrder: number;
  status: "draft" | "published" | "archived";
  publishedAt: string | null;
  resources: AdminResource[];
};

export async function listLessonsForAdmin(classId: string): Promise<AdminLesson[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .select(
      `id, class_id, unit_id, title_en, title_si, summary_en, summary_si, billing_month,
       is_free_preview, sort_order, status, published_at,
       lesson_resources ( id, kind, title, external_url, storage_path, video_provider,
                          duration_seconds, sort_order )`,
    )
    .eq("class_id", classId)
    .order("billing_month", { ascending: false })
    .order("sort_order", { ascending: true });
  if (error) {
    console.error("[content] could not list lessons", error);
    throw new Error("Could not load lessons.");
  }
  return ((data ?? []) as Row[]).map((l) => ({
    id: String(l.id),
    classId: String(l.class_id),
    unitId: str(l.unit_id),
    titleEn: String(l.title_en),
    titleSi: String(l.title_si),
    summaryEn: str(l.summary_en),
    summarySi: str(l.summary_si),
    billingMonth: String(l.billing_month),
    isFreePreview: l.is_free_preview === true,
    sortOrder: Number(l.sort_order),
    status: String(l.status) as AdminLesson["status"],
    publishedAt: str(l.published_at),
    resources: ((l.lesson_resources ?? []) as Row[])
      .map((r) => ({
        id: String(r.id),
        kind: String(r.kind) as AdminResource["kind"],
        title: String(r.title),
        externalUrl: str(r.external_url),
        hasFile: str(r.storage_path) !== null,
        videoProvider: str(r.video_provider),
        durationSeconds: r.duration_seconds === null ? null : Number(r.duration_seconds),
        sortOrder: Number(r.sort_order),
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder),
  }));
}
