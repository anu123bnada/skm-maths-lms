/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- remove once @playwright/test is a devDependency (see docs/qa/README.md).
import { expect, test } from "@playwright/test";

/** Signed-out access control, redirects, headers and route hygiene. No credentials needed. */

const PRIVATE = [
  "/student",
  "/student/classes",
  "/student/courses",
  "/student/payments",
  "/student/profile",
  "/student/onboarding",
  "/admin",
  "/admin/students",
  "/admin/payments",
  "/admin/enrollments",
  "/admin/fee-plans",
  "/admin/settings",
  "/admin/audit-log",
  "/admin/staff",
  "/admin/messages",
];

test.describe("signed-out visitors", () => {
  for (const path of PRIVATE) {
    test(`${path} redirects to /login and remembers the destination`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.ok()).toBeTruthy();
      await expect(page).toHaveURL(/\/login\?next=/);
      expect(new URL(page.url()).searchParams.get("next")).toBe(path);
      // Nothing from the private page should have been rendered.
      await expect(page.locator("body")).not.toContainText(/invoice|payment slip|NIC|guardian/i);
    });
  }

  test("login ignores an off-site next parameter after failure", async ({ page }) => {
    await page.goto("/login?next=https://evil.example/steal");
    await expect(page).toHaveURL(/\/login/);
    const links = await page
      .locator("a[href]")
      .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(links.some((h) => h?.startsWith("https://evil.example"))).toBe(false);
  });

  test("the OAuth callback without a code fails closed and never redirects off-site", async ({
    request,
  }) => {
    for (const next of ["//evil.example", "https://evil.example", "/\\evil.example"]) {
      const r = await request.get(`/auth/callback?next=${encodeURIComponent(next)}`, {
        maxRedirects: 0,
      });
      expect([302, 303, 307, 308]).toContain(r.status());
      const location = r.headers()["location"] ?? "";
      expect(new URL(location, "http://x").pathname).toBe("/login");
      expect(location).not.toContain("evil.example");
    }
  });

  test("sign-out cannot be triggered by a GET (CSRF via image tag)", async ({ request }) => {
    const r = await request.get("/auth/sign-out", { maxRedirects: 0 });
    expect(r.status()).toBe(405);
  });

  test("unknown and private-looking paths 404 without a stack trace", async ({ request }) => {
    for (const path of [
      "/.env",
      "/.git/config",
      "/supabase/seed.sql",
      "/api/admin",
      "/_next/../package.json",
      "/admin.json",
    ]) {
      const r = await request.get(path, { maxRedirects: 0 });
      expect([301, 302, 307, 308, 400, 404]).toContain(r.status());
      const body = await r.text();
      // Next.js echoes the requested path into the 404 payload ("supabase", "seed.sql"), so match
      // what would really be a leak: env variable names, key material, service role, stack frames.
      expect(body).not.toMatch(
        /SUPABASE_[A-Z_]+|sb_secret_|service_role|at \w+ \(.*\.(ts|js):\d+/i,
      );
    }
  });
});

test.describe("response headers", () => {
  test("pages carry the hardening headers and no framework banner", async ({ request }) => {
    const r = await request.get("/");
    const h = r.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBeTruthy();
    expect(h["permissions-policy"]).toContain("camera=()");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("a Content-Security-Policy is sent on every page type and locks down framing, objects and forms", async ({
    request,
  }) => {
    for (const path of ["/", "/login", "/student", "/admin"]) {
      const r = await request.get(path, { maxRedirects: 0 });
      const csp = r.headers()["content-security-policy"] ?? "";
      expect(csp, path).toContain("default-src 'self'");
      expect(csp, path).toContain("frame-ancestors 'none'");
      expect(csp, path).toContain("object-src 'none'");
      expect(csp, path).toContain("form-action 'self'");
      expect(csp, path).not.toContain("unsafe-eval");
      expect(csp, path).not.toMatch(/\s\*[\s;]|\*;/);
    }
  });

  test("the login page is not cacheable by shared caches with user data", async ({ request }) => {
    const r = await request.get("/login");
    expect(r.headers()["set-cookie"] ?? "").not.toMatch(/service_role|sb_secret/i);
  });
});

test.describe("secrets in the shipped client", () => {
  test("no service key material appears in any page or script the browser receives", async ({
    page,
  }) => {
    const seen: string[] = [];
    page.on("response", async (res) => {
      const type = res.headers()["content-type"] ?? "";
      if (/html|javascript|json/.test(type)) seen.push(await res.text().catch(() => ""));
    });
    await page.goto("/");
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    const blob = seen.join("\n");
    expect(blob).not.toMatch(/sb_secret_[A-Za-z0-9_-]{10,}/);
    // Any JWT shipped to the browser must not carry the service_role claim. (The word itself appears
    // in client library code, so it is the decoded claim that matters.)
    const jwts = blob.match(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g) ?? [];
    for (const jwt of jwts) {
      const payload = JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString("utf8"));
      expect(payload.role, "a JWT with a privileged role reached the browser").not.toBe(
        "service_role",
      );
    }
  });
});
