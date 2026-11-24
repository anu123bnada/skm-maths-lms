/**
 * STAGING-ONLY end-to-end test of the real claim service against the real Supabase project.
 * Skipped unless STAGING_E2E=1 and the Supabase URL is the staging project. Run with:
 *
 *   STAGING_E2E=1 NOTIFY_MODE=mock node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/staging
 *
 * All data is synthetic (names start with TEST) and removed at the end. Nothing is sent: the mock
 * adapter records messages in memory.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const STAGING_REF = "guppmkgohsmzgcyefzti";
const enabled =
  process.env.STAGING_E2E === "1" &&
  (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").includes(STAGING_REF);

const stamp = Date.now();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const pw = (n: number) => `Tst-${Math.random().toString(36).slice(2, 12)}!${n}`;

describe.skipIf(!enabled)("claim flow on staging (real Auth + database)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Db = SupabaseClient<any, "public", any>;
  let admin: Db;
  let staff: Db;
  let svc: typeof import("@/lib/claims/service");
  let mock: typeof import("@/lib/notify/providers");
  const authIds: string[] = [];
  const studentIds: string[] = [];
  let grade = "";
  let year = "";
  const phone = `0770${String(stamp).slice(-6)}`;

  const create = async (name: string, adm: string, guardianPhone = phone) => {
    const { data, error } = await staff.rpc("admin_create_student", {
      p_full_name: name,
      p_admission_no: adm,
      p_grade_id: grade,
      p_academic_year_id: year,
      p_school: null,
      p_student_phone: null,
      p_guardian_name: "TEST Guardian",
      p_guardian_relationship: "mother",
      p_guardian_phone: guardianPhone,
      p_guardian_whatsapp: null,
      p_guardian_email: null,
      p_confirm_possible_duplicate: true,
    });
    expect(error).toBeNull();
    studentIds.push(data as string);
    return data as string;
  };
  const tokenOf = (link: string) => link.split("/claim/")[1]!;
  const lastCode = () =>
    /(\d{6})/.exec(mock.mockOutbox.filter((m) => m.template === "claim_code").at(-1)!.body)![1]!;

  beforeAll(async () => {
    process.env.NOTIFY_MODE = "mock";
    svc = await import("@/lib/claims/service");
    mock = await import("@/lib/notify/providers");
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin;
    admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, opts);
    const email = `test-staff-${stamp}@example.test`;
    const password = pw(1);
    const user = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: "TEST Staff" },
    });
    authIds.push(user.data.user!.id);
    await admin.from("profiles").update({ role: "staff" }).eq("id", user.data.user!.id);
    staff = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);
    await staff.auth.signInWithPassword({ email, password });
    grade = (
      (await admin.from("grades").select("id").eq("level", 10).single()).data as { id: string }
    ).id;
    year = (
      (await admin.from("academic_years").select("id").limit(1).single()).data as { id: string }
    ).id;
  }, 60_000);

  afterAll(async () => {
    for (const id of studentIds) await admin.from("results").delete().eq("student_id", id);
    for (const id of authIds) await admin.auth.admin.deleteUser(id);
    for (const id of studentIds) await admin.from("profiles").delete().eq("id", id);
    const left = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .ilike("full_name", `TEST %${stamp}`);
    expect(left.count ?? 0).toBe(0);
  }, 60_000);

  it("runs the whole journey on one student id and keeps the marks", async () => {
    const sid = await create(`TEST Child ${stamp}`, `TEST-${stamp}`);
    const klass = (await admin.from("classes").select("id").limit(1).maybeSingle()).data as {
      id: string;
    } | null;
    if (klass) {
      await admin.from("results").insert({
        student_id: sid,
        class_id: klass.id,
        exam_kind: "monthly_paper",
        title: `TEST Weekly ${stamp}`,
        exam_date: "2026-11-15",
        marks: 17,
        max_marks: 20,
        is_published: true,
      });
    }

    const invite = await svc.createInvitation({ studentId: sid, createdBy: authIds[0]! });
    expect(invite.ok).toBe(true);
    if (!invite.ok) return;
    const token = tokenOf(invite.link);
    // mock mode "sent" the invitation by SMS; the link and the plain token are not stored anywhere
    expect(invite.delivery.every((d) => d.status === "sent")).toBe(true);
    const stored = await admin.from("student_claims").select("token_hash").eq("student_id", sid);
    expect(JSON.stringify(stored.data)).not.toContain(token);
    const outbox = await admin
      .from("notification_outbox")
      .select("payload, last_error, to_address")
      .eq("student_id", sid);
    expect(JSON.stringify(outbox.data)).not.toContain(token);

    // the link alone proves nothing
    expect(
      await svc.completeClaim(token, {
        email: `a${stamp}@example.test`,
        password: pw(2),
        fullName: "x",
      }),
    ).toEqual({ ok: false, error: "not_verified" });
    expect(await svc.verifyCode(token, "123456")).toEqual({ ok: false, error: "no_code" });

    const asked = await svc.requestCode(token);
    expect(asked.ok).toBe(true);
    expect(await svc.requestCode(token)).toEqual({ ok: false, error: "too_soon" });
    const code = lastCode();
    expect(await svc.verifyCode(token, code === "000000" ? "000001" : "000000")).toEqual({
      ok: false,
      error: "wrong_code",
    });
    expect(await svc.verifyCode(token, code)).toEqual({ ok: true });

    // weak / invalid input is refused before anything is created
    expect(
      await svc.completeClaim(token, { email: "nope", password: pw(3), fullName: "x" }),
    ).toEqual({ ok: false, error: "bad_email" });
    expect(
      await svc.completeClaim(token, {
        email: `c${stamp}@example.test`,
        password: "short",
        fullName: "x",
      }),
    ).toEqual({ ok: false, error: "weak_password" });

    const email = `test-child-${stamp}@example.test`;
    const password = pw(4);
    expect(await svc.completeClaim(token, { email, password, fullName: "x" })).toEqual({
      ok: true,
    });
    authIds.push(sid);

    // the link cannot be reused, and the student cannot be invited again
    expect(
      await svc.completeClaim(token, {
        email: `d${stamp}@example.test`,
        password: pw(5),
        fullName: "x",
      }),
    ).toEqual({ ok: false, error: "already_used" });
    // A claimed student with an email login can only get a password RESET link (it never changes
    // the email); the invitation to create a login is no longer available.
    const again = await svc.createInvitation({ studentId: sid, createdBy: authIds[0]! });
    expect(again.ok).toBe(true);
    expect(await svc.invitationStatus(tokenOf((again as { link: string }).link))).toMatchObject({
      ok: true,
      reset: true,
    });

    const child = createClient(
      new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      opts,
    );
    const signed = await child.auth.signInWithPassword({ email, password });
    expect(signed.data.user?.id).toBe(sid);
    const me = await child.from("students").select("id, claim_status").eq("id", sid).single();
    expect(me.data).toEqual({ id: sid, claim_status: "claimed" });
    if (klass) {
      const mine = await child.from("results").select("marks").eq("student_id", sid);
      expect((mine.data ?? []).map((r) => Number((r as { marks: number }).marks))).toEqual([17]);
    }
    const count = await admin
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("id", sid);
    expect(count.count).toBe(1);
  }, 120_000);

  it("locks an invitation after five wrong codes", async () => {
    const sid = await create(`TEST Lock ${stamp}`, `TEST-L-${stamp}`);
    const invite = await svc.createInvitation({ studentId: sid, createdBy: authIds[0]! });
    if (!invite.ok) throw new Error("no invite");
    const token = tokenOf(invite.link);
    await svc.requestCode(token);
    const real = lastCode();
    const wrong = real === "111111" ? "222222" : "111111";
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await svc.verifyCode(token, wrong));
    expect(results.at(-1)).toEqual({ ok: false, error: "locked" });
    // even the right code no longer works: the invitation was revoked
    expect(await svc.verifyCode(token, real)).toEqual({ ok: false, error: "revoked" });
  }, 120_000);

  it("two children sharing one guardian phone get independent invitations", async () => {
    const a = await create(`TEST Sib A ${stamp}`, `TEST-A-${stamp}`);
    const b = await create(`TEST Sib B ${stamp}`, `TEST-B-${stamp}`);
    const ia = await svc.createInvitation({ studentId: a, createdBy: authIds[0]! });
    const ib = await svc.createInvitation({ studentId: b, createdBy: authIds[0]! });
    if (!ia.ok || !ib.ok) throw new Error("no invite");
    expect(tokenOf(ia.link)).not.toBe(tokenOf(ib.link));
    await svc.requestCode(tokenOf(ia.link));
    const codeA = lastCode();
    // A's code does not open B's invitation
    await svc.requestCode(tokenOf(ib.link));
    expect(
      await svc.verifyCode(tokenOf(ib.link), codeA === lastCode() ? "999999" : codeA),
    ).toMatchObject({ ok: false });
    // and activating A leaves B unclaimed
    expect(await svc.verifyCode(tokenOf(ia.link), codeA)).toEqual({ ok: true });
    expect(
      await svc.completeClaim(tokenOf(ia.link), {
        email: `sib-a-${stamp}@example.test`,
        password: pw(6),
        fullName: "x",
      }),
    ).toEqual({ ok: true });
    authIds.push(a);
    const stateB = await admin.from("students").select("claim_status").eq("id", b).single();
    expect((stateB.data as { claim_status: string }).claim_status).toBe("unclaimed");
  }, 120_000);

  it("an expired invitation is refused", async () => {
    const sid = await create(`TEST Expiry ${stamp}`, `TEST-E-${stamp}`);
    const invite = await svc.createInvitation({ studentId: sid, createdBy: authIds[0]! });
    if (!invite.ok) throw new Error("no invite");
    await admin
      .from("student_claims")
      .update({
        expires_at: new Date(Date.now() - 1000).toISOString(),
        created_at: new Date(Date.now() - 86_400_000).toISOString(),
      })
      .eq("student_id", sid);
    expect(await svc.requestCode(tokenOf(invite.link))).toEqual({ ok: false, error: "expired" });
  }, 60_000);

  it("a guardian can reset the password of a claimed student, and only the password changes", async () => {
    const sid = await create(`TEST Reset ${stamp}`, `TEST-R-${stamp}`);
    const email = `reset${stamp}@example.test`;
    const oldPassword = pw(7);
    const claimAccount = async (invitePassword: string) => {
      const invite = await svc.createInvitation({ studentId: sid, createdBy: authIds[0]! });
      if (!invite.ok) throw new Error("no invite");
      const token = tokenOf(invite.link);
      await svc.requestCode(token);
      expect((await svc.verifyCode(token, lastCode())).ok).toBe(true);
      return svc.completeClaim(token, { email, password: invitePassword, fullName: "TEST Reset" });
    };
    expect(await claimAccount(oldPassword)).toEqual({ ok: true });
    authIds.push(sid);

    // an existing signed-in session (this is what a compromised device would hold)
    const sessionUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin;
    const oldDevice = createClient(
      sessionUrl,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      opts,
    );
    const oldSession = await oldDevice.auth.signInWithPassword({ email, password: oldPassword });
    expect(oldSession.error).toBeNull();
    const oldAccessToken = oldSession.data.session!.access_token;
    const oldRefreshToken = oldSession.data.session!.refresh_token;
    expect((await admin.auth.getUser(oldAccessToken)).error).toBeNull();

    // staff can create a reset link now that the student is claimed
    const reset = await svc.createInvitation({ studentId: sid, createdBy: authIds[0]! });
    expect(reset.ok).toBe(true);
    if (!reset.ok) return;
    const token = tokenOf(reset.link);
    expect(await svc.invitationStatus(token)).toEqual({ ok: true, verified: false, reset: true });

    // the link alone proves nothing
    const newPassword = pw(8);
    expect(await svc.completeClaim(token, { email, password: newPassword, fullName: "x" })).toEqual(
      { ok: false, error: "not_verified" },
    );
    await svc.requestCode(token);
    expect((await svc.verifyCode(token, lastCode())).ok).toBe(true);

    // an email typed into the form is ignored: the login keeps its own address
    const done = await svc.completeClaim(token, {
      email: `attacker${stamp}@example.test`,
      password: newPassword,
      fullName: "x",
    });
    expect(done).toEqual({ ok: true });
    const user = await admin.auth.admin.getUserById(sid);
    expect(user.data.user?.email).toBe(email);

    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin;
    const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);
    expect(
      (await anon.auth.signInWithPassword({ email, password: oldPassword })).error,
    ).not.toBeNull();
    expect((await anon.auth.signInWithPassword({ email, password: newPassword })).error).toBeNull();

    // the old session is dead: the Auth server rejects its access token and it cannot be refreshed
    expect((await admin.auth.getUser(oldAccessToken)).error).not.toBeNull();
    const refreshed = await createClient(
      sessionUrl,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      opts,
    ).auth.refreshSession({ refresh_token: oldRefreshToken });
    expect(refreshed.error).not.toBeNull();

    // security events were recorded (no secrets in them)
    const events = await admin.from("security_events").select("kind, detail").eq("user_id", sid);
    const kinds = (events.data ?? []).map((e) => e.kind as string);
    expect(kinds).toEqual(
      expect.arrayContaining(["reset_link_created", "password_reset", "sessions_revoked"]),
    );
    expect(JSON.stringify(events.data)).not.toContain(newPassword);

    // the link works once
    expect((await svc.requestCode(token)).ok).toBe(false);
  }, 90_000);

  it("two simultaneous claims of the same link create exactly one login", async () => {
    const sid = await create(`TEST Race ${stamp}`, `TEST-X-${stamp}`);
    const invite = await svc.createInvitation({ studentId: sid, createdBy: authIds[0]! });
    if (!invite.ok) throw new Error("no invite");
    const token = tokenOf(invite.link);
    await svc.requestCode(token);
    expect((await svc.verifyCode(token, lastCode())).ok).toBe(true);
    const attempt = (n: number) =>
      svc.completeClaim(token, {
        email: `race${n}-${stamp}@example.test`,
        password: pw(40 + n),
        fullName: "TEST Race",
      });
    const results = await Promise.all([attempt(1), attempt(2), attempt(3)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    authIds.push(sid);
    const users = await admin.auth.admin.getUserById(sid);
    expect(users.data.user?.id).toBe(sid);
    const row = await admin.from("students").select("claim_status").eq("id", sid).single();
    expect((row.data as { claim_status: string }).claim_status).toBe("claimed");
    const profiles = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("id", sid);
    expect(profiles.count).toBe(1);
  }, 90_000);

  it("a claim link for one student cannot be used on another, and a wrong guardian code never helps", async () => {
    const a = await create(`TEST OwnerA ${stamp}`, `TEST-OA-${stamp}`);
    const b = await create(`TEST OwnerB ${stamp}`, `TEST-OB-${stamp}`);
    const inviteA = await svc.createInvitation({ studentId: a, createdBy: authIds[0]! });
    const inviteB = await svc.createInvitation({ studentId: b, createdBy: authIds[0]! });
    if (!inviteA.ok || !inviteB.ok) throw new Error("no invite");
    const tokenA = tokenOf(inviteA.link);
    const tokenB = tokenOf(inviteB.link);
    await svc.requestCode(tokenA);
    const codeA = lastCode();
    // A's code does not verify B's link
    await svc.requestCode(tokenB);
    expect((await svc.verifyCode(tokenB, codeA === lastCode() ? "000000" : codeA)).ok).toBe(false);
    // B was never verified, so completing it is refused
    expect(
      await svc.completeClaim(tokenB, {
        email: `b${stamp}@example.test`,
        password: pw(50),
        fullName: "x",
      }),
    ).toEqual({ ok: false, error: "not_verified" });
    // a made-up token is just an invalid link
    expect(await svc.requestCode("A".repeat(43))).toEqual({ ok: false, error: "invalid_link" });
  }, 90_000);
});
