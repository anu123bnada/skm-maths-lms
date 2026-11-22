import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/**
 * Pure helpers for account-claim invitations. Nothing here touches the database.
 * Tokens and one-time codes are only ever stored as SHA-256 hashes.
 */

export const TOKEN_TTL_DAYS = 7;
export const OTP_TTL_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_COOLDOWN_SECONDS = 60;
export const PASSWORD_MIN_LENGTH = 10;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** 256 bits of randomness, URL-safe. The plain value exists only in the invitation link. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return sha256(`claim-token:${token}`);
}

/** Six digits, uniformly random. */
export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Bound to the claim id so a code from one invitation can never verify another. */
export function hashOtp(claimId: string, code: string): string {
  return sha256(`claim-otp:${claimId}:${code}`);
}

/** Constant-time comparison of two hex digests. */
export function sameDigest(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

export function looksLikeToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}

export type PasswordProblem = "too_short" | "too_common" | "same_as_email";

const COMMON = new Set(["password123", "1234567890", "qwertyuiop", "0123456789", "password12"]);

/** Server-side password policy (Supabase enforces its own minimum as well). */
export function passwordProblem(password: string, email: string): PasswordProblem | null {
  if (password.length < PASSWORD_MIN_LENGTH) return "too_short";
  if (COMMON.has(password.toLowerCase())) return "too_common";
  if (email && password.toLowerCase() === email.toLowerCase()) return "same_as_email";
  return null;
}

/** "077 *** 1234": enough for a guardian to recognise, not enough to leak the number. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return "***";
  return `${digits.slice(0, 3)} *** ${digits.slice(-4)}`;
}

/** Guardian report links and sessions use their own hash domains, so a value from one purpose can never match another. */
export function hashReportLink(token: string): string {
  return sha256(`report-link:${token}`);
}

export function hashReportSession(token: string): string {
  return sha256(`report-session:${token}`);
}
