import { NextResponse, type NextRequest } from "next/server";

import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/**
 * POST only, so a link or image tag on another site cannot sign the user out.
 * A cross-site form POST is refused too: browsers send `Origin` on POST, and it
 * must be this site.
 */
export async function POST(request: NextRequest) {
  const { origin } = request.nextUrl;
  const sentOrigin = request.headers.get("origin");
  if (sentOrigin && sentOrigin !== origin) {
    return new NextResponse(null, { status: 403 });
  }

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(new URL("/", origin), { status: 303 });
}
