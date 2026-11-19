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
 * Who is making this request.
 *   anonymous  no verified Supabase user
 *   refused    a verified user who may not use the app: the account was
 *              deactivated (`profiles.is_active = false`) or has no profile row
 *   active     a verified user with an active profile and a known role
 */
export type AuthState =
  | { kind: "anonymous" }
  | { kind: "refused"; userId: string; reason: "deactivated" | "profile" }
  | { kind: "active"; profile: SessionProfile };

/**
 * The role is read from `public.profiles` (protected by RLS, an admin-only
 * column guard and the last-admin guard), never from JWT user metadata, which
 * users can edit themselves. Cached per request.
 */
export const getAuthState = cache(async (): Promise<AuthState> => {
  if (!isSupabaseConfigured()) return { kind: "anonymous" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { kind: "anonymous" };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, full_name, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    // Fail closed, but do not sign the user out over a transient read error.
    console.error("[auth] could not read profile", error.code);
    return { kind: "anonymous" };
  }
  if (!profile || !isAppRole(profile.role)) {
    return { kind: "refused", userId: user.id, reason: "profile" };
  }
  if (!profile.is_active) {
    return { kind: "refused", userId: user.id, reason: "deactivated" };
  }

  return {
    kind: "active",
    profile: {
      id: user.id,
      email: user.email ?? null,
      role: profile.role,
      fullName: typeof profile.full_name === "string" ? profile.full_name : "",
    },
  };
});

/**
 * The verified, active user and their role, or null (signed out, deactivated or
 * without a profile). Unchanged public interface; used by every module.
 */
export const getSessionProfile = cache(async (): Promise<SessionProfile | null> => {
  const state = await getAuthState();
  return state.kind === "active" ? state.profile : null;
});

/**
 * Guard for portal layouts and pages. Redirects:
 *   signed out          -> /login?next=<portal>
 *   deactivated account -> /auth/refused (signs out, then /login?error=deactivated)
 *   wrong role          -> the user's own portal
 *
 * This is a UX and defence-in-depth check. The security boundary is RLS: even
 * if this guard were bypassed, queries would return nothing the user may not see.
 */
export async function requirePortal(portal: Exclude<Portal, "public">): Promise<SessionProfile> {
  const state = await getAuthState();
  if (state.kind === "refused") {
    redirect("/auth/refused");
  }
  if (state.kind !== "active") {
    redirect(`/login?next=/${portal}`);
  }
  if (!canAccessPortal(state.profile.role, portal)) {
    redirect(homePathForRole(state.profile.role));
  }
  return state.profile;
}

/** Guard for admin-only screens inside the admin portal. */
export async function requireAdmin(): Promise<SessionProfile> {
  const profile = await requirePortal("admin");
  if (profile.role !== "admin") {
    redirect("/admin");
  }
  return profile;
}
