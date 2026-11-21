import { NextResponse, type NextRequest } from "next/server";

import { hasSupabaseAuthCookie } from "@/lib/auth/errors";
import { portalForPath } from "@/lib/auth/roles";
import { refreshSession } from "@/lib/supabase/session";

/**
 * Runs before every matched request (Next.js 16 "proxy", formerly "middleware").
 *   1. Refreshes the Supabase session cookie.
 *   2. Sends signed-out visitors away from /student and /admin. If they had a
 *      session cookie that no longer verifies, the login page says the session
 *      expired.
 * Role and is_active checks are NOT done here: they need a database read and
 * live in the portal layouts (requirePortal) and, authoritatively, in RLS.
 */
export async function proxy(request: NextRequest) {
  const hadSessionCookie = hasSupabaseAuthCookie(request.cookies.getAll().map((c) => c.name));
  const { response, isAuthenticated } = await refreshSession(request);
  const { pathname, search } = request.nextUrl;

  if (portalForPath(pathname) !== "public" && !isAuthenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", pathname + search);
    if (hadSessionCookie) loginUrl.searchParams.set("error", "expired");

    const redirect = NextResponse.redirect(loginUrl);
    // Keep any cookie changes from the refresh (e.g. a dead session being cleared).
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  return response;
}

export const config = {
  matcher: [
    // Everything except static assets and image optimisation.
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js$|offline\\.html$|manifest\\.webmanifest$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|txt|xml)$).*)",
  ],
};
