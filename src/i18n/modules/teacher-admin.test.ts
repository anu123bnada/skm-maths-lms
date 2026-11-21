import { describe, expect, it } from "vitest";

import { getDictionary } from "@/i18n/dictionaries";

import { fill } from "./teacher-admin";

describe("teacher admin dashboard strings", () => {
  const en = getDictionary("en").teacherAdmin.dashboard;
  const si = getDictionary("si").teacherAdmin.dashboard;

  it("has a Sinhala string for every English one, with the same placeholders", () => {
    const flat = (o: unknown, prefix = ""): [string, string][] =>
      Object.entries(o as Record<string, unknown>).flatMap(([k, v]) =>
        typeof v === "string" ? [[prefix + k, v]] : flat(v, `${prefix}${k}.`),
      );
    const sinhala = new Map(flat(si));
    for (const [key, text] of flat(en)) {
      const other = sinhala.get(key);
      expect(other, key).toBeTruthy();
      const slots = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(slots(other!), key).toEqual(slots(text));
    }
  });

  it("writes Sinhala script, not English, in the Sinhala dictionary", () => {
    for (const key of [
      "welcome",
      "setupTitle",
      "attentionTitle",
      "feesTitle",
      "liveTitle",
    ] as const) {
      expect(si[key], key).toMatch(/[඀-෿]/);
    }
  });

  it("fills placeholders and leaves unknown ones empty", () => {
    expect(fill("{done} of {total}", { done: 2, total: 8 })).toBe("2 of 8");
    expect(fill("a {missing} b", {})).toBe("a  b");
  });
});
