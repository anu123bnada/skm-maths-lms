import "server-only";

import { queueMessage } from "@/lib/notify/outbox";
import { siteUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  generateOtp,
  generateToken,
  hashOtp,
  hashToken,
  looksLikeToken,
  maskPhone,
  OTP_COOLDOWN_SECONDS,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MINUTES,
  passwordProblem,
  sameDigest,
  TOKEN_TTL_DAYS,
} from "./tokens";

/**
 * Account claiming for a student a staff member created without a login.
 *
 * Security properties (each is covered by a test or by scripts/verify-staging-identity.mjs):
 *  - the invitation link alone proves nothing: the guardian must also enter a one-time code sent
 *    to the phone number staff registered for that guardian;
 *  - tokens and codes are stored only as hashes; codes expire, are single-use per request, are
 *    rate limited (cool-down) and locked after OTP_MAX_ATTEMPTS wrong tries (the invitation is revoked);
 *  - the login is created WITH THE STUDENT'S EXISTING ID, so no second student record can exist;
 *  - claim state changes only through the SECURITY DEFINER database functions, which lock the row,
 *    so concurrent claims cannot both succeed.
 * The service-role client is used only here and in the outbox, only after the checks above.
 */
type Claim = {
  id: string;
  student_id: string;
  guardian_id: string | null;
  otp_hash: string | null;
  otp_requested_at: string | null;
  otp_expires_at: string | null;
  otp_attempts: number;
  verified_at: string | null;
  consumed_at: string | null;
  revoked_at: string | null;
  expires_at: string;
};

export type ClaimError =
  | "invalid_link"
  | "expired"
  | "revoked"
  | "already_used"
  | "too_soon"
  | "no_code"
  | "wrong_code"
  | "locked"
  | "not_verified"
  | "weak_password"
  | "bad_email"
  | "email_unavailable"
  | "not_available"
  | "failed";

const CLAIM_COLUMNS =
  "id, student_id, guardian_id, otp_hash, otp_requested_at, otp_expires_at, otp_attempts, verified_at, consumed_at, revoked_at, expires_at";

async function findClaim(token: string): Promise<{ claim: Claim } | { error: ClaimError }> {
  if (!looksLikeToken(token)) return { error: "invalid_link" };
  const db = createAdminClient();
  const { data } = await db
    .from("student_claims")
    .select(CLAIM_COLUMNS)
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  const claim = data as Claim | null;
  if (!claim) return { error: "invalid_link" };
  if (claim.consumed_at) return { error: "already_used" };
  if (claim.revoked_at) return { error: "revoked" };
  if (new Date(claim.expires_at).getTime() <= Date.now()) return { error: "expired" };
  return { claim };
}

type Db = ReturnType<typeof createAdminClient>;

/** True when the student's login has an email + password identity (so a password can be reset). */
async function hasPasswordLogin(db: Db, studentId: string): Promise<boolean> {
  const user = await db.auth.admin.getUserById(studentId);
  const identities = user.data?.user?.identities ?? [];
  return identities.some((i) => i.provider === "email");
}

/** Staff: create an invitation for an UNCLAIMED student, or a password reset for a claimed one with an email login. The plain link is returned once. */
/** Staff screens: does this claimed student have an email + password login that can be reset? */
export async function studentHasPasswordLogin(studentId: string): Promise<boolean> {
  return hasPasswordLogin(createAdminClient(), studentId);
}

export async function createInvitation(input: { studentId: string; createdBy: string }): Promise<
  | {
      ok: true;
      link: string;
      expiresAt: string;
      guardianPhone: string;
      delivery: { channel: string; status: string }[];
    }
  | { ok: false; error: "not_available" | "no_guardian" }
