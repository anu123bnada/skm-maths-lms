import "server-only";

import { cache } from "react";

import { cleanText } from "@/lib/public-content";
import type { PublicClass } from "@/lib/public-data";
import { createClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;
const one = (v: unknown): Row | null =>
  Array.isArray(v)
    ? ((v[0] as Row | undefined) ?? null)
    : v && typeof v === "object"
      ? (v as Row)
      : null;
const many = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);
const text = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * Published classes with schedules and fee, for the student portal.
 *
 * Same shape as Agent 08's `getPublicClasses()`, but it THROWS when the read
 * fails. `getPublicClasses()` returns `[]` on error (right for the public site,
 * which prefers a blank section to a crash), but inside the portal that would
 * show "no classes are open", blank class titles or a false 404 for a real
 * database problem. Request 08 to export a throwing variant, then delete this.
 */
export const listPublishedClasses = cache(async (): Promise<PublicClass[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("classes")
    .select(
      `id, slug, title_en, title_si, description_en, description_si, mode,
       grades ( level ),
       venues ( name, town ),
       class_schedules ( day_of_week, starts_at, ends_at, note_en, note_si ),
       fee_plans ( monthly_fee_lkr, is_active )`,
    )
    .eq("status", "published");

  if (error) {
    console.error("[student] could not load classes", error);
    throw new Error("Could not load classes.");
  }

  return many(data)
    .map((row): PublicClass | null => {
      const level = Number(one(row.grades)?.level);
      if (!Number.isInteger(level)) return null;
      const venue = one(row.venues);
      const fee = many(row.fee_plans).find((plan) => plan.is_active !== false);
      const mode = text(row.mode);
      return {
        id: text(row.id),
        slug: text(row.slug),
        title: { en: cleanText(row.title_en), si: cleanText(row.title_si) },
        description: { en: cleanText(row.description_en), si: cleanText(row.description_si) },
        mode: mode === "online" || mode === "hybrid" ? mode : "physical",
        gradeLevel: level,
        venue: venue ? { name: text(venue.name), town: text(venue.town) } : null,
        schedules: many(row.class_schedules)
          .map((schedule) => ({
            day: Number(schedule.day_of_week),
            startsAt: text(schedule.starts_at),
            endsAt: text(schedule.ends_at),
            note: { en: cleanText(schedule.note_en), si: cleanText(schedule.note_si) },
          }))
          .filter((schedule) => schedule.day >= 0 && schedule.day <= 6)
          .sort((a, b) => a.day - b.day || a.startsAt.localeCompare(b.startsAt)),
        monthlyFeeLkr: fee ? Number(fee.monthly_fee_lkr) || null : null,
      };
    })
    .filter((item): item is PublicClass => item !== null)
    .sort((a, b) => a.gradeLevel - b.gradeLevel || a.slug.localeCompare(b.slug));
});
