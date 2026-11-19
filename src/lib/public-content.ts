import type { Locale } from "@/i18n/config";

/**
 * Pure helpers for public-site content: language selection, formatting and
 * defensive parsing of admin-editable JSON from `site_settings`.
 * No I/O here, so everything is unit tested.
 */

export type Localized = { en: string | null; si: string | null };

/** The text for `locale`, falling back to the other language, then "". */
export function pick(locale: Locale, value: Localized): string {
  const primary = locale === "si" ? value.si : value.en;
  const fallback = locale === "si" ? value.en : value.si;
  return (primary?.trim() || fallback?.trim() || "").trim();
}

/** A non-empty string that is not a "PLACEHOLDER" marker, else null. */
export function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || /^placeholder\b/i.test(text)) return null;
  return text;
}

export function toLocalized(value: unknown): Localized {
  if (typeof value === "string") return { en: cleanText(value), si: null };
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return { en: cleanText(record.en), si: cleanText(record.si) };
  }
  return { en: null, si: null };
}

/** Only absolute https links are ever rendered from admin-entered content. */
export function safeHttpsUrl(value: unknown): string | null {
  const text = cleanText(value);
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export const DAY_NAMES: Record<Locale, readonly string[]> = {
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  si: ["ඉරිදා", "සඳුදා", "අඟහරුවාදා", "බදාදා", "බ්‍රහස්පතින්දා", "සිකුරාදා", "සෙනසුරාදා"],
};

/** "16:30:00" -> "4.30 p.m." / "ප.ව. 4.30". Returns the input if it is not a time. */
export function formatTime(time: string, locale: Locale): string {
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!match) return time;
  const hours = Number(match[1]);
  const minutes = match[2];
  if (hours > 23) return time;
  const isPm = hours >= 12;
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return locale === "si"
    ? `${isPm ? "ප.ව." : "පෙ.ව."} ${hour12}.${minutes}`
    : `${hour12}.${minutes} ${isPm ? "p.m." : "a.m."}`;
}

export function formatLkr(amount: number, locale: Locale): string {
  const formatted = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 0 }).format(amount);
  return locale === "si" ? `රු. ${formatted}` : `Rs. ${formatted}`;
}

/** A headline figure for the results section, e.g. { value: "42", label: "A passes - O/L 2026" }. */
export type Highlight = { value: string; label: Localized };

/** Parses `site_settings['results.highlights']`. Invalid entries are dropped, never guessed. */
export function parseHighlights(value: unknown): Highlight[] {
  if (!Array.isArray(value)) return [];
  const highlights: Highlight[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const figure =
      typeof record.value === "number" ? String(record.value) : cleanText(record.value);
    const label = toLocalized({ en: record.label_en, si: record.label_si });
    if (figure && (label.en || label.si)) highlights.push({ value: figure, label });
  }
  return highlights.slice(0, 8);
}

export const RESOURCE_KINDS = ["pdf", "video", "link"] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

export type FreeResource = {
  title: Localized;
  url: string;
  kind: ResourceKind;
  grade: number | null;
};

/** Parses `site_settings['resources.free']`. */
export function parseResources(value: unknown): FreeResource[] {
  if (!Array.isArray(value)) return [];
  const resources: FreeResource[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const url = safeHttpsUrl(record.url);
    const title = toLocalized({ en: record.title_en, si: record.title_si });
    if (!url || !(title.en || title.si)) continue;
    const kind = (RESOURCE_KINDS as readonly unknown[]).includes(record.kind)
      ? (record.kind as ResourceKind)
      : "link";
    const grade =
      typeof record.grade === "number" && record.grade >= 6 && record.grade <= 11
        ? record.grade
        : null;
    resources.push({ title, url, kind, grade });
  }
  return resources;
}

/** Parses the `?grade=` filter. Anything that is not 6-11 means "all grades". */
export function parseGradeParam(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d{1,2}$/.test(raw)) return null;
  const grade = Number(raw);
  return grade >= 6 && grade <= 11 ? grade : null;
}

/**
 * Parses `site_settings['teacher.qualifications']`: an array of strings or
 * { en, si } objects. Empty and PLACEHOLDER entries are dropped, never guessed.
 */
export function parseQualifications(value: unknown): Localized[] {
  if (!Array.isArray(value)) return [];
  const items: Localized[] = [];
  for (const item of value) {
    const entry = toLocalized(item);
    if (entry.en || entry.si) items.push(entry);
  }
  return items.slice(0, 12);
}

/** A storage object path inside the public-media bucket, or null if it looks unsafe. */
export function safeMediaPath(value: unknown): string | null {
  const path = cleanText(value);
  if (!path || path.startsWith("/") || path.includes("..") || path.includes("\\")) return null;
  return /^[\w\-./ ]+$/.test(path) ? path : null;
}
