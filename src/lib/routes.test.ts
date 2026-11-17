import { readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { getDictionary } from "@/i18n/dictionaries";
import { portalForPath } from "@/lib/auth/roles";

import { navRoutes, ROUTES, sitemapRoutes, type RouteDef } from "./routes";

describe("route registry", () => {
  it("has unique keys and paths", () => {
    expect(new Set(ROUTES.map((r) => r.key)).size).toBe(ROUTES.length);
    expect(new Set(ROUTES.map((r) => r.path)).size).toBe(ROUTES.length);
  });

  it("places every route under the URL prefix of its portal", () => {
    for (const route of ROUTES) {
      expect(portalForPath(route.path), route.key).toBe(route.portal);
    }
  });

  it("requires a role for every portal route and none for public routes", () => {
    for (const route of ROUTES) {
      const minRole = "minRole" in route ? route.minRole : undefined;
      if (route.portal === "public") expect(minRole, route.key).toBeUndefined();
      if (route.portal === "student") expect(minRole, route.key).toBe("student");
      if (route.portal === "admin") expect(["staff", "admin"], route.key).toContain(minRole);
    }
  });

  it("has a page file for every route", () => {
    // Build the set of URL paths that have a page.tsx, ignoring route groups like (portal).
    const appDir = join(process.cwd(), "src", "app");
    const pages = new Set<string>();
    const walk = (dir: string, segments: string[]) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          const isGroup = entry.name.startsWith("(") && entry.name.endsWith(")");
          walk(join(dir, entry.name), isGroup ? segments : [...segments, entry.name]);
        } else if (entry.name === "page.tsx") {
          pages.add("/" + segments.join("/"));
        }
      }
    };
    walk(appDir, []);
    for (const route of ROUTES) {
      expect(pages.has(route.path), route.key).toBe(true);
    }
  });

  it("labels every route in both languages", () => {
    for (const route of ROUTES) {
      expect(route.label.en.trim(), route.key).not.toBe("");
      expect(route.label.si.trim(), route.key).not.toBe("");
    }
  });

  it("never puts dynamic routes in navigation", () => {
    for (const portal of ["public", "student", "admin"] as const) {
      for (const route of navRoutes(portal)) expect(route.path).not.toContain("[");
    }
  });

  it("has no placeholder screens left on the public site", () => {
    const all: readonly RouteDef[] = ROUTES;
    const unfinished = all.filter((r) => r.portal === "public" && r.status !== "live");
    expect(unfinished.map((r) => r.key)).toEqual([]);
  });

  it("orders the public navigation as designed", () => {
    expect(navRoutes("public").map((r) => r.path)).toEqual([
      "/",
      "/about",
      "/classes",
      "/results",
      "/timetable",
      "/resources",
      "/contact",
    ]);
  });

  it("keeps portals, sign-in and dynamic routes out of the sitemap", () => {
    const paths = sitemapRoutes().map((r) => r.path);
    expect(paths).toContain("/");
    expect(paths).toContain("/privacy");
    expect(paths).not.toContain("/login");
    expect(
      paths.some((p) => p.includes("[") || p.startsWith("/student") || p.startsWith("/admin")),
    ).toBe(false);
  });
});

describe("dictionaries", () => {
  it("have the same shape in Sinhala and English", () => {
    const shape = (value: unknown): unknown =>
      Array.isArray(value)
        ? value.map(shape)
        : value && typeof value === "object"
          ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]))
          : typeof value;
    expect(shape(getDictionary("si"))).toEqual(shape(getDictionary("en")));
  });

  it("leave no empty strings", () => {
    const empties: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (typeof value === "string") {
        if (value.trim() === "") empties.push(path);
      } else if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) walk(child, `${path}.${key}`);
      }
    };
    walk(getDictionary("si"), "si");
    walk(getDictionary("en"), "en");
    expect(empties).toEqual([]);
  });
});
