/**
 * Agent 09: static audit of application source. Cheap guards that catch the classic
 * regressions: an unguarded server action, the service-role key leaking toward the
 * browser, raw HTML injection, an open redirect, or a missing security header.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { homePathForRole, portalForPath, safeRedirectPath } from "@/lib/auth/roles";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}
const rel = (f: string) => relative(ROOT, f).replaceAll("\\", "/");
const files = walk(SRC).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f));
const read = (f: string) => readFileSync(f, "utf8");

const GUARD =
  /actionContext\(|await context\("(?:staff|admin)"\)|getSessionProfile\(|requireStudent\(|requirePortal\(|requireAdmin\(|studentContext\(/;
/** Server actions that are public by design. Adding to this list needs Agent 09 review. */
const PUBLIC_ACTIONS = new Set([
  "src/app/(public)/contact/actions.ts",
  "src/i18n/actions.ts", // language cookie only, no data access
  // Sign-in itself: verifies the credentials with Supabase Auth and refuses deactivated accounts.
  "src/app/auth/password/actions.ts",
  // Account claiming: authorised by the secret link PLUS a one-time code sent to the guardian's
  // registered phone (src/lib/claims/service.ts), never by a session. Reviewed by Agent 01.
  "src/app/claim/[token]/actions.ts",
  // Guardian report: link + one-time code to the guardian's registered phone, then a server session.
  "src/app/report/[token]/actions.ts",
]);

function exportedActions(source: string) {
  const parts = source.split(/^export async function /m).slice(1);
  return parts.map((p) => ({ name: p.slice(0, p.indexOf("(")), body: p }));
}

