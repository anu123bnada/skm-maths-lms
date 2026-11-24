import "server-only";

import {
  generateOtp,
  generateToken,
  hashOtp,
  hashReportLink,
  hashReportSession,
  looksLikeToken,
  maskPhone,
  OTP_COOLDOWN_SECONDS,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MINUTES,
  sameDigest,
} from "@/lib/claims/tokens";
import { siteUrl } from "@/lib/env";
import { queueIntent, queueMessage } from "@/lib/notify/outbox";
import { processDueNotifications } from "@/lib/notify/worker";
import { analyseResults, type ResultAnalytics } from "@/lib/student/result-analytics";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Guardian access to ONE student's published report, without any student account.
 *
 *  1. Staff (or the publish step) create a link: a 256-bit token, stored only as a hash, valid 14 days.
 *  2. Opening the link shows nothing private. The guardian asks for a one-time code, sent by SMS to
 *     the phone number registered for THAT guardian, enters it (5 tries, then the link is revoked).
 *  3. A correct code starts a server-side session (random token in an HttpOnly cookie, stored hashed,
 *     2 hours) bound to this link, this guardian and this student. The report is read with the student
 *     id taken from that session, never from the URL or the request, so another student's data
 *     cannot be asked for.
 * The service-role client is used only here and after those checks. Nothing in this file puts a
 * mark in a URL, a log line or a message body.
 */
export const LINK_TTL_DAYS = 14;
export const SESSION_TTL_HOURS = 2;
const MAX_LIVE_LINKS_PER_GUARDIAN = 5;

export type ReportError =
  | "invalid_link"
  | "expired"
  | "revoked"
  | "too_soon"
  | "no_code"
  | "wrong_code"
  | "locked"
  | "failed";

type Link = {
  id: string;
  student_id: string;
  guardian_id: string;
  otp_hash: string | null;
  otp_requested_at: string | null;
  otp_expires_at: string | null;
  otp_attempts: number;
  expires_at: string;
  revoked_at: string | null;
};
const LINK_COLUMNS =
  "id, student_id, guardian_id, otp_hash, otp_requested_at, otp_expires_at, otp_attempts, expires_at, revoked_at";

async function findLink(token: string): Promise<{ link: Link } | { error: ReportError }> {
  if (!looksLikeToken(token)) return { error: "invalid_link" };
  const db = createAdminClient();
  const { data } = await db
    .from("guardian_report_links")
    .select(LINK_COLUMNS)
    .eq("token_hash", hashReportLink(token))
    .maybeSingle();
  const link = data as Link | null;
  if (!link) return { error: "invalid_link" };
  if (link.revoked_at) return { error: "revoked" };
  if (new Date(link.expires_at).getTime() <= Date.now()) return { error: "expired" };
  return { link };
}

/** Creates a link for one guardian of one student. The plain token is returned once. */
export async function createReportLink(input: {
  studentId: string;
  guardianId: string;
  createdBy: string | null;
}): Promise<{ ok: true; url: string; id: string } | { ok: false }> {
  const db = createAdminClient();
  const guardian = await db
    .from("guardians")
    .select("id")
    .eq("id", input.guardianId)
    .eq("student_id", input.studentId)
    .maybeSingle();
  if (!guardian.data) return { ok: false };

  // Keep only the newest few live links per guardian and student; older ones stop working.
  const live = await db
    .from("guardian_report_links")
    .select("id")
    .eq("student_id", input.studentId)
    .eq("guardian_id", input.guardianId)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  const surplus = (live.data ?? [])
    .slice(MAX_LIVE_LINKS_PER_GUARDIAN - 1)
    .map((r) => r.id as string);
  if (surplus.length) {
    await db
      .from("guardian_report_links")
      .update({ revoked_at: new Date().toISOString() })
      .in("id", surplus);
  }

  const token = generateToken();
  const created = await db
    .from("guardian_report_links")
    .insert({
      student_id: input.studentId,
      guardian_id: input.guardianId,
      token_hash: hashReportLink(token),
      expires_at: new Date(Date.now() + LINK_TTL_DAYS * 86_400_000).toISOString(),
      created_by: input.createdBy,
    })
    .select("id")
    .single();
  if (created.error) return { ok: false };
  return {
    ok: true,
    url: `${siteUrl.replace(/\/$/, "")}/report/${token}`,
    id: created.data.id as string,
  };
}

export async function linkState(
  token: string,
): Promise<{ ok: true } | { ok: false; error: ReportError }> {
  const found = await findLink(token);
  return "error" in found ? { ok: false, error: found.error } : { ok: true };
}

