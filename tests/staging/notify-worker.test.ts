/**
 * STAGING-ONLY test of the notification worker against the real Supabase project (database
 * functions, RLS-bypassing service role, real claim function). Skipped unless STAGING_E2E=1 and the
 * URL is the staging project. Run with:
 *
 *   STAGING_E2E=1 NOTIFY_MODE=mock node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/staging/notify-worker.test.ts
 *
 * Providers are replaced by fake adapters: nothing is sent anywhere. All data is synthetic (names
 * start with TEST) and removed afterwards; the shared settings row is restored.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { Adapter, SendResult } from "@/lib/notify/providers";

vi.mock("server-only", () => ({}));

const STAGING_REF = "guppmkgohsmzgcyefzti";
const enabled =
  process.env.STAGING_E2E === "1" &&
  (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").includes(STAGING_REF);

const stamp = Date.now();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

describe.skipIf(!enabled)("notification worker on staging", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Db = SupabaseClient<any, "public", any>;
  let admin: Db;
  let worker: typeof import("@/lib/notify/worker");
  let outbox: typeof import("@/lib/notify/outbox");
  const authIds: string[] = [];
  const studentIds: string[] = [];
  let studentId = "";
  let guardianId = "";
  let resultId = "";
  let classId = "";
  let originalSettings: Record<string, unknown> = {};
  const phone = `0771${String(stamp).slice(-6)}`;

  const sequence = (results: SendResult[]) => {
    const calls: Parameters<Adapter>[0][] = [];
    const adapter: Adapter = async (message) => {
      calls.push(message);
      return results[Math.min(calls.length - 1, results.length - 1)]!;
    };
    return { adapter, calls };
  };
  const SENT: SendResult = { status: "sent", provider: "fake", providerMessageId: "fake-1" };
  const TEMP: SendResult = {
    status: "failed",
    provider: "fake",
    error: "http_429",
    retryable: true,
  };
  const PERM: SendResult = {
    status: "failed",
    provider: "fake",
    error: "http_400",
    retryable: false,
  };

  const consent = (channel: string, consented = true) =>
    admin
      .from("guardian_notification_prefs")
      .upsert(
        { guardian_id: guardianId, channel, consented },
        { onConflict: "guardian_id,channel" },
      );
  const job = async (key: string, over: Record<string, unknown> = {}) => {
    const queued = await outbox.queueIntent({
      kind: "marks_published",
      studentId,
      guardianId,
      channel: "sms",
      to: phone,
      payload: { title: `TEST Paper ${stamp}`, assessment_type: "weekly", result_id: resultId },
      idempotencyKey: `test-worker:${stamp}:${key}`,
      createdBy: null,
      ...over,
    });
    return queued.id;
  };
  const row = async (id: string) =>
    (await admin.from("notification_outbox").select("*").eq("id", id).single()).data as Record<
      string,
      unknown
    >;
  const runWith = (adapter: Adapter, extra = {}) =>
    worker.processDueNotifications({ limit: 100, adapterFor: () => adapter, ...extra });
  const makeDue = (id: string) =>
    admin
      .from("notification_outbox")
      .update({ next_attempt_at: new Date(Date.now() - 1000).toISOString() })
      .eq("id", id);

  beforeAll(async () => {
    worker = await import("@/lib/notify/worker");
    outbox = await import("@/lib/notify/outbox");
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin;
    admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, opts);
    const email = `test-worker-${stamp}@example.test`;
    const password = `Tst-${Math.random().toString(36).slice(2, 12)}!1`;
    const user = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    authIds.push(user.data.user!.id);
    await admin.from("profiles").update({ role: "staff" }).eq("id", user.data.user!.id);
    const staff = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);
    await staff.auth.signInWithPassword({ email, password });

    const grade = (await admin.from("grades").select("id").eq("level", 10).single()).data as {
      id: string;
    };
    const year = (await admin.from("academic_years").select("id").limit(1).single()).data as {
      id: string;
    };
    const created = await staff.rpc("admin_create_student", {
      p_full_name: `TEST Worker Child ${stamp}`,
      p_admission_no: `TEST-W-${stamp}`,
      p_grade_id: grade.id,
      p_academic_year_id: year.id,
      p_school: null,
      p_student_phone: null,
      p_guardian_name: "TEST Guardian",
      p_guardian_relationship: "mother",
      p_guardian_phone: phone,
      p_guardian_whatsapp: null,
      p_guardian_email: null,
      p_confirm_possible_duplicate: true,
    });
    expect(created.error).toBeNull();
    studentId = created.data as string;
    studentIds.push(studentId);
    guardianId = (
      (await admin.from("guardians").select("id").eq("student_id", studentId).single()).data as {
        id: string;
      }
    ).id;
    classId = ((await admin.from("classes").select("id").limit(1).single()).data as { id: string })
      .id;
    const inserted = await admin
      .from("results")
      .insert({
        student_id: studentId,
        class_id: classId,
        exam_kind: "monthly_paper",
        title: `TEST Paper ${stamp}`,
        exam_date: "2026-11-20",
        marks: 17,
        max_marks: 20,
        is_published: true,
      })
      .select("id")
      .single();
    expect(inserted.error).toBeNull();
    resultId = (inserted.data as { id: string }).id;
    originalSettings = (await admin.from("notification_settings").select("*").single())
      .data as Record<string, unknown>;
    await consent("sms");
  }, 90_000);

  afterAll(async () => {
    const restore = { ...originalSettings };
    delete restore.id;
    delete restore.updated_at;
    if (Object.keys(restore).length)
      await admin.from("notification_settings").update(restore).eq("id", true);
    await admin.from("notification_outbox").delete().in("student_id", studentIds);
    await admin.from("guardian_report_links").delete().in("student_id", studentIds);
    for (const id of studentIds) await admin.from("results").delete().eq("student_id", id);
    for (const id of studentIds) await admin.from("profiles").delete().eq("id", id);
    for (const id of authIds) await admin.auth.admin.deleteUser(id);
    const left = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .ilike("full_name", `TEST Worker Child ${stamp}`);
    expect(left.count ?? 0).toBe(0);
  }, 60_000);

  it("delivers a job: fresh link at dispatch, nothing secret stored with the job", async () => {
    const id = await job("success");
    const { adapter, calls } = sequence([SENT]);
    const summary = await runWith(adapter);
    expect(summary.sent).toBeGreaterThanOrEqual(1);
    const r = await row(id);
    expect(r.status).toBe("sent");
    expect(r.attempts).toBe(1);
    expect(r.provider_message_id).toBe("fake-1");
    const mine = calls.find((c) => c.idempotencyKey === id)!;
    expect(mine.body).toMatch(/\/report\//);
    expect(mine.body).not.toMatch(/\b17\b/); // no marks in the message
    const url = /(https?:\/\/\S+\/report\/\S+)/.exec(mine.body)![1]!;
    const token = url.split("/report/")[1]!;
    expect(JSON.stringify(r)).not.toContain(token);
    expect(JSON.stringify(r.payload)).not.toContain("report");
    const links = await admin
      .from("guardian_report_links")
      .select("token_hash")
      .eq("student_id", studentId);
    expect(JSON.stringify(links.data)).not.toContain(token);
  }, 60_000);

  it("is idempotent: queueing the same event twice makes one job", async () => {
    const a = await job("dup");
    const b = await outbox.queueIntent({
      kind: "marks_published",
      studentId,
      guardianId,
      channel: "sms",
      to: phone,
      payload: {},
      idempotencyKey: `test-worker:${stamp}:dup`,
      createdBy: null,
    });
    expect(b).toMatchObject({ id: a, duplicate: true });
    const { adapter, calls } = sequence([SENT]);
    await runWith(adapter);
    await runWith(adapter);
    expect(calls.filter((c) => c.idempotencyKey === a)).toHaveLength(1);
  }, 60_000);

  it("retries a temporary failure with backoff and then delivers", async () => {
    const id = await job("retry");
    const first = sequence([TEMP]);
    await runWith(first.adapter);
    let r = await row(id);
    expect(r.status).toBe("queued");
    expect(r.attempts).toBe(1);
    expect(r.last_error).toBe("http_429");
    expect(new Date(r.next_attempt_at as string).getTime()).toBeGreaterThan(Date.now());
    // not due yet: a second run leaves it alone
    const idle = sequence([SENT]);
    await runWith(idle.adapter);
    expect(idle.calls.find((c) => c.idempotencyKey === id)).toBeUndefined();
    // due again → delivered
    await makeDue(id);
    const second = sequence([SENT]);
    await runWith(second.adapter);
    r = await row(id);
    expect(r.status).toBe("sent");
    expect(r.attempts).toBe(2);
  }, 90_000);

  it("gives up after the maximum number of attempts, and on permanent failure at once", async () => {
    const id = await job("max", {});
    await admin.from("notification_outbox").update({ max_attempts: 2 }).eq("id", id);
    await runWith(sequence([TEMP]).adapter);
    await makeDue(id);
    await runWith(sequence([TEMP]).adapter);
    const r = await row(id);
    expect(r.status).toBe("failed");
    expect(r.attempts).toBe(2);
    expect(String(r.last_error)).toContain("max_attempts");

    const perm = await job("perm");
    await runWith(sequence([PERM]).adapter);
    const p = await row(perm);
    expect(p.status).toBe("failed");
    expect(p.attempts).toBe(1);
    expect(String(p.last_error)).toContain("permanent");
  }, 90_000);

  it("never retries an ambiguous answer or a timeout automatically", async () => {
    const amb = await job("ambiguous");
    await runWith(
      sequence([{ status: "ambiguous", provider: "fake", error: "timeout_after_request_sent" }])
        .adapter,
    );
    expect((await row(amb)).status).toBe("unconfirmed");
    const hang = await job("hang");
    const never: Adapter = () => new Promise(() => {});
    await runWith(never, { sendTimeoutMs: 100 });
    expect((await row(hang)).status).toBe("unconfirmed");
    // neither is claimed again
    const again = sequence([SENT]);
    await runWith(again.adapter);
    expect(
      again.calls.find((c) => [amb, hang].includes(c.idempotencyKey as string)),
    ).toBeUndefined();
  }, 90_000);

  it("flags a job whose worker died mid-send as unconfirmed, and expires stale one-time-code rows", async () => {
    const stuck = await job("stuck");
    await admin
      .from("notification_outbox")
      .update({ status: "sending", locked_until: new Date(Date.now() - 60_000).toISOString() })
      .eq("id", stuck);
    const otp = await admin
      .from("notification_outbox")
      .insert({
        kind: "claim_code",
        student_id: studentId,
        guardian_id: guardianId,
        channel: "sms",
        to_address: phone,
        template: "claim_code",
        idempotency_key: `test-worker:${stamp}:otp`,
        expires_at: new Date(Date.now() - 1000).toISOString(),
        max_attempts: 1,
      })
      .select("id")
      .single();
    const sendSpy = sequence([SENT]);
    await runWith(sendSpy.adapter);
    expect((await row(stuck)).status).toBe("unconfirmed");
    expect((await row((otp.data as { id: string }).id)).status).toBe("expired");
    expect(sendSpy.calls.find((c) => c.template === "claim_code")).toBeUndefined();
  }, 60_000);

  it("re-checks consent, settings and published state at send time", async () => {
    // consent withdrawn after queueing
    await consent("whatsapp", false);
    const noConsent = await job("noconsent", { channel: "whatsapp" });
    // result unpublished after queueing
    const unpublished = await job("unpublished");
    await admin.from("results").update({ is_published: false }).eq("id", resultId);
    // channel switched off in settings
    await admin.from("notification_settings").update({ email_enabled: false }).eq("id", true);
    await consent("email");
    const channelOff = await job("channeloff", { channel: "email", to: "guardian@example.test" });
    const spy = sequence([SENT]);
    await runWith(spy.adapter);
    expect((await row(noConsent)).skipped_reason).toBe("no_consent");
    expect((await row(unpublished)).skipped_reason).toBe("no_longer_published");
    expect((await row(channelOff)).skipped_reason).toBe("channel_disabled");
    expect(
      spy.calls.find((c) =>
        [noConsent, unpublished, channelOff].includes(c.idempotencyKey as string),
      ),
    ).toBeUndefined();
    await admin.from("results").update({ is_published: true }).eq("id", resultId);
    await admin.from("notification_settings").update({ email_enabled: true }).eq("id", true);
  }, 90_000);

  it("defers during quiet hours and when the channel rate limit is reached, without using an attempt", async () => {
    const quiet = await job("quiet");
    // a window around "now" in Sri Lanka time
    const colombo = new Date(Date.now() + 330 * 60_000);
    const hh = (d: Date) =>
      `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}:00`;
    await admin
      .from("notification_settings")
      .update({
        quiet_hours_enabled: true,
        quiet_start: hh(new Date(colombo.getTime() - 3_600_000)),
        quiet_end: hh(new Date(colombo.getTime() + 3_600_000)),
      })
      .eq("id", true);
    const spy = sequence([SENT]);
    await runWith(spy.adapter);
    const q = await row(quiet);
    expect(q.status).toBe("queued");
    expect(q.attempts).toBe(0);
    expect(new Date(q.next_attempt_at as string).getTime()).toBeGreaterThan(Date.now());
    expect(spy.calls.find((c) => c.idempotencyKey === quiet)).toBeUndefined();
    await admin.from("notification_settings").update({ quiet_hours_enabled: false }).eq("id", true);

    await makeDue(quiet);
    const limited = sequence([SENT]);
    await runWith(limited.adapter, { ratePerMinute: 0 });
    const l = await row(quiet);
    expect(l.status).toBe("queued");
    expect(l.attempts).toBe(0);
    await makeDue(quiet);
    await runWith(sequence([SENT]).adapter);
    expect((await row(quiet)).status).toBe("sent");
  }, 90_000);

  it("resends a failed job as a new job, once per minute, and never a delivered one", async () => {
    const failed = await job("resend-source");
    await runWith(sequence([PERM]).adapter);
    expect((await row(failed)).status).toBe("failed");
    const a = await worker.resendNotification(failed, authIds[0]!);
    const b = await worker.resendNotification(failed, authIds[0]!);
    expect(a.ok && b.ok && a.id === b.id).toBe(true);
    if (!a.ok) return;
    expect((await row(a.id)).resend_of).toBe(failed);
    const spy = sequence([SENT]);
    await runWith(spy.adapter);
    expect((await row(a.id)).status).toBe("sent");
    expect(await worker.resendNotification(a.id, authIds[0]!)).toEqual({
      ok: false,
      error: "not_resendable",
    });
    expect(
      await worker.resendNotification("00000000-0000-4000-8000-000000000000", authIds[0]!),
    ).toEqual({
      ok: false,
      error: "not_found",
    });
  }, 90_000);
});
