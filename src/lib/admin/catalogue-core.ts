import type { Locale } from "@/i18n/config";

import { PATTERNS, SI } from "./catalogue";

/**
 * Admin screens are written in English and translated at render time through a
 * catalogue of exact strings plus a few patterns for sentences with numbers.
 * An unknown string falls back to English, never to a blank. The coverage test
 * in catalogue.test.ts fails when a string used by the admin screens is missing.
 * Pure, so it works in server and client components alike.
 */
export function translate(locale: Locale, text: string): string {
  if (locale !== "si" || !text) return text;
  const exact = SI[text];
  if (exact !== undefined) return exact;
  for (const [pattern, render] of PATTERNS) {
    const match = pattern.exec(text);
    if (match) return render(...match.slice(1));
  }
  // "Topics (3)": translate the words, keep the number.
  const counted = /^(.+) \((\d+)\)$/.exec(text);
  if (counted) {
    const head = SI[counted[1]!];
    if (head !== undefined) return `${head} (${counted[2]})`;
  }
  // "guardian_phone: Enter a phone number…": a field name, then a message we can translate.
  const fielded = /^([a-z][a-z_]*): (.+)$/.exec(text);
  if (fielded) {
    const rest = translate(locale, fielded[2]!);
    if (rest !== fielded[2]) return `${fielded[1]}: ${rest}`;
  }
  return text;
}

export type Tr = (text: string) => string;
export const makeTr =
  (locale: Locale): Tr =>
  (text) =>
    translate(locale, text);