export async function requestReportCode(
  token: string,
): Promise<{ ok: true; maskedPhone: string } | { ok: false; error: ReportError }> {
  const found = await findLink(token);
  if ("error" in found) return { ok: false, error: found.error };
  const { link } = found;
  if (
    link.otp_requested_at &&
    Date.now() - new Date(link.otp_requested_at).getTime() < OTP_COOLDOWN_SECONDS * 1000
  ) {
    return { ok: false, error: "too_soon" };
  }
  const db = createAdminClient();
  const guardian = await db
    .from("guardians")
    .select("phone")
    .eq("id", link.guardian_id)
    .maybeSingle();
  const phone = guardian.data?.phone as string | undefined;
  if (!phone) return { ok: false, error: "failed" };

  const code = generateOtp();
  const now = new Date();
  const updated = await db
    .from("guardian_report_links")
    .update({
      otp_hash: hashOtp(link.id, code),
      otp_requested_at: now.toISOString(),
      otp_expires_at: new Date(now.getTime() + OTP_TTL_MINUTES * 60_000).toISOString(),
      otp_attempts: 0,
    })
    .eq("id", link.id)
    .is("revoked_at", null)
    .select("id");
  if (updated.error || !updated.data?.length) return { ok: false, error: "failed" };

  await queueMessage({
    kind: "report_code",
    studentId: link.student_id,
    guardianId: link.guardian_id,
    channel: "sms",
    to: phone,
    template: "report_code",
    body: `Your code to view your child's report is ${code}. It expires in ${OTP_TTL_MINUTES} minutes. / ඔබේ දරුවාගේ වාර්තාව බැලීමේ කේතය ${code}. මිනිත්තු ${OTP_TTL_MINUTES} කින් කල් ඉකුත් වේ.`,
    idempotencyKey: `report_code:${link.id}:${now.getTime()}`,
    createdBy: null,
  });
  return { ok: true, maskedPhone: maskPhone(phone) };
}

/** Verifies the code; on success returns the plain session token for the cookie. */
export async function verifyReportCode(
  token: string,
  code: string,
): Promise<
  { ok: true; sessionToken: string; expiresAt: Date } | { ok: false; error: ReportError }
> {
  const found = await findLink(token);
  if ("error" in found) return { ok: false, error: found.error };
  const { link } = found;
  if (!link.otp_hash || !link.otp_expires_at) return { ok: false, error: "no_code" };
  if (new Date(link.otp_expires_at).getTime() <= Date.now()) return { ok: false, error: "no_code" };
  if (!/^\d{6}$/.test(code)) return { ok: false, error: "wrong_code" };

  const db = createAdminClient();
  const counted = await db
    .from("guardian_report_links")
    .update({ otp_attempts: link.otp_attempts + 1 })
    .eq("id", link.id)
    .eq("otp_attempts", link.otp_attempts)
    .lt("otp_attempts", OTP_MAX_ATTEMPTS)
    .select("id");
  if (!counted.data?.length) return { ok: false, error: "locked" };

  if (!sameDigest(link.otp_hash, hashOtp(link.id, code))) {
    if (link.otp_attempts + 1 >= OTP_MAX_ATTEMPTS) {
      await db
        .from("guardian_report_links")
        .update({ revoked_at: new Date().toISOString(), otp_hash: null })
        .eq("id", link.id);
      return { ok: false, error: "locked" };
    }
    return { ok: false, error: "wrong_code" };
  }

  const sessionToken = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3_600_000);
  const session = await db.from("guardian_sessions").insert({
    link_id: link.id,
    student_id: link.student_id,
    guardian_id: link.guardian_id,
    token_hash: hashReportSession(sessionToken),
    expires_at: expiresAt.toISOString(),
  });
  if (session.error) return { ok: false, error: "failed" };
  await db
    .from("guardian_report_links")
    .update({ otp_hash: null, otp_expires_at: null, last_used_at: new Date().toISOString() })
    .eq("id", link.id);
  return { ok: true, sessionToken, expiresAt };
}

export type GuardianReport = {
  studentName: string;
  gradeLevel: number | null;
  results: {
    id: string;
    title: string;
    className: string;
    examDate: string;
    status: "graded" | "absent" | "not_submitted";
    marks: number | null;
    maxMarks: number;
    passMarks: number | null;
    feedback: string | null;
    rank: number | null;
  }[];
  analytics: ResultAnalytics | null;
};

/**
 * The report for the student bound to this session, only while the session AND its link are valid.
 * `linkToken` must be the link the session was created for, so a session cannot open another link.
 */
