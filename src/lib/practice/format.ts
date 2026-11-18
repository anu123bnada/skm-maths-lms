import type { Locale } from "@/i18n/config";

import type { Bilingual } from "./student";

/** "Question {n} of {total}" + { n: 2, total: 10 } -> "Question 2 of 10". */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

/** The text in the reader's language, falling back to the other one. */
export function pickText(text: Bilingual, locale: Locale): string | null {
  return (locale === "si" ? (text.si ?? text.en) : (text.en ?? text.si)) ?? null;
}
