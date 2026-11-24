import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Release-pass guard rails for the authentication module. These read the source
 * so that a later edit cannot quietly reopen a hole the release review closed.
 */
const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) return sourceFiles(rel);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [rel] : [];
  });
}

describe("auth surface", () => {
  it("offers Google and the claim-activated email+password sign-in only: no sign-up, magic-link or anonymous call", () => {
    for (const file of sourceFiles("src")) {
      expect(read(file), file).not.toMatch(
        /\.signUp\(|signInWithOtp|signInWithIdToken|signInAnonymously|resetPasswordForEmail/,
      );
    }
  });

  it("password sign-in exists in exactly one reviewed server action (activated students only)", () => {
    const users = sourceFiles("src").filter(
      (file) => /auth\.signInWithPassword\(/.test(read(file)) && !/\.test\.tsx?$/.test(file),
    );
    expect(users.map((f) => f.replace(/\\/g, "/"))).toEqual(["src/app/auth/password/actions.ts"]);
  });

  it("only the Google button starts a sign-in, and it returns to our own origin", () => {
    const button = read("src/app/(public)/login/google-sign-in-button.tsx");
    expect(button).toContain('provider: "google"');
    expect(button).toContain("window.location.origin");
    expect(button).toContain("/auth/callback");
  });

  it("the callback only ever redirects within the site", () => {
    const route = read("src/app/auth/callback/route.ts");
    // Every redirect target passes through safeRedirectPath or a fixed login path.
    expect(route).toContain("safeRedirectPath(next");
    expect(route).not.toMatch(/redirect\(\s*(next|searchParams)/);
    expect(route).not.toMatch(/new URL\(\s*next/);
    // A deactivated or profile-less account is signed out before redirecting.
    expect(route).toMatch(/signOut\(\)/);
  });

  it("sign-out is POST only and refuses cross-site requests", () => {
    const route = read("src/app/auth/sign-out/route.ts");
    expect(route).toMatch(/export async function POST/);
    expect(route).not.toMatch(/export async function (GET|PUT|PATCH|DELETE)/);
    expect(route).toMatch(/origin/i);
    expect(route).toContain("403");
  });

  it("the refused-session route is GET only and signs out only a refused session", () => {
    const route = read("src/app/auth/refused/route.ts");
    expect(route).toMatch(/export async function GET/);
    expect(route).not.toMatch(/export async function (POST|PUT|PATCH|DELETE)/);
    expect(route).toContain("refused");
  });
});

describe("staff and roles screen", () => {
  const actions = read("src/app/admin/staff/actions.ts");

  it("every server action checks for an admin first", () => {
    const exported = [...actions.matchAll(/export async function (\w+)/g)].map((m) => m[1]!);
    expect([...exported].sort()).toEqual(["changeRole", "grantAccess", "setActive"]);
    for (const name of exported) {
      const body = actions.slice(actions.indexOf(`export async function ${name}`));
      const head = body.slice(0, 400);
      expect(head, name).toContain('actionContext("admin")');
    }
  });

  it("writes run under the admin's own session, never the service role", () => {
    for (const file of sourceFiles("src/app/admin/staff").concat(["src/lib/auth/staff.ts"])) {
      expect(read(file), file).not.toMatch(/supabase\/admin|createAdminClient|service_role/);
    }
  });

  it("the page is admin only", () => {
    expect(read("src/app/admin/staff/page.tsx")).toContain("requireAdmin");
  });

  it("an admin can only grant staff or admin", () => {
    expect(read("src/lib/auth/staff-rules.ts")).toContain('GRANTABLE_ROLES = ["staff", "admin"]');
  });
});

describe("role never comes from the client or from sign-in data", () => {
  it("session code reads the role from the profiles table only", () => {
    const session = read("src/lib/auth/session.ts");
    expect(session).not.toMatch(/user_metadata|app_metadata/);
    expect(session).toContain('.from("profiles")');
  });

  it("the callback reads the role from the profiles table only", () => {
    const route = read("src/app/auth/callback/route.ts");
    expect(route).not.toMatch(/user_metadata|app_metadata/);
    expect(route).toContain('.from("profiles")');
  });
});

describe("session cookies", () => {
  it("all three Supabase clients take their cookie attributes from one helper", () => {
    for (const file of ["server.ts", "session.ts", "client.ts"]) {
      const source = read(`src/lib/supabase/${file}`);
      expect(source, file).toContain("cookieOptions: sessionCookieOptions()");
    }
  });
});