export async function getGuardianReport(
  sessionToken: string | undefined,
  linkToken: string,
): Promise<GuardianReport | null> {
  if (!sessionToken || !looksLikeToken(sessionToken) || !looksLikeToken(linkToken)) return null;
  const db = createAdminClient();
  const session = await db
    .from("guardian_sessions")
    .select("id, link_id, student_id, expires_at")
    .eq("token_hash", hashReportSession(sessionToken))
    .maybeSingle();
  const s = session.data as { link_id: string; student_id: string; expires_at: string } | null;
  if (!s || new Date(s.expires_at).getTime() <= Date.now()) return null;

  const link = await db
    .from("guardian_report_links")
    .select("id, revoked_at, expires_at, token_hash")
    .eq("id", s.link_id)
    .maybeSingle();
  const l = link.data as {
    revoked_at: string | null;
    expires_at: string;
    token_hash: string;
  } | null;
  if (!l || l.revoked_at || new Date(l.expires_at).getTime() <= Date.now()) return null;
  if (!sameDigest(l.token_hash, hashReportLink(linkToken))) return null;

  const student = await db
    .from("students")
    .select("id, grades(level), profiles(full_name)")
    .eq("id", s.student_id)
    .maybeSingle();
  if (!student.data) return null;
  const row = student.data as unknown as {
    grades: { level: number } | { level: number }[] | null;
    profiles: { full_name: string } | { full_name: string }[] | null;
  };
  const grade = Array.isArray(row.grades) ? row.grades[0] : row.grades;
  const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;

  // Only published results of THIS student (the id comes from the session, not the request).
  const results = await db
    .from("results")
    .select(
      "id, title, exam_date, marks, max_marks, pass_marks, mark_status, teacher_feedback, class_rank, classes(title_en)",
    )
    .eq("student_id", s.student_id)
    .eq("is_published", true)
    .order("exam_date", { ascending: false })
    .limit(300);
  const list = (
    (results.data ?? []) as unknown as {
      id: string;
      title: string;
      exam_date: string;
      marks: number | string | null;
      max_marks: number | string;
      pass_marks: number | string | null;
      mark_status: "graded" | "absent" | "not_submitted";
      teacher_feedback: string | null;
      class_rank: number | null;
      classes: { title_en: string } | { title_en: string }[] | null;
    }[]
  ).map((r) => {
    const cls = Array.isArray(r.classes) ? r.classes[0] : r.classes;
    return {
      id: r.id,
      title: r.title,
      className: cls?.title_en ?? "",
      examDate: r.exam_date,
      status: r.mark_status,
      marks: r.marks === null ? null : Number(r.marks),
      maxMarks: Number(r.max_marks),
      passMarks: r.pass_marks === null ? null : Number(r.pass_marks),
      feedback: r.teacher_feedback,
      rank: r.class_rank,
    };
  });

  return {
    studentName: profile?.full_name ?? "",
    gradeLevel: grade?.level ?? null,
    results: list,
    analytics: analyseResults(
      list
        .filter((r) => r.status === "graded" && r.marks !== null)
        .map((r) => ({
          id: r.id,
          title: r.title,
          examDate: r.examDate,
          marks: r.marks as number,
          maxMarks: r.maxMarks,
        })),
    ),
  };
}

/** Staff: create a link for the student's primary guardian and send it through the outbox. */
export async function sendReportLink(input: { studentId: string; createdBy: string }): Promise<
  | {
      ok: true;
      url: string;
      guardianPhone: string;
      delivery: { channel: string; status: string }[];
    }
  | { ok: false; error: "no_guardian" | "failed" }
> {
  const db = createAdminClient();
  const guardian = await db
    .from("guardians")
    .select("id, phone, whatsapp_phone")
    .eq("student_id", input.studentId)
    .order("is_primary", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!guardian.data?.phone) return { ok: false, error: "no_guardian" };
  const link = await createReportLink({
    studentId: input.studentId,
    guardianId: guardian.data.id as string,
    createdBy: input.createdBy,
  });
  if (!link.ok) return { ok: false, error: "failed" };

  // The link above is for staff to hand over by hand. The messages are durable jobs: the worker
  // creates its own fresh link when it sends, so no link is stored with the job.
  const delivery: { channel: string; status: string }[] = [];
  const targets: { channel: "sms" | "whatsapp"; to: string }[] = [
    { channel: "sms", to: guardian.data.phone as string },
  ];
  if (guardian.data.whatsapp_phone)
    targets.push({ channel: "whatsapp", to: guardian.data.whatsapp_phone as string });
  const jobs = [];
  for (const t of targets) {
    jobs.push(
      await queueIntent({
        kind: "report_link",
        studentId: input.studentId,
        guardianId: guardian.data.id as string,
        channel: t.channel,
        to: t.to,
        payload: {},
        idempotencyKey: `report_link:${link.id}:${t.channel}`,
        createdBy: input.createdBy,
      }),
    );
  }
  await processDueNotifications({ limit: 20 }).catch((error: Error) =>
    console.error("[notify] immediate delivery run failed", error.message),
  );
  const states = await createAdminClient()
    .from("notification_outbox")
    .select("id, channel, status, skipped_reason")
    .in(
      "id",
      jobs.map((j) => j.id),
    );
  for (const row of (states.data ?? []) as {
    channel: string;
    status: string;
    skipped_reason: string | null;
  }[]) {
    delivery.push({
      channel: row.channel,
      status: row.skipped_reason ? `${row.status}: ${row.skipped_reason}` : row.status,
    });
  }
  return {
    ok: true,
    url: link.url,
    guardianPhone: maskPhone(guardian.data.phone as string),
    delivery,
  };
}
