import "server-only";

import type { Localized } from "@/lib/public-content";
import { createClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
const one = (v: unknown): Row | null =>
  Array.isArray(v)
    ? ((v[0] as Row | undefined) ?? null)
    : v && typeof v === "object"
      ? (v as Row)
      : null;

export type Announcement = {
  id: string;
  audience: "public" | "students" | "class" | "grade";
  title: Localized;
  body: Localized;
  isPinned: boolean;
  publishedAt: string;
  className: Localized | null;
};

export type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  linkPath: string | null;
  readAt: string | null;
  createdAt: string;
};

/**
 * Published announcements this student may see. RLS decides which ones
 * (everyone, their grade, or a class they are enrolled in); expired and
 * not-yet-published rows are filtered by the policy too. Pinned first.
 */
export async function listAnnouncements(limit = 50): Promise<Announcement[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("announcements")
    .select(
      `id, audience, title_en, title_si, body_en, body_si, is_pinned, publish_at, created_at,
       classes ( title_en, title_si )`,
    )
    .eq("status", "published")
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[student] could not load announcements", error);
    throw new Error("Could not load notices.");
  }

  return ((data ?? []) as Row[]).map((row) => {
    const cls = one(row.classes);
    return {
      id: String(row.id),
      audience: String(row.audience) as Announcement["audience"],
      title: { en: s(row.title_en), si: s(row.title_si) },
      body: { en: s(row.body_en), si: s(row.body_si) },
      isPinned: row.is_pinned === true,
      publishedAt: String(row.publish_at ?? row.created_at),
      className: cls ? { en: s(cls.title_en), si: s(cls.title_si) } : null,
    };
  });
}

/** The signed-in user's own notifications, newest first (RLS limits rows to theirs). */
export async function listNotifications(userId: string, limit = 50): Promise<Notification[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, kind, title, body, link_path, read_at, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[student] could not load notifications", error);
    throw new Error("Could not load notifications.");
  }

  return ((data ?? []) as Row[]).map((row) => ({
    id: String(row.id),
    kind: String(row.kind),
    title: String(row.title),
    body: s(row.body),
    linkPath: s(row.link_path),
    readAt: s(row.read_at),
    createdAt: String(row.created_at),
  }));
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  if (error) {
    console.error("[student] could not count notifications", error);
    throw new Error("Could not load notifications.");
  }
  return count ?? 0;
}
