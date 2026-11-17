import { NextResponse, type NextRequest } from "next/server";

import { portalForPath } from "@/lib/auth/roles";
import { refreshSession } from "@/lib/supabase/session";

/**
 * Runs before every matched request (Next.js 16 "proxy", formerly "middleware").
 *   1. Refreshes the Supabase session cookie.
 *   2. Sends signed-out visitors away from /student and /admin.
 * Role checks are NOT done here: they need a database read and live in the
 * portal layouts (requirePortal) and, authoritatively, in RLS.
 */
export async function proxy(request: NextRequest) {
  const { response, isAuthenticated } = await refreshSession(request);
  const { pathname, search } = request.nextUrl;

  if (portalForPath(pathname) !== "public" && !isAuthenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", pathname + search);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: [
    // Everything except static assets and image optimisation.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|txt|xml)$).*)",
  ],
};
