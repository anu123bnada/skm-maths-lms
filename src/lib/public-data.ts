import "server-only";

import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { getSupabaseEnv, isSupabaseConfigured } from "@/lib/env";
import {
  cleanText,
  parseHighlights,
  parseQualifications,
  parseResources,
  safeHttpsUrl,
  safeMediaPath,
  toLocalized,
  type FreeResource,
  type Highlight,
  type Localized,
} from "@/lib/public-content";
import { site } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

/**
 * Read-only loaders for the public site. Every query runs under RLS, so only
 * published rows come back. When Supabase is not configured, or a query fails,
 * a loader returns an empty result and the page shows its empty state: the
 * site never invents content to fill a gap.
 *
 * NOTE: these queries have not yet been run against a real Supabase project.
 */

export type ClassMode = "physical" | "online" | "hybrid";

export type PublicSchedule = {
  day: number;
  startsAt: string;
  endsAt: string;
  note: Localized;
};

export type PublicClass = {
  id: string;
  slug: string;
  title: Localized;
  description: Localized;
  mode: ClassMode;
  gradeLevel: number;
  venue: { name: string; town: string } | null;
  schedules: PublicSchedule[];
  monthlyFeeLkr: number | null;
};

export type PublicTestimonial = {
  id: string;
  studentName: string;
  headline: string | null;
  quote: Localized;
};

export type PublicFaq = { id: string; question: Localized; answer: Localized };

export type PublicGalleryItem = { id: string; imageUrl: string; caption: Localized };

export type SiteInfo = {
  teacherBio: Localized;
  teacherQualifications: Localized[];
  /** Public URL of the teacher portrait, when the admin has uploaded one. */
  teacherPhotoUrl: string | null;
  contact: {
    phone: string | null;
    whatsapp: string | null;
    email: string | null;
    address: string | null;
  };
  social: { youtube: string | null; facebook: string | null };
  highlights: Highlight[];
  resources: FreeResource[];
};

type Row = Record<string, unknown>;

/** PostgREST returns a to-one embed as an object, but tolerate an array too. */
function one(value: unknown): Row | null {
  if (Array.isArray(value)) return (value[0] as Row | undefined) ?? null;
  return value && typeof value === "object" ? (value as Row) : null;
}

function many(value: unknown): Row[] {
  return Array.isArray(value) ? (value as Row[]) : [];
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function query<T>(label: string, run: () => Promise<T>, fallback: T): Promise<T> {
  if (!isSupabaseConfigured()) return fallback;
  try {
    return await run();
  } catch (error) {
    // Let Next.js control-flow signals through (e.g. "this page is dynamic" during
    // prerendering). Swallowing them could pre-build a page with empty content.
    unstable_rethrow(error);
    console.error(`[public-data] ${label} failed`, error);
    return fallback;
  }
}

export const getPublicClasses = cache(async (): Promise<PublicClass[]> =>
  query(
    "classes",
    async () => {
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
      if (error) throw error;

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
    },
    [],
  ),
);

export const getTestimonials = cache(async (): Promise<PublicTestimonial[]> =>
  query(
    "testimonials",
    async () => {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("testimonials")
        .select("id, student_name, headline, quote_en, quote_si")
        .eq("is_published", true)
        .order("sort_order");
      if (error) throw error;
      return many(data).map((row) => ({
        id: text(row.id),
        studentName: text(row.student_name),
        headline: cleanText(row.headline),
        quote: { en: cleanText(row.quote_en), si: cleanText(row.quote_si) },
      }));
    },
    [],
  ),
);

export const getFaqs = cache(async (): Promise<PublicFaq[]> =>
  query(
    "faqs",
    async () => {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("faqs")
        .select("id, question_en, question_si, answer_en, answer_si")
        .eq("is_published", true)
        .order("sort_order");
      if (error) throw error;
      return many(data).map((row) => ({
        id: text(row.id),
        question: { en: cleanText(row.question_en), si: cleanText(row.question_si) },
        answer: { en: cleanText(row.answer_en), si: cleanText(row.answer_si) },
      }));
    },
    [],
  ),
);

export const getGallery = cache(async (): Promise<PublicGalleryItem[]> =>
  query(
    "gallery",
    async () => {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("gallery_items")
        .select("id, image_path, caption_en, caption_si")
        .eq("is_published", true)
        .order("sort_order");
      if (error) throw error;
      const base = `${getSupabaseEnv().url}/storage/v1/object/public/public-media/`;
      return many(data)
        .filter((row) => text(row.image_path) !== "")
        .map((row) => ({
          id: text(row.id),
          imageUrl: base + text(row.image_path).split("/").map(encodeURIComponent).join("/"),
          caption: { en: cleanText(row.caption_en), si: cleanText(row.caption_si) },
        }));
    },
    [],
  ),
);

const EMPTY_SITE_INFO: SiteInfo = {
  teacherBio: { en: null, si: null },
  teacherQualifications: [],
  teacherPhotoUrl: null,
  contact: { ...site.contact },
  social: { ...site.social },
  highlights: [],
  resources: [],
};

/**
 * Admin-editable site facts from public `site_settings` rows. Values still set
 * to "PLACEHOLDER" are treated as missing.
 */
export const getSiteInfo = cache(async (): Promise<SiteInfo> =>
  query(
    "site_settings",
    async () => {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("site_settings")
        .select("key, value")
        .eq("is_public", true);
      if (error) throw error;

      const settings = new Map(many(data).map((row) => [text(row.key), row.value]));
      const photoPath = safeMediaPath(settings.get("teacher.photo"));
      return {
        teacherBio: toLocalized(settings.get("teacher.bio")),
        teacherQualifications: parseQualifications(settings.get("teacher.qualifications")),
        teacherPhotoUrl: photoPath
          ? `${getSupabaseEnv().url}/storage/v1/object/public/public-media/` +
            photoPath.split("/").map(encodeURIComponent).join("/")
          : null,
        contact: {
          phone: cleanText(settings.get("contact.phone")) ?? site.contact.phone,
          whatsapp: cleanText(settings.get("contact.whatsapp")) ?? site.contact.whatsapp,
          email: cleanText(settings.get("contact.email")) ?? site.contact.email,
          address: cleanText(settings.get("contact.address")) ?? site.contact.address,
        },
        social: {
          youtube: safeHttpsUrl(settings.get("social.youtube")) ?? site.social.youtube,
          facebook: safeHttpsUrl(settings.get("social.facebook")) ?? site.social.facebook,
        },
        highlights: parseHighlights(settings.get("results.highlights")),
        resources: parseResources(settings.get("resources.free")),
      };
    },
    EMPTY_SITE_INFO,
  ),
);
