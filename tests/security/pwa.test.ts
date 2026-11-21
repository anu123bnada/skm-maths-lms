import { readFileSync } from "node:fs";

import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/site", () => ({ site: { name: "Supun Karunarathne" } }));

import manifest from "../../src/app/manifest";

const sw = readFileSync("public/sw.js", "utf8");
const proxy = readFileSync("src/proxy.ts", "utf8");

describe("installable app (PWA)", () => {
  const m = manifest();

  it("has a valid, installable manifest", () => {
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/");
    expect(m.scope).toBe("/");
    expect(m.name?.length).toBeGreaterThan(0);
    expect(m.short_name?.length).toBeLessThanOrEqual(12);
    const sizes = (m.icons ?? []).map((i) => `${i.sizes}:${i.purpose}`);
    expect(sizes).toContain("192x192:any");
    expect(sizes).toContain("512x512:any");
    expect(sizes).toContain("512x512:maskable");
  });

  it("ships every icon at its declared size", async () => {
    for (const icon of m.icons ?? []) {
      const size = Number(String(icon.sizes).split("x")[0]);
      const meta = await sharp(`public${icon.src}`).metadata();
      expect([meta.width, meta.height]).toEqual([size, size]);
      expect(meta.format).toBe("png");
    }
  });

  it("service worker never caches anything private", () => {
    // Only navigations are intercepted, and only to fall back to the static offline page.
    expect(sw).toContain('request.mode !== "navigate"');
    expect(sw).toContain('request.method !== "GET"');
    // The only things ever put in the cache are the static shell files.
    expect(sw).toMatch(
      /const SHELL = \["\/offline\.html", "\/icons\/icon-192\.png", "\/icons\/icon-512\.png"\]/,
    );
    expect(sw).not.toMatch(/cache\.put|\.put\(/);
    for (const forbidden of ["/api", "/auth", "/student", "/admin", "supabase", "pdf", "payment"]) {
      expect(sw.toLowerCase()).not.toContain(`"${forbidden}`);
    }
  });

  it("keeps the worker, manifest and offline page out of the auth proxy", () => {
    expect(proxy).toContain("sw\\\\.js$");
    expect(proxy).toContain("offline\\\\.html$");
    expect(proxy).toContain("manifest\\\\.webmanifest$");
  });
});
