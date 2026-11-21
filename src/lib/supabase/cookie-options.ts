/**
 * Cookie attributes for the Supabase session, shared by the server, proxy and
 * browser clients so they cannot drift apart.
 *
 * `@supabase/ssr` defaults to `path=/; SameSite=Lax; HttpOnly=false` with no
 * `Secure` flag. In production the site is HTTPS only, so mark the cookie
 * `Secure` (it is then never sent over plain HTTP). `HttpOnly` has to stay off:
 * the browser client writes the PKCE code verifier cookie itself before the
 * Google redirect, and it must read it back. `SameSite=Lax` is what lets the
 * cookie ride along on the top-level return from Google while blocking
 * cross-site POSTs; keep it.
 *
 * Browsers accept `Secure` cookies on http://localhost, so local development
 * and `next start` still work.
 */
export function sessionCookieOptions(nodeEnv: string | undefined = process.env.NODE_ENV) {
  return {
    path: "/",
    sameSite: "lax" as const,
    secure: nodeEnv === "production",
  };
}
