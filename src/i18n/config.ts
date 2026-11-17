export const LOCALES = ["si", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/** Sinhala first: it is the primary language of the audience. */
export const DEFAULT_LOCALE: Locale = "si";
export const LOCALE_COOKIE = "locale";

export const LOCALE_NAMES: Record<Locale, string> = { si: "සිංහල", en: "English" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function resolveLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}
