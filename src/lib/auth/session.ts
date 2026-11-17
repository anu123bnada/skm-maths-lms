import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

import { canAccessPortal, homePathForRole, isAppRole, type AppRole, type Portal } from "./roles";

export type SessionProfile = {
  id: string;
  email: string | null;
  role: AppRole;
  fullName: string;
};

/**
 * The verified user and their role, or null. The role is read from
 * `public.profiles` (protected by RLS and a column guard), never from JWT user
 * metadata, which users can edit themselves. Cached per request.
 */
export const getSessionProfile = cache(async (): Promise<SessionProfile | null> => {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.is_active || !isAppRole(profile.role)) return null;

  return {
    id: user.id,
    email: user.email ?? null,
    role: profile.role,
    fullName: typeof profile.full_name === "string" ? profile.full_name : "",
  };
});

/**
 * Guard for portal layouts. Redirects unauthenticated users to /login and
 * signed-in users of the wrong role to their own portal.
 *
 * This is a UX and defence-in-depth check. The security boundary is RLS: even
 * if this guard were bypassed, queries would return nothing the user may not see.
 */
export async function requirePortal(portal: Exclude<Portal, "public">): Promise<SessionProfile> {
  const profile = await getSessionProfile();
  if (!profile) {
    redirect(`/login?next=/${portal}`);
  }
  if (!canAccessPortal(profile.role, portal)) {
    redirect(homePathForRole(profile.role));
  }
  return profile;
}

/** Guard for admin-only screens inside the admin portal. */
export async function requireAdmin(): Promise<SessionProfile> {
  const profile = await requirePortal("admin");
  if (profile.role !== "admin") {
    redirect("/admin");
  }
  return profile;
}
