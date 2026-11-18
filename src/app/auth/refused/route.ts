import { NextResponse, type NextRequest } from "next/server";

import { loginPath } from "@/lib/auth/errors";
import { getAuthState } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * Where guards send a signed-in user whose account may not be used
 * (deactivated, or no profile). Server Components cannot clear cookies, so the
 * sign-out happens here.
 *
 * It is a GET so a redirect can reach it, which means another site could link
 * to it. That is harmless: it signs out only a session that is already refused,
 * and sends everyone else to /login unchanged.
 */
export async function GET(request: NextRequest) {
  const { origin } = request.nextUrl;
  const state = await getAuthState();

  if (state.kind !== "refused") {
    return NextResponse.redirect(new URL("/login", origin), { status: 303 });
  }

  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL(loginPath(null, state.reason), origin), { status: 303 });
}
