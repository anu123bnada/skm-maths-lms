import { afterEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/health/route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/health", () => {
  it("answers liveness without calling any dependency", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const res = await GET(new Request("http://localhost/api/health"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect((await res.json()).status).toBe("ok");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("deep check returns 503 and no secrets when Supabase is unreachable", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "super-secret-value");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("down"));
    const res = await GET(new Request("http://localhost/api/health?deep=1"));
    const text = JSON.stringify(await res.json());
    expect(res.status).toBe(503);
    expect(text).not.toContain("super-secret-value");
  });
});
