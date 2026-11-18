/**
 * Sign-in error codes shown on /login (`/login?error=<code>`). Pure, so it is
 * unit tested; the messages live in `t.auth.errors` (Sinhala and English).
 */
export const AUTH_ERRORS = ["auth", "cancelled", "expired", "deactivated", "profile"] as const;
export type AuthError = (typeof AUTH_ERRORS)[number];

export function isAuthError(value: unknown): value is AuthError {
  return typeof value === "string" && (AUTH_ERRORS as readonly string[]).includes(value);
}

/** Unknown or tampered `?error=` values fall back to the generic message. */
export function parseAuthError(value: string | string[] | null | undefined): AuthError | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  return isAuthError(raw) ? raw : "auth";
}

/**
 * The OAuth provider (via Supabase) returns to the callback with `error` and
 * `error_description` instead of `code` when sign-in did not complete. The
 * user pressing "Cancel" on Google's consent screen arrives as access_denied.
 */
export function callbackErrorFromParams(params: URLSearchParams): AuthError | null {
  const error = params.get("error");
  if (!error) return params.get("code") ? null : "auth";
  return error === "access_denied" ? "cancelled" : "auth";
}

/**
 * Supabase SSR stores the session in cookies named `sb-<ref>-auth-token`
 * (split into `.0`, `.1`, … when large). If one is present but no verified user
 * comes back, the session existed and has expired or been revoked.
 */
export function hasSupabaseAuthCookie(names: Iterable<string>): boolean {
  for (const name of names) {
    if (/^sb-[a-z0-9]+-auth-token(\.\d+)?$/i.test(name)) return true;
  }
  return false;
}

/** Login URL for a guard redirect, keeping a same-site `next` path. */
export function loginPath(next: string | null, error?: AuthError): string {
  const params = new URLSearchParams();
  if (next) params.set("next", next);
  if (error) params.set("error", error);
  const query = params.toString();
  return query ? `/login?${query}` : "/login";
}
