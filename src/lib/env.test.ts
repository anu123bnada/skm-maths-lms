import { describe, expect, it } from "vitest";

import { normalizeSupabaseUrl } from "./env";

describe("normalizeSupabaseUrl", () => {
  it("keeps a bare project URL", () => {
    expect(normalizeSupabaseUrl("https://abc.supabase.co")).toBe("https://abc.supabase.co");
  });

  it("strips the REST path and trailing slash copied from the dashboard", () => {
    expect(normalizeSupabaseUrl("https://abc.supabase.co/rest/v1/")).toBe(
      "https://abc.supabase.co",
    );
    expect(normalizeSupabaseUrl(" https://abc.supabase.co/ ")).toBe("https://abc.supabase.co");
  });

  it("keeps a local port", () => {
    expect(normalizeSupabaseUrl("http://127.0.0.1:54321")).toBe("http://127.0.0.1:54321");
  });

  it("treats blank or invalid values as not configured", () => {
    expect(normalizeSupabaseUrl(undefined)).toBeUndefined();
    expect(normalizeSupabaseUrl("  ")).toBeUndefined();
    expect(normalizeSupabaseUrl("not a url")).toBeUndefined();
  });
});
