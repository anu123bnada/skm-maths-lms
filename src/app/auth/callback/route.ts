import { NextResponse, type NextRequest } from "next/server";

import { homePathForRole, isAppRole, safeRedirectPath } from "@/lib/auth/roles";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/** OAuth (PKCE) return leg: exchange the code for a session, then route by role. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const failure = NextResponse.redirect(new URL("/login?error=auth", origin));

  if (!code || !isSupabaseConfigured()) return failure;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return failure;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  const home = isAppRole(profile?.role) ? homePathForRole(profile.role) : "/student";
  const next = safeRedirectPath(searchParams.get("next"), home);

  return NextResponse.redirect(new URL(next, origin));
}
