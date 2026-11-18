/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- remove once @playwright/test is a devDependency (see docs/qa/README.md).
import { randomBytes } from "node:crypto";

import { createClient } from "@supabase/supabase-js";
import type { BrowserContext } from "@playwright/test";

/**
 * Test-only sign-in for STAGING. Never use against production and never with real people.
 * Hard guard rails: staging flag, staging project ref, `test-` email prefix, own users only.
 */
const STAGING_REF = "guppmkgohsmzgcyefzti";

export type Role = "student" | "staff" | "admin";

export function stagingConfigured(): boolean {
  return (
    process.env.E2E_STAGING === "1" &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.includes(STAGING_REF)) &&
    Boolean(process.env.SUPABASE_SECRET_KEY) &&
    Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
  );
}

export type TestUser = { id: string; email: string; role: Role; cleanup: () => Promise<void> };

export async function createTestUser(role: Role, label: string): Promise<TestUser> {
  if (!stagingConfigured())
    throw new Error("Staging E2E is not configured; refusing to create users.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });

  const email = `test-${label}-${randomBytes(4).toString("hex")}@example.test`;
  const password = randomBytes(18).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `TEST ${label}` },
  });
  if (error || !data.user) throw new Error(`could not create test user: ${error?.message}`);
  const id = data.user.id;

  if (role !== "student") {
    const { error: roleError } = await admin.from("profiles").update({ role }).eq("id", id);
    if (roleError) throw new Error(`could not set role: ${roleError.message}`);
  }

  // Keep the password out of the returned object so it cannot leak into traces or reports.
  (globalThis as Record<string, unknown>)[`__pw_${id}`] = password;

  return {
    id,
    email,
    role,
    cleanup: async () => {
      if (!email.startsWith("test-")) return;
      await admin.auth.admin.deleteUser(id);
    },
  };
}

/** Signs the user in with the publishable key and stores the session cookie the app expects. */
export async function signIn(
  context: BrowserContext,
  user: TestUser,
  baseURL: string,
): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const password = (globalThis as Record<string, unknown>)[`__pw_${user.id}`] as string;
  const { data, error } = await anon.auth.signInWithPassword({ email: user.email, password });
  if (error || !data.session) throw new Error(`test sign-in failed: ${error?.message}`);

  // @supabase/ssr stores the session as base64url JSON in `sb-<ref>-auth-token`, chunked at ~3.1 kB.
  const ref = new URL(url).hostname.split(".")[0];
  const value = "base64-" + Buffer.from(JSON.stringify(data.session)).toString("base64url");
  const host = new URL(baseURL).hostname;
  const chunks = value.match(/.{1,3000}/g) ?? [];
  const cookies =
    chunks.length === 1
      ? [{ name: `sb-${ref}-auth-token`, value, domain: host, path: "/" }]
      : chunks.map((c, i) => ({
          name: `sb-${ref}-auth-token.${i}`,
          value: c,
          domain: host,
          path: "/",
        }));
  await context.addCookies(cookies);
}
