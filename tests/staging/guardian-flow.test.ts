/**
 * STAGING-ONLY end-to-end test of the guardian report services against the real Supabase project.
 * Skipped unless STAGING_E2E=1 and the Supabase URL is the staging project. Run with:
 *
 *   STAGING_E2E=1 NOTIFY_MODE=mock node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/staging
 *
 * Synthetic data only (names start with TEST), removed at the end. Nothing is sent anywhere: the
 * mock adapter records messages in memory.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const enabled =
  process.env.STAGING_E2E === "1" &&
  (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").includes("guppmkgohsmzgcyefzti");

const stamp = Date.now();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const pw = (n: number) => `Tst-${Math.random().toString(36).slice(2, 12)}!${n}`;

describe.skipIf(!enabled)("guardian report on staging (real database)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Db = SupabaseClient<any, "public", any>;
  let admin: Db;
  let staff: Db;
  let svc: typeof import("@/lib/guardian/service");
  let notify: typeof import("@/lib/guardian/notify");
  let mock: typeof import("@/lib/notify/providers");
  const authIds: string[] = [];
  const studentIds: string[] = [];
  let classId = "";
  let staffId = "";
  const title = `TEST Report ${stamp}`;
  const examDate = "2026-11-21";

  const create = async (name: string, adm: string, phone: string) => {
    const grade = (
      (await admin.from("grades").select("id").eq("level", 10).single()).data as { id: string }
    ).id;
    const year = (
      (await admin.from("academic_years").select("id").limit(1).single()).data as { id: string }
    ).id;
    const { data, error } = await staff.rpc("admin_create_student", {
      p_full_name: name,
      p_admission_no: adm,
      p_grade_id: grade,
      p_academic_year_id: year,
      p_school: null,
      p_student_phone: null,
      p_guardian_name: "TEST Guardian",
      p_guardian_relationship: "mother",
      p_guardian_phone: phone,
      p_guardian_whatsapp: null,
      p_guardian_email: null,
      p_confirm_possible_duplicate: true,
    });
    expect(error).toBeNull();
    studentIds.push(data as string);
    await admin
      .from("enrollments")
      .insert({ student_id: data, class_id: classId, status: "active" });
    return data as string;
  };
  const guardianOf = async (sid: string) =>
    (
      (await admin.from("guardians").select("id").eq("student_id", sid).single()).data as {
        id: string;
      }
    ).id;
  const tokenOf = (url: string) => url.split("/report/")[1]!;
  const lastCode = () =>
    /(\d{6})/.exec(mock.mockOutbox.filter((m) => m.template === "report_code").at(-1)!.body)![1]!;

  beforeAll(async () => {
    process.env.NOTIFY_MODE = "mock";
    svc = await import("@/lib/guardian/service");
    notify = await import("@/lib/guardian/notify");
    mock = await import("@/lib/notify/providers");
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin;
    admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, opts);
    const email = `test-staff-g-${stamp}@example.test`;
    const password = pw(1);
    const user = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: "TEST Staff G" },
    });
    staffId = user.data.user!.id;
    authIds.push(staffId);
    await admin.from("profiles").update({ role: "staff" }).eq("id", staffId);
    staff = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);
    await staff.auth.signInWithPassword({ email, password });
    const grade = (
      (await admin.from("grades").select("id").eq("level", 10).single()).data as { id: string }
    ).id;
    const year = (
      (await admin.from("academic_years").select("id").limit(1).single()).data as { id: string }
    ).id;
    classId = (
      (
        await admin
          .from("classes")
          .insert({
            academic_year_id: year,
            grade_id: grade,
            slug: `test-g-${stamp}`,
            title_en: `TEST G Class ${stamp}`,
            title_si: `TEST G Class ${stamp}`,
            mode: "online",
            status: "draft",
          })
          .select("id")
          .single()
      ).data as { id: string }
    ).id;
  }, 60_000);

  afterAll(async () => {
    await admin.from("results").delete().eq("class_id", classId);
    await admin.from("enrollments").delete().eq("class_id", classId);
    await admin.from("classes").delete().eq("id", classId);
    for (const id of studentIds) {
      await admin.from("notification_outbox").delete().eq("student_id", id);
      await admin.from("profiles").delete().eq("id", id);
    }
    for (const id of authIds) await admin.auth.admin.deleteUser(id);
    const left = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .ilike("full_name", `TEST G %${stamp}`);
    expect(left.count ?? 0).toBe(0);
  }, 60_000);

  it("publishing announces to consenting guardians only, once, with no marks in the message", async () => {
    const a = await create(
      `TEST G Child A ${stamp}`,
      `TG-A-${stamp}`,
      `07711${String(stamp).slice(-5)}`,
    );
    const b = await create(
      `TEST G Child B ${stamp}`,
      `TG-B-${stamp}`,
      `07722${String(stamp).slice(-5)}`,
    );
    for (const [sid, marks] of [
      [a, 17],
      [b, 9],
    ] as const) {
      await admin.from("results").insert({
        student_id: sid,
        class_id: classId,
        exam_kind: "monthly_paper",
        title,
        exam_date: examDate,
        marks,
        max_marks: 20,
        is_published: false,
      });
    }
    // Draft: nothing happens even if called.
    expect(
      await notify.notifyMarksPublished({ classId, title, examDate, createdBy: staffId }),
    ).toEqual({ guardians: 0, queued: 0, skippedNoConsent: 0 });

    await admin.from("results").update({ is_published: true }).eq("class_id", classId);
    // Only A's guardian consented (SMS).
    await admin.from("guardian_notification_prefs").insert({
      guardian_id: await guardianOf(a),
      channel: "sms",
      consented: true,
      consented_at: new Date().toISOString(),
    });
    const before = mock.mockOutbox.length;
    const first = await notify.notifyMarksPublished({
      classId,
      title,
      examDate,
      createdBy: staffId,
    });
    expect(first).toEqual({ guardians: 2, queued: 1, skippedNoConsent: 1 });
    const sent = mock.mockOutbox.slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).not.toMatch(/\b17\b|\b9\b|marks/i);
    expect(sent[0]!.body).toContain("/report/");

    const rows = await admin
      .from("notification_outbox")
      .select("student_id, status, skipped_reason, payload")
      .in("student_id", [a, b]);
    const byStudent = Object.fromEntries((rows.data ?? []).map((r) => [r.student_id as string, r]));
    expect(byStudent[a]!.status).toBe("sent");
    expect(byStudent[b]!.status).toBe("skipped");
    expect(byStudent[b]!.skipped_reason).toBe("no_consent");
    expect(JSON.stringify(rows.data)).not.toContain("/report/");

    // Publishing again does not send again.
    const again = await notify.notifyMarksPublished({
      classId,
      title,
      examDate,
      createdBy: staffId,
    });
    expect(again.queued).toBe(0);
    expect(mock.mockOutbox.slice(before)).toHaveLength(1);
  }, 120_000);

  it("a guardian needs the code; the session shows only their child; another link or session shows nothing", async () => {
    const [a, b] = studentIds.slice(-2) as [string, string];
    const la = await svc.createReportLink({
      studentId: a,
      guardianId: await guardianOf(a),
      createdBy: staffId,
    });
    const lb = await svc.createReportLink({
      studentId: b,
      guardianId: await guardianOf(b),
      createdBy: staffId,
    });
    if (!la.ok || !lb.ok) throw new Error("no link");
    const ta = tokenOf(la.url);
    const tb = tokenOf(lb.url);

    // Without a session the report is not readable, and a made-up session is rejected.
    expect(await svc.getGuardianReport(undefined, ta)).toBeNull();
    expect(await svc.getGuardianReport("x".repeat(43), ta)).toBeNull();
    expect(await svc.verifyReportCode(ta, "123456")).toEqual({ ok: false, error: "no_code" });

    expect((await svc.requestReportCode(ta)).ok).toBe(true);
    expect(await svc.requestReportCode(ta)).toEqual({ ok: false, error: "too_soon" });
    const wrong = lastCode() === "000000" ? "000001" : "000000";
    expect(await svc.verifyReportCode(ta, wrong)).toEqual({ ok: false, error: "wrong_code" });
    const ok = await svc.verifyReportCode(ta, lastCode());
    if (!ok.ok) throw new Error("verify failed");

    const report = await svc.getGuardianReport(ok.sessionToken, ta);
    expect(report?.studentName).toBe(`TEST G Child A ${stamp}`);
    expect(report?.results.map((r) => [r.title, r.marks])).toEqual([[title, 17]]);
    expect(report?.analytics?.latest.percent).toBe(85);

    // A's session cannot open B's link, and B's link has no session at all.
    expect(await svc.getGuardianReport(ok.sessionToken, tb)).toBeNull();
    expect(await svc.getGuardianReport(undefined, tb)).toBeNull();
  }, 120_000);

  it("drafts, hidden results and absent rows are handled; five wrong codes revoke the link", async () => {
    const [a] = studentIds.slice(-2) as [string];
    // Unpublishing hides everything immediately for an already-open session.
    const link = await svc.createReportLink({
      studentId: a,
      guardianId: await guardianOf(a),
      createdBy: staffId,
    });
    if (!link.ok) throw new Error("no link");
    const t = tokenOf(link.url);
    await svc.requestReportCode(t);
    const ok = await svc.verifyReportCode(t, lastCode());
    if (!ok.ok) throw new Error("verify failed");
    await admin.from("results").update({ is_published: false }).eq("student_id", a);
    expect((await svc.getGuardianReport(ok.sessionToken, t))?.results).toEqual([]);
    await admin
      .from("results")
      .update({ is_published: true, mark_status: "absent", marks: null })
      .eq("student_id", a);
    expect((await svc.getGuardianReport(ok.sessionToken, t))?.results[0]?.status).toBe("absent");

    // Lockout
    const l2 = await svc.createReportLink({
      studentId: a,
      guardianId: await guardianOf(a),
      createdBy: staffId,
    });
    if (!l2.ok) throw new Error("no link");
    const t2 = tokenOf(l2.url);
    await svc.requestReportCode(t2);
    const real = lastCode();
    const bad = real === "111111" ? "222222" : "111111";
    const outcomes = [];
    for (let i = 0; i < 5; i++) outcomes.push(await svc.verifyReportCode(t2, bad));
    expect(outcomes.at(-1)).toEqual({ ok: false, error: "locked" });
    expect(await svc.verifyReportCode(t2, real)).toEqual({ ok: false, error: "revoked" });

    // Revoked or expired links stop an already-issued session too.
    await admin
      .from("guardian_report_links")
      .update({ revoked_at: new Date().toISOString() })
      .eq("student_id", a);
    expect(await svc.getGuardianReport(ok.sessionToken, t)).toBeNull();
  }, 120_000);

  it("a correction notifies once per real change, only the changed student, only with consent", async () => {
    const [a, b] = studentIds.slice(-2) as [string, string];
    // Put A back to a published, graded state, then change the mark.
    await admin
      .from("results")
      .update({ is_published: true, mark_status: "graded", marks: 17 })
      .eq("student_id", a);
    await admin.from("results").update({ marks: 18 }).eq("student_id", a);
    const before = mock.mockOutbox.length;
    const first = await notify.notifyMarksCorrected({
      classId,
      title,
      examDate,
      createdBy: staffId,
      studentIds: [a],
    });
    expect(first).toEqual({ guardians: 1, queued: 1, skippedNoConsent: 0 });
    const sent = mock.mockOutbox.slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toMatch(/corrected|නිවැරදි/);
    expect(sent[0]!.body).not.toMatch(/\b18\b|\b17\b/);
    // The same edit announced again sends nothing.
    const again = await notify.notifyMarksCorrected({
      classId,
      title,
      examDate,
      createdBy: staffId,
      studentIds: [a],
    });
    expect(again.queued).toBe(0);
    // A later edit is a new event.
    await admin.from("results").update({ marks: 19 }).eq("student_id", a);
    const second = await notify.notifyMarksCorrected({
      classId,
      title,
      examDate,
      createdBy: staffId,
      studentIds: [a],
    });
    expect(second.queued).toBe(1);
    // B was not in the list: nothing for B. If B is listed it is recorded as skipped (no consent).
    expect(mock.mockOutbox.length - before).toBe(2);
    const listedB = await notify.notifyMarksCorrected({
      classId,
      title,
      examDate,
      createdBy: staffId,
      studentIds: [b],
    });
    expect(listedB).toEqual({ guardians: 1, queued: 0, skippedNoConsent: 1 });
  }, 120_000);
});
