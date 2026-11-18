import "server-only";

import { safeHttpsUrl, type Localized } from "@/lib/public-content";
import { createClient } from "@/lib/supabase/server";

import type { LiveStatus } from "./summary";

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
const one = (v: unknown): Row | null =>
  Array.isArray(v)
    ? ((v[0] as Row | undefined) ?? null)
    : v && typeof v === "object"
      ? (v as Row)
      : null;

export type LiveSession = {
  id: string;
  classId: string;
  className: Localized;
  title: string;
  startsAt: string;
  endsAt: string;
  status: LiveStatus;
  /** Present only when the database let this student read the row (month paid). */
  joinUrl: string | null;
  recordingLessonId: string | null;
};

/**
 * Sessions of the student's classes from `sinceDays` ago onwards. The
 * live_sessions policy calls private.has_class_access for the session's month,
 * so a session in an unpaid month is simply not returned. The app never decides.
 */
export async function listLiveSessions(sinceDays = 14, limit = 100): Promise<LiveSession[]> {
  const since = new Date(Date.now() - sinceDays * 86_400_000).toISOString();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("live_sessions")
    .select(
      `id, class_id, title, starts_at, ends_at, status, join_url, recording_lesson_id,
       classes ( title_en, title_si )`,
    )
    .gte("ends_at", since)
    .order("starts_at", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[student] could not load live sessions", error);
    throw new Error("Could not load live classes.");
  }

  return ((data ?? []) as Row[]).map((row) => {
    const cls = one(row.classes);
    return {
      id: String(row.id),
      classId: String(row.class_id),
      className: { en: s(cls?.title_en), si: s(cls?.title_si) },
      title: String(row.title),
      startsAt: String(row.starts_at),
      endsAt: String(row.ends_at),
      status: String(row.status) as LiveStatus,
      joinUrl: safeHttpsUrl(row.join_url),
      recordingLessonId: s(row.recording_lesson_id),
    };
  });
}
