"use server";

import { redirect } from "next/navigation";

import { homePathForRole, isAppRole, safeRedirectPath } from "@/lib/auth/roles";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export type PasswordSignInState = { status: "idle" | "error"; error?: "invalid" };

/**
 * Email + password sign-in for students activated through the claim flow. Same session cookies
 * and the same role routing as Google sign-in; the profile check mirrors the OAuth callback
 * (deactivated accounts are signed out again). The error never says whether the email exists.
 * Brute-force protection is Supabase Auth's own per-IP rate limit on password sign-in.
 */
export async function signInWithPassword(
  _state: PasswordSignInState,
  data: FormData,
): Promise<PasswordSignInState> {
  const email = String(data.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(data.get("password") ?? "");
  const next = String(data.get("next") ?? "");
  if (
    !isSupabaseConfigured() ||
    !email ||
    !password ||
    email.length > 254 ||
    password.length > 200
  ) {
    return { status: "error", error: "invalid" };
  }

  const supabase = await createClient();
  const { data: session, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !session.user) return { status: "error", error: "invalid" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", session.user.id)
    .maybeSingle();
  if (!profile || !isAppRole(profile.role) || !profile.is_active) {
    await supabase.auth.signOut();
    return { status: "error", error: "invalid" };
  }
  redirect(safeRedirectPath(next, homePathForRole(profile.role)));
}