> {
  const db = createAdminClient();
  const student = await db
    .from("students")
    .select("id, claim_status")
    .eq("id", input.studentId)
    .maybeSingle();
  if (!student.data) return { ok: false, error: "not_available" };
  if (student.data.claim_status === "claimed") {
    // A login re-issue (forgotten password). Only for a student who signs in with email and
    // password: a Google-only account has no password to reset and must keep using Google.
    if (!(await hasPasswordLogin(db, input.studentId)))
      return { ok: false, error: "not_available" };
  } else if (student.data.claim_status !== "unclaimed") {
    return { ok: false, error: "not_available" };
  }
  const guardian = await db
    .from("guardians")
    .select("id, phone, whatsapp_phone")
    .eq("student_id", input.studentId)
    .order("is_primary", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!guardian.data?.phone) return { ok: false, error: "no_guardian" };

  // Only one live invitation per student: older ones stop working.
  await db
    .from("student_claims")
    .update({ revoked_at: new Date().toISOString() })
    .eq("student_id", input.studentId)
    .is("consumed_at", null)
    .is("revoked_at", null);

  const token = generateToken();
  const expiresAt = new Date(Date.now() + TOKEN_TTL_DAYS * 86_400_000).toISOString();
  const created = await db
    .from("student_claims")
    .insert({
      student_id: input.studentId,
      guardian_id: guardian.data.id,
      token_hash: hashToken(token),
      expires_at: expiresAt,
      created_by: input.createdBy,
    })
    .select("id")
    .single();
  if (created.error) return { ok: false, error: "not_available" };

  const link = `${siteUrl.replace(/\/$/, "")}/claim/${token}`;
  const isReset = student.data.claim_status === "claimed";
  if (isReset) {
    await db.from("security_events").insert({
      user_id: input.studentId,
      kind: "reset_link_created",
      detail: {},
      created_by: input.createdBy,
    });
  }
  const body = isReset
    ? `ඔබේ දරුවාගේ ගිණුමේ මුරපදය වෙනස් කරන්න: ${link}\n` +
      `Reset your child's account password: ${link}\n` +
      `(valid ${TOKEN_TTL_DAYS} days)`
    : `ඔබේ දරුවාගේ ඉගෙනුම් ගිණුම සක්‍රීය කරන්න: ${link}\n` +
      `Activate your child's learning account: ${link}\n` +
      `(valid ${TOKEN_TTL_DAYS} days)`;

  const delivery: { channel: string; status: string }[] = [];
  const targets: { channel: "sms" | "whatsapp"; to: string }[] = [
    { channel: "sms", to: guardian.data.phone as string },
  ];
  if (guardian.data.whatsapp_phone)
    targets.push({ channel: "whatsapp", to: guardian.data.whatsapp_phone as string });
  for (const t of targets) {
    const result = await queueMessage({
      kind: "claim_invitation",
      studentId: input.studentId,
      guardianId: guardian.data.id as string,
      channel: t.channel,
      to: t.to,
      template: "claim_invitation",
      body,
      idempotencyKey: `claim_invitation:${created.data.id}:${t.channel}`,
      createdBy: input.createdBy,
    });
    delivery.push({
      channel: t.channel,
      status: result.reason ? `${result.status}: ${result.reason}` : result.status,
    });
  }
  return {
    ok: true,
    link,
    expiresAt,
    guardianPhone: maskPhone(guardian.data.phone as string),
    delivery,
  };
}

export async function invitationStatus(
  token: string,
): Promise<{ ok: true; verified: boolean; reset: boolean } | { ok: false; error: ClaimError }> {
  const found = await findClaim(token);
  if ("error" in found) return { ok: false, error: found.error };
  const student = await createAdminClient()
    .from("students")
    .select("claim_status")
    .eq("id", found.claim.student_id)
    .maybeSingle();
  return {
    ok: true,
    verified: Boolean(found.claim.verified_at),
    reset: student.data?.claim_status === "claimed",
  };
}

