/**
 * Agent 01: a page that calls notFound() must answer HTTP 404, not a "soft 404" (200 with
 * not-found content). Next.js streams a loading.tsx boundary before the page decides, which
 * fixes the status at 200. Found on staging (an unpaid invoice's receipt URL answered 200);
 * regression guard: no loading.tsx may sit above a page that calls notFound().
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const APP = join(process.cwd(), "src", "app");

function pages(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) pages(full, out);
    else if (name === "page.tsx") out.push(full);
  }
  return out;
}

describe("not-found pages answer 404", () => {
  const withNotFound = pages(APP).filter((f) => /\bnotFound\(\)/.test(readFileSync(f, "utf8")));

  it("finds the pages that can be not found (guards the guard)", () => {
    expect(withNotFound.length).toBeGreaterThanOrEqual(6);
  });

  it.each(withNotFound.map((f) => [relative(process.cwd(), f).replaceAll("\\", "/"), f]))(
    "%s has no loading.tsx between it and the app root",
    (_name, file) => {
      let dir = dirname(file);
      const blockers: string[] = [];
      while (dir.startsWith(APP)) {
        const loading = join(dir, "loading.tsx");
        if (existsSync(loading)) blockers.push(relative(process.cwd(), loading));
        if (dir === APP) break;
        dir = dirname(dir);
      }
      expect(blockers).toEqual([]);
    },
  );
});
