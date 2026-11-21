import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { SI } from "./catalogue";
import { makeTr, translate } from "./catalogue-core";

/**
 * Translation coverage for the admin screens. The admin is written in English and
 * translated at render time; a string without a Sinhala entry would silently show
 * English to a Sinhala reader, which is the bug this test exists to prevent.
 *
 * Routes owned by other agents (lessons, payments, fee plans, practice, staff) are
 * not covered here yet; they are listed in OTHER_AGENTS and reported in the hand-off.
 */

const ROOT = process.cwd();
const OTHER_AGENTS = ["lessons", "payments", "fee-plans", "practice", "staff"];
const slash = (path: string) => path.split("\\").join("/");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) out.push(full);
  }
  return out;
}

const adminFiles = [
  ...walk(join(ROOT, "src/app/admin")).filter(
    (f) => !OTHER_AGENTS.some((o) => slash(f).includes(`/admin/${o}`)),
  ),
  ...walk(join(ROOT, "src/components/admin")),
  join(ROOT, "src/lib/admin/validation.ts"),
  join(ROOT, "src/lib/admin/form.ts"),
  join(ROOT, "src/lib/admin/guard.ts"),
  join(ROOT, "src/lib/admin/teaching.ts"),
  join(ROOT, "src/lib/admin/enrollment.ts"),
];

/** Strings that are the same in both languages or are not UI text. */
const SAME = new Set(["PDF", "WhatsApp", "https://", "Promise", "PromiseLike"]);

/** Known English-only strings, to be translated next. Shrinks over time; never grow it casually. */
const KNOWN_GAPS = new Set<string>([]);

function covered(text: string): boolean {
  return SAME.has(text) || text in SI || translate("si", text) !== text;
}

describe("admin translation catalogue", () => {
  it("has a non-empty Sinhala value for every entry, with no stray scripts", () => {
    for (const [en, si] of Object.entries(SI)) {
      expect(si.trim(), en).not.toBe("");
      // A past typo mixed Malayalam letters into a Sinhala string.
      expect(/[\u0D00-\u0D7F]/.test(si), en).toBe(false);
    }
  });

  it("translates every tr(...) literal used in the admin pages", () => {
    const missing: string[] = [];
    for (const file of adminFiles) {
      const src = readFileSync(file, "utf8");
      for (const m of src.matchAll(/\btr\(\s*"((?:[^"\\]|\\.)+)"\s*\)/g)) {
        const text = m[1]!.split('\\"').join('"');
        if (!covered(text)) missing.push(`${text}  [${slash(file).replace(slash(ROOT), "")}]`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("translates the labels, titles, hints and messages the shared components render", () => {
    const attr = /\b(?:title|description|label|hint|placeholder|confirm)=\{?"([^"{}]{2,})"\}?/g;
    const msg =
      /(?:message|label|hint):\s*"([^"]{3,})"|\bfail\(\s*(?:"[^"]+"|[a-z]+),\s*"([^"]{3,})"/g;
    const missing = new Set<string>();
    for (const file of adminFiles) {
      const src = readFileSync(file, "utf8");
      for (const rx of [attr, msg]) {
        for (const m of src.matchAll(rx)) {
          const text = (m[1] ?? m[2])?.trim();
          if (text && !covered(text) && !KNOWN_GAPS.has(text)) missing.add(text);
        }
      }
    }
    expect([...missing].sort()).toEqual([]);
  });

  it("falls back to English for unknown text and leaves English untouched", () => {
    expect(makeTr("si")("A sentence nobody translated")).toBe("A sentence nobody translated");
    expect(makeTr("en")("Students")).toBe("Students");
    expect(makeTr("si")("Students")).toBe("සිසුන්");
    expect(makeTr("si")("Welcome, Supun")).toBe("සාදරයෙන් පිළිගනිමු, Supun");
    expect(makeTr("si")("Attendance saved for 12 students.")).toContain("12");
  });
});