/** Guardian: send a one-time code to the registered phone. */
export async function requestCode(
  token: string,
): Promise<{ ok: true; maskedPhone: string } | { ok: false; error: ClaimError }> {
  const found = await findClaim(token);
  if ("error" in found) return { ok: false, error: found.error };
  const { claim } = found;
  if (
    claim.otp_requested_at &&
    Date.now() - new Date(claim.otp_requested_at).getTime() < OTP_COOLDOWN_SECONDS * 1000
  ) {
    return { ok: false, error: "too_soon" };
  }
  const db = createAdminClient();
  const guardian = claim.guardian_id
    ? await db.from("guardians").select("phone").eq("id", claim.guardian_id).maybeSingle()
    : null;
  const phone = guardian?.data?.phone as string | undefined;
  if (!phone) return { ok: false, error: "failed" };

  const code = generateOtp();
  const now = new Date();
  const updated = await db
    .from("student_claims")
    .update({
      otp_hash: hashOtp(claim.id, code),
      otp_requested_at: now.toISOString(),
      otp_expires_at: new Date(now.getTime() + OTP_TTL_MINUTES * 60_000).toISOString(),
      otp_attempts: 0,
    })
    .eq("id", claim.id)
    .is("consumed_at", null)
    .is("revoked_at", null)
    .select("id");
  if (updated.error || !updated.data?.length) return { ok: false, error: "failed" };

  await queueMessage({
    kind: "claim_code",
    studentId: claim.student_id,
    guardianId: claim.guardian_id,
    channel: "sms",
    to: phone,
    template: "claim_code",
    body: `Your verification code is ${code}. It expires in ${OTP_TTL_MINUTES} minutes. / ඔබේ සත්‍යාපන කේතය ${code}. මිනිත්තු ${OTP_TTL_MINUTES} කින් කල් ඉකුත් වේ.`,
    idempotencyKey: `claim_code:${claim.id}:${now.getTime()}`,
    createdBy: null,
  });
  return { ok: true, maskedPhone: maskPhone(phone) };
}

