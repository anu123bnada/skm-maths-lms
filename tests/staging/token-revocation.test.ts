/**
 * STAGING-ONLY: proves that an access token issued before a credential reset is refused at the
 * actual database REST boundary (PostgREST), not only by the application. Real Auth, real
 * PostgREST, real RLS. Run with:
 *
 *   STAGING_E2E=1 node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/staging/token-revocation.test.ts
 *
 * Synthetic users only (emails end in @example.test); they are deleted afterwards.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const STAGING_REF = "guppmkgohsmzgcyefzti";
const enabled =
  process.env.STAGING_E2E === "1" &&
  (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").includes(STAGING_REF);
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const stamp = Date.now();

describe.skipIf(!enabled)("old access tokens at the database boundary (staging)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Db = SupabaseClient<any, "public", any>;
  let admin: Db;
  let url = "";
  let key = "";
  const users: Record<string, { id: string; email: string; password: string }> = {};
  const pw = () => `Tst-${Math.random().toString(36).slice(2, 12)}!9`;

  const signIn = async (who: string) => {
    const client = createClient(url, key, opts);
    const { data, error } = await client.auth.signInWithPassword({
      email: users[who]!.email,
      password: users[who]!.password,
    });
    expect(error).toBeNull();
    return { access: data.session!.access_token, refresh: data.session!.refresh_token };
  };
  const headers = (token: string) => ({ apikey: key, Authorization: `Bearer ${token}` });
  const ownProfile = async (token: string, id: string) => {
    const r = await fetch(`${url}/rest/v1/profiles?id=eq.${id}&select=id,role`, { headers: headers(token) });
    return { status: r.status, rows: (await r.json()) as unknown[] };
  };

  beforeAll(async () => {
    url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin;
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
    admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, opts);
    for (const who of ["victim", "bystander"]) {
      const email = `test-token-${who}-${stamp}@example.test`;
      const password = pw();
      const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      expect(created.error).toBeNull();
      users[who] = { id: created.data.user!.id, email, password };
    }
  }, 60_000);

  afterAll(async () => {
    for (const u of Object.values(users)) await admin.auth.admin.deleteUser(u.id);
    await admin.from("security_events").delete().in("user_id", Object.values(users).map((u) => u.id));
  }, 60_000);

  it("refuses a pre-reset token on direct REST reads and writes; new sign-ins and other users are fine", async () => {
    const victimOld = await signIn("victim");
    const bystander = await signIn("bystander");
    const v = users.victim!.id;
    expect((await ownProfile(victimOld.access, v)).rows).toHaveLength(1);

    // what a password reset does after the new password is saved
    const revoked = await admin.rpc("revoke_user_sessions", { p_user_id: v });
    expect(revoked.error).toBeNull();

    // 1. the Auth server and the refresh token
    expect((await admin.auth.getUser(victimOld.access)).error).not.toBeNull();
    const refreshed = await createClient(url, key, opts).auth.refreshSession({
      refresh_token: victimOld.refresh,
    });
    expect(refreshed.error).not.toBeNull();

    // 2. the database REST API itself: reads return nothing, writes change nothing
    const read = await ownProfile(victimOld.access, v);
    expect(read.rows).toHaveLength(0);
    const write = await fetch(`${url}/rest/v1/profiles?id=eq.${v}`, {
      method: "PATCH",
      headers: { ...headers(victimOld.access), "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ phone: "0771112222" }),
    });
    expect(await write.json()).toEqual([]);
    const stored = await admin.from("profiles").select("phone").eq("id", v).single();
    expect((stored.data as { phone: string | null }).phone).not.toBe("0771112222");

    // 3. a new sign-in works straight away; an unrelated user's token is untouched
    const victimNew = await signIn("victim");
    expect((await ownProfile(victimNew.access, v)).rows).toHaveLength(1);
    expect((await ownProfile(bystander.access, users.bystander!.id)).rows).toHaveLength(1);
  }, 90_000);
});