describe("server actions", () => {
  const actionFiles = files.filter((f) => read(f).trimStart().startsWith('"use server"'));

  it("finds the action files (guards the guard)", () => {
    expect(actionFiles.length).toBeGreaterThanOrEqual(8);
  });

  it.each(actionFiles.map((f) => [rel(f), f] as const))(
    "%s: every exported action checks the caller",
    (name, file) => {
      if (PUBLIC_ACTIONS.has(name)) return;
      const source = read(file);
      for (const action of exportedActions(source)) {
        const delegate = /return (\w+)\(/.exec(action.body)?.[1];
        const delegateBody = delegate
          ? new RegExp(`function ${delegate}\\b[\\s\\S]*?\\n}\\n`).exec(source)?.[0]
          : "";
        expect(
          GUARD.test(action.body) || GUARD.test(delegateBody ?? ""),
          `${name}:${action.name} has no auth guard`,
        ).toBe(true);
      }
    },
  );

  it("admin-only actions (fee plans, settings) demand the admin role", () => {
    for (const f of ["src/app/admin/fee-plans/actions.ts", "src/app/admin/settings/actions.ts"]) {
      const actions = exportedActions(read(join(ROOT, f)));
      for (const a of actions) expect(a.body, `${f}:${a.name}`).toMatch(/actionContext\("admin"\)/);
    }
  });

  it("actions validate ids before using them in queries", () => {
    for (const f of actionFiles.filter((x) => rel(x).startsWith("src/app/admin"))) {
      const src = read(f);
      // Ids are validated either directly or through the shared parser (r.uuid) in src/lib/admin.
      if (/\.eq\("id"/.test(src)) expect(src, rel(f)).toMatch(/isUuid\(|parse\w+\(/);
    }
  });
});

describe("secrets", () => {
  it("the service-role client is imported only where reviewed", () => {
    const users = files
      .filter((f) => /createAdminClient/.test(read(f)) && !rel(f).endsWith("supabase/admin.ts"))
      .map(rel);
    // contact form; claim and guardian services (token + OTP checks run before any read or write);
    // the publish announcement (called only after a staff publish succeeded); notification outbox
    // and worker (server-only jobs); the delivery webhook (writes only after verifying the provider's
    // signature over the raw body).
    expect(users).toEqual([
      "src/app/(public)/contact/actions.ts",
      "src/app/api/webhooks/notify/[provider]/route.ts",
      "src/lib/claims/service.ts",
      "src/lib/guardian/consent.ts",
      "src/lib/guardian/notify.ts",
      "src/lib/guardian/service.ts",
      "src/lib/notify/outbox.ts",
      "src/lib/notify/worker.ts",
    ]);
  });

  it("no client component can import server-only modules or the secret", () => {
    for (const f of files) {
      const s = read(f);
      if (s.trimStart().startsWith('"use client"')) {
        expect(s, rel(f)).not.toMatch(
          /SUPABASE_SECRET_KEY|supabase\/admin|supabase\/server|server-only/,
        );
      }
    }
  });

  it("public claim and report actions reach the database only through their reviewed services", () => {
    for (const [file, service] of [
      ["src/app/claim/[token]/actions.ts", /@\/lib\/claims\/service/],
      ["src/app/report/[token]/actions.ts", /@\/lib\/guardian\/service/],
    ] as const) {
      const source = read(join(ROOT, file));
      expect(source, file).not.toMatch(/createAdminClient|supabase\/admin|createClient/);
      expect(source, file).toMatch(service);
    }
  });

  it("only the staff results actions can start a guardian announcement", () => {
    const callers = files
      .filter(
        (f) =>
          /notifyMarks(Published|Corrected)\(/.test(read(f)) &&
          !rel(f).endsWith("guardian/notify.ts"),
      )
      .map(rel);
    expect(callers).toEqual(["src/app/admin/results/actions.ts"]);
    expect(read(join(ROOT, "src/app/admin/results/actions.ts"))).toMatch(
      /actionContext\("staff"\)/,
    );
  });

  it("the guardian session cookie is HttpOnly and scoped to /report", () => {
    const source = read(join(ROOT, "src/app/report/[token]/actions.ts"));
    expect(source).toMatch(/httpOnly: true/);
    expect(source).toMatch(/path: "\/report"/);
    expect(source).toMatch(/sameSite: "lax"/);
  });

  it("the secret key is never exposed through a NEXT_PUBLIC variable", () => {
    for (const f of files)
      expect(read(f), rel(f)).not.toMatch(/NEXT_PUBLIC_[A-Z_]*(SECRET|SERVICE)/);
  });

  it("server-only modules declare it", () => {
    // DEFECT-007 fixed: supabase/server.ts declares it too.
    for (const f of [
      "src/lib/supabase/admin.ts",
      "src/lib/supabase/server.ts",
      "src/lib/auth/session.ts",
      "src/lib/admin/guard.ts",
    ]) {
      expect(read(join(ROOT, f)), f).toMatch(/import "server-only"/);
    }
  });

  it("env files are git-ignored", () => {
    expect(readFileSync(join(ROOT, ".gitignore"), "utf8")).toMatch(/\.env/);
  });
});

describe("injection and rendering", () => {
  it("no raw HTML injection or dynamic code execution in application code", () => {
    for (const f of files) {
      const s = read(f);
      expect(s, rel(f)).not.toMatch(/\binnerHTML\s*=|\beval\(|new Function\(/);
      // The one allowed use is JSON-LD, which must go through serializeJsonLd (it escapes "<").
      const raw = s.match(/dangerouslySetInnerHTML/g)?.length ?? 0;
      const safe = s.match(/__html: serializeJsonLd\(/g)?.length ?? 0;
      expect(raw, `${rel(f)} injects raw HTML that is not JSON-LD`).toBe(safe);
    }
  });

  it("JSON-LD serialisation cannot break out of its script element", async () => {
    const { serializeJsonLd } = await import("@/lib/public-seo");
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("<");
    expect(JSON.parse(out)).toEqual({ name: "</script><script>alert(1)</script>" });
  });

  it("no string-built SQL or PostgREST filter from raw form input", () => {
    for (const f of files) {
      expect(read(f), rel(f)).not.toMatch(/\.or\(`[^`]*\$\{|\.filter\(`[^`]*\$\{/);
    }
  });
});

describe("redirects", () => {
  const evil = [
    "//evil.example",
    "///evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "https://evil.example",
    "http://evil.example/x",
    "javascript:alert(1)",
    "/\t/evil.example",
    "/ /evil.example",
    "evil.example",
    "/..//evil.example",
    "/%2f/evil.example",
    "/%5cevil.example",
    "data:text/html,x",
    "",
  ];

  it("DEFECT-006 fixed: dot-segment payloads cannot become protocol-relative URLs", () => {
    for (const t of [
      "/..//evil.example",
      "/./..//evil.example/x",
      "/a/../..//evil.example?q=1",
      "/../..///evil.example",
    ]) {
      expect(safeRedirectPath(t, "/student"), t).toBe("/student");
    }
  });

  it.each(evil)("blocks %j", (target) => {
    const result = safeRedirectPath(target, "/student");
    const url = new URL(result, "https://app.example");
    expect(url.origin).toBe("https://app.example");
    expect(result.startsWith("//")).toBe(false);
  });

  // The real flow is login page (safeRedirectPath) -> Google -> /auth/callback (safeRedirectPath again,
  // then new URL(next, origin)). Kept as defence in depth now that DEFECT-006 is fixed at the source.
  const chain = [
    ...evil,
    "/..//evil.example",
    "/../..//evil.example",
    "/.//evil.example",
    "/a/..//evil.example",
    "/%2e%2e//evil.example",
    "/..///evil.example",
    "/./\evil.example",
  ];
  it.each(chain)("login -> callback chain ends on our own origin for %j", (target) => {
    const origin = "https://app.example";
    const atLogin = safeRedirectPath(target, "");
    const atCallback = safeRedirectPath(atLogin || null, "/student");
    expect(new URL(atCallback, origin).origin).toBe(origin);
  });

  it("keeps legitimate in-app paths with their query", () => {
    expect(safeRedirectPath("/student/lessons?x=1", "/")).toBe("/student/lessons?x=1");
  });

  it("portal classification cannot be dodged by path tricks", () => {
    for (const p of ["/admin", "/admin/", "/admin/payments", "/student", "/student/x"]) {
      expect(portalForPath(p), p).not.toBe("public");
    }
    // These are different routes in Next.js (case-sensitive, no implicit normalisation), so they 404 rather than leak.
    for (const p of ["/Admin", "/ADMIN", "/administrator", "/students", "/admin.json"]) {
      expect(portalForPath(p), p).toBe("public");
    }
    expect(homePathForRole("student")).toBe("/student");
    expect(homePathForRole("staff")).toBe("/admin");
  });
});

describe("headers and framework config", () => {
  const config = read(join(ROOT, "next.config.ts"));

  it.each(["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"])(
    "sets %s",
    (header) => {
      expect(config).toContain(header);
    },
  );

  it("hides the framework banner", () => {
    expect(config).toMatch(/poweredByHeader:\s*false/);
  });

  it("upgrade-insecure-requests is only sent by an https site", () => {
    // Sent unconditionally it rewrote every same-origin request on http://localhost to https
    // and broke all streamed portal pages in a local production build (found 19 Nov).
    expect(config).toMatch(/servesHttps && !isDev \? \["upgrade-insecure-requests"\] : \[\]/);
    expect(config).toMatch(
      /servesHttps = [^\n]*NEXT_PUBLIC_SITE_URL[^\n]*startsWith\("https:\/\/"\)/,
    );
  });

  it("DEFECT-005 fixed: a Content-Security-Policy ships, and the host sends HSTS", () => {
    expect(config).toContain("Content-Security-Policy");
    for (const directive of [
      "default-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ])
      expect(config, directive).toContain(directive);
    // Only the two allow-listed video players may be framed.
    expect(config).toContain(
      '"frame-src https://www.youtube-nocookie.com https://player.vimeo.com"',
    );
    const vercel = JSON.parse(read(join(ROOT, "vercel.json"))) as {
      headers: { headers: { key: string; value: string }[] }[];
    };
    const hsts = vercel.headers
      .flatMap((h) => h.headers)
      .find((h) => h.key === "Strict-Transport-Security");
    expect(hsts, "HSTS missing from vercel.json").toBeDefined();
    expect(Number(/max-age=(\d+)/.exec(hsts!.value)?.[1])).toBeGreaterThanOrEqual(31536000);
  });

  async function productionCsp(siteUrl: string) {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", siteUrl);
    vi.resetModules();
    const cfg = (await import("../../next.config")).default;
    vi.unstubAllEnvs();
    const rules = await cfg.headers!();
    return rules[0]!.headers.find((h) => h.key === "Content-Security-Policy")?.value ?? "";
  }

  it("DEFECT-005 verified: the evaluated production CSP has the locked-down directives", async () => {
    const csp = await productionCsp("https://example.test");
    expect(csp).not.toBe("");
    const directives = new Map(
      csp.split(";").map((d) => {
        const [name, ...values] = d.trim().split(/\s+/);
        return [name!, values] as const;
      }),
    );
    expect(directives.get("default-src")).toEqual(["'self'"]);
    expect(directives.get("object-src")).toEqual(["'none'"]);
    expect(directives.get("base-uri")).toEqual(["'self'"]);
    expect(directives.get("form-action")).toEqual(["'self'"]);
    expect(directives.get("frame-ancestors")).toEqual(["'none'"]);
    expect(directives.get("frame-src")).toEqual([
      "https://www.youtube-nocookie.com",
      "https://player.vimeo.com",
    ]);
    expect(directives.has("upgrade-insecure-requests"), "https site must upgrade").toBe(true);
    for (const [name, values] of directives) {
      expect(values, `${name} must not allow a wildcard`).not.toContain("*");
      expect(values, `${name} must not allow http:`).not.toContain("http:");
    }
    expect(csp, "'unsafe-eval' is development only").not.toContain("unsafe-eval");
    expect(csp).not.toContain("ws:");
  });

  it("the production CSP does not upgrade requests when the site URL is not https", async () => {
    expect(await productionCsp("http://localhost:3000")).not.toContain("upgrade-insecure-requests");
  });

  it("DEFECT-005 residual (accepted, tracked): script-src still allows 'unsafe-inline'", async () => {
    // Next.js inline bootstrap scripts need it until a nonce policy is adopted. Flip when removed.
    expect(await productionCsp("https://example.test")).toContain(
      "script-src 'self' 'unsafe-inline'",
    );
  });

  it("session cookie: Secure in production, SameSite=Lax, never SameSite=None", async () => {
    const { sessionCookieOptions } = await import("@/lib/supabase/cookie-options");
    expect(sessionCookieOptions("production")).toMatchObject({
      path: "/",
      sameSite: "lax",
      secure: true,
    });
    expect(sessionCookieOptions("development").secure).toBe(false);
  });

  it("RESIDUAL (accepted, tracked): the Supabase session cookie is readable by page script (not HttpOnly)", async () => {
    // The browser client must read the PKCE verifier, so HttpOnly stays off. That makes XSS the
    // main route to a stolen session, which is why the CSP and the no-raw-HTML rule matter.
    const { sessionCookieOptions } = await import("@/lib/supabase/cookie-options");
    expect(sessionCookieOptions("production")).not.toHaveProperty("httpOnly");
  });

  it("the proxy gates both portals and uses a verified user, not the cookie", () => {
    const proxy = read(join(ROOT, "src/proxy.ts"));
    expect(proxy).toMatch(/portalForPath\(pathname\) !== "public" && !isAuthenticated/);
    const session = read(join(ROOT, "src/lib/supabase/session.ts")).replace(/\/\/.*$/gm, "");
    expect(session).toContain("auth.getUser()");
    expect(session).not.toContain("getSession()");
  });
});