export async function verifyCode(
  token: string,
  code: string,
): Promise<{ ok: true } | { ok: false; error: ClaimError }> {
  const found = await findClaim(token);
  if ("error" in found) return { ok: false, error: found.error };
  const { claim } = found;
  if (!claim.otp_hash || !claim.otp_expires_at) return { ok: false, error: "no_code" };
  if (new Date(claim.otp_expires_at).getTime() <= Date.now())
    return { ok: false, error: "no_code" };
  if (!/^\d{6}$/.test(code)) return { ok: false, error: "wrong_code" };

  const db = createAdminClient();
  // Count the attempt first (atomically, and only while attempts remain), then compare.
  const counted = await db
    .from("student_claims")
    .update({ otp_attempts: claim.otp_attempts + 1 })
    .eq("id", claim.id)
    .eq("otp_attempts", claim.otp_attempts)
    .lt("otp_attempts", OTP_MAX_ATTEMPTS)
    .select("id");
  if (!counted.data?.length) return { ok: false, error: "locked" };

  if (!sameDigest(claim.otp_hash, hashOtp(claim.id, code))) {
    if (claim.otp_attempts + 1 >= OTP_MAX_ATTEMPTS) {
      await db
        .from("student_claims")
        .update({ revoked_at: new Date().toISOString(), otp_hash: null })
        .eq("id", claim.id);
      return { ok: false, error: "locked" };
    }
    return { ok: false, error: "wrong_code" };
  }
  await db
    .from("student_claims")
    .update({ verified_at: new Date().toISOString(), otp_hash: null, otp_expires_at: null })
    .eq("id", claim.id);
  return { ok: true };
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** After verification: create the login with the student's EXISTING id and mark the claim done. */
export async function completeClaim(
  token: string,
  input: { email: string; password: string; fullName: string },
): Promise<{ ok: true } | { ok: false; error: ClaimError }> {
  const found = await findClaim(token);
  if ("error" in found) return { ok: false, error: found.error };
  const { claim } = found;
  if (!claim.verified_at) return { ok: false, error: "not_verified" };

  const db = createAdminClient();

  // Password reset for a student who already has a login: same secret link and verified code, but
  // only the password changes. The email is never taken from the form, so the link cannot be used
  // to point the account at a different address.
  const state = await db
    .from("students")
    .select("claim_status")
    .eq("id", claim.student_id)
    .maybeSingle();
  if (state.data?.claim_status === "claimed") {
    const user = await db.auth.admin.getUserById(claim.student_id);
    const loginEmail = user.data?.user?.email?.toLowerCase() ?? "";
    if (!loginEmail || !(await hasPasswordLogin(db, claim.student_id))) {
      return { ok: false, error: "not_available" };
    }
    if (passwordProblem(input.password, loginEmail)) return { ok: false, error: "weak_password" };
    const updated = await db.auth.admin.updateUserById(claim.student_id, {
      password: input.password,
    });
    if (updated.error) return { ok: false, error: "failed" };
    // End every existing session: refresh tokens stop working and the Auth server rejects the old
    // access tokens at once (this app validates them with the Auth server on every request).
    // The new password is already saved, so a failure here is logged for staff, not hidden.
    const revoked = await db.rpc("revoke_user_sessions", { p_user_id: claim.student_id });
    await db.from("security_events").insert({
      user_id: claim.student_id,
      kind: "password_reset",
      detail: { sessions_revoked: revoked.error ? "failed" : (revoked.data ?? 0) },
    });
    if (revoked.error) console.error("[claims] session revocation failed", revoked.error.code);
    await db
      .from("student_claims")
      .update({ consumed_at: new Date().toISOString() })
      .eq("student_id", claim.student_id)
      .is("consumed_at", null);
    return { ok: true };
  }

  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) return { ok: false, error: "bad_email" };
  if (passwordProblem(input.password, email)) return { ok: false, error: "weak_password" };

  // A previous attempt may have created the login but failed to finish: finish it, nothing else.
  const current = await db
    .from("students")
    .select("claim_status")
    .eq("id", claim.student_id)
    .maybeSingle();
  if (current.data?.claim_status === "claim_pending") {
    const existing = await db.auth.admin.getUserById(claim.student_id);
    if (existing.data?.user) {
      const finished = await db.rpc("complete_student_claim", { p_student_id: claim.student_id });
      if (finished.error) return { ok: false, error: "failed" };
      await db
        .from("student_claims")
        .update({ consumed_at: new Date().toISOString() })
        .eq("student_id", claim.student_id)
        .is("consumed_at", null);
      return { ok: true };
    }
  }

  const begun = await db.rpc("begin_student_claim", { p_student_id: claim.student_id });
  if (begun.error) return { ok: false, error: "not_available" };

  const login = await db.auth.admin.createUser({
    id: claim.student_id,
    email,
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.fullName.trim().slice(0, 120) },
  });
  if (login.error || login.data.user?.id !== claim.student_id) {
    await db.rpc("cancel_student_claim", { p_student_id: claim.student_id });
    const taken = /already|registered|exists/i.test(login.error?.message ?? "");
    return { ok: false, error: taken ? "email_unavailable" : "failed" };
  }

  let done = await db.rpc("complete_student_claim", { p_student_id: claim.student_id });
  if (done.error) done = await db.rpc("complete_student_claim", { p_student_id: claim.student_id });
  if (done.error) {
    // NEVER delete the login here: deleting it would delete the student's profile and history
    // (the profile follows its login). The student stays 'claim_pending' with a login, the
    // invitation is not consumed, and the same link can finish the job.
    return { ok: false, error: "failed" };
  }
  await db
    .from("student_claims")
    .update({ consumed_at: new Date().toISOString() })
    .eq("student_id", claim.student_id)
    .is("consumed_at", null);
  return { ok: true };
}
