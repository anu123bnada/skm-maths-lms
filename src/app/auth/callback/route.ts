import { NextResponse, type NextRequest } from "next/server";

import { callbackErrorFromParams, loginPath, type AuthError } from "@/lib/auth/errors";
import { homePathForRole, isAppRole, safeRedirectPath } from "@/lib/auth/roles";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * OAuth (PKCE) return leg: exchange the code for a session, refuse deactivated
 * accounts, then route by role. `next` is honoured only as a same-site path.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = searchParams.get("next");
  const fail = (error: AuthError) =>
    NextResponse.redirect(new URL(loginPath(safeRedirectPath(next, "") || null, error), origin));

  if (!isSupabaseConfigured()) return fail("auth");

  const providerError = callbackErrorFromParams(searchParams);
  if (providerError) return fail(providerError);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(searchParams.get("code")!);
  if (error || !data.user) {
    console.error("[auth] code exchange failed", error?.code ?? error?.status);
    return fail("auth");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile || !isAppRole(profile.role) || !profile.is_active) {
    await supabase.auth.signOut();
    return fail(profile && isAppRole(profile.role) ? "deactivated" : "profile");
  }

  const home = homePathForRole(profile.role);
  return NextResponse.redirect(new URL(safeRedirectPath(next, home), origin));
}
