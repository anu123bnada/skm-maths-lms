/** Parsing and validation of the lesson authoring forms. Pure; used by the server actions. */
import { reader, type Parsed, type RawValues } from "@/lib/admin/form";

import { parseVideoUrl } from "./video";

export const RESOURCE_KINDS = ["video", "pdf", "worksheet", "link"] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

/** `<input type="month">` gives "2026-12"; the database stores the first of the month. */
export function monthToDate(value: string): string | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value.trim());
  return match ? `${match[1]}-${match[2]}-01` : null;
}

export function parseUnit(values: RawValues): Parsed<Record<string, unknown>> {
  const r = reader(values);
  const data = {
    grade_id: r.uuid("grade_id", { required: true }),
    unit_no: r.int("unit_no", { required: true, min: 1, max: 99 }),
    title_en: r.text("title_en", { required: true, max: 160 }),
    title_si: r.text("title_si", { required: true, max: 160 }),
    term: r.int("term", { min: 1, max: 3 }),
  };
  return r.done(data);
}

export function parseLesson(values: RawValues): Parsed<Record<string, unknown>> {
  const r = reader(values);
  const month = r.raw("billing_month");
  const billing = monthToDate(month);
  if (!billing) r.fail("billing_month", month ? "Choose a valid month." : "Required.");

  const data = {
    class_id: r.uuid("class_id", { required: true }),
    unit_id: r.uuid("unit_id"),
    title_en: r.text("title_en", { required: true, max: 200 }),
    title_si: r.text("title_si", { required: true, max: 200 }),
    summary_en: r.text("summary_en", { max: 2000 }),
    summary_si: r.text("summary_si", { max: 2000 }),
    billing_month: billing,
    is_free_preview: r.bool("is_free_preview"),
    sort_order: r.int("sort_order", { min: 0, max: 100000 }) ?? 0,
  };
  return r.done(data);
}

/** A video or link resource (file resources are registered after the upload). */
export function parseLinkResource(values: RawValues): Parsed<Record<string, unknown>> {
  const r = reader(values);
  const kind = r.oneOf("kind", ["video", "link"] as const, { required: true });
  const title = r.text("title", { required: true, max: 160 });
  const sort_order = r.int("sort_order", { min: 0, max: 100000 }) ?? 0;
  const duration = r.int("duration_minutes", { min: 0, max: 1440 });
  const base = {
    lesson_id: r.uuid("lesson_id", { required: true }),
    title,
    sort_order,
    storage_path: null,
  };

  if (kind === "video") {
    const raw = r.raw("url");
    const video = raw ? parseVideoUrl(raw) : null;
    if (!video) r.fail("url", "Use a YouTube or Vimeo link (an unlisted video is fine).");
    return r.done({
      ...base,
      kind,
      external_url: video?.url ?? null,
      video_provider: video?.provider ?? null,
      duration_seconds: duration === null ? null : duration * 60,
    });
  }
  return r.done({
    ...base,
    kind,
    external_url: r.httpsUrl("url", { required: true }),
    video_provider: null,
    duration_seconds: null,
  });
}

export type FileResourceMeta = {
  lessonId: string;
  kind: "pdf" | "worksheet";
  title: string;
  sortOrder: number;
};

export function parseFileResourceMeta(values: RawValues): Parsed<FileResourceMeta> {
  const r = reader(values);
  const lessonId = r.uuid("lesson_id", { required: true });
  const kind = r.oneOf("kind", ["pdf", "worksheet"] as const, { required: true });
  const title = r.text("title", { required: true, max: 160 });
  const sortOrder = r.int("sort_order", { min: 0, max: 100000 }) ?? 0;
  return r.done({
    lessonId: lessonId ?? "",
    kind: kind ?? "pdf",
    title: title ?? "",
    sortOrder,
  });
}
