import "server-only";

import { revalidatePath } from "next/cache";

import { hasRole, type AppRole } from "@/lib/auth/roles";
import { getSessionProfile, type SessionProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { mapDbError, type DbError, type FormState } from "./form";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Every admin server action starts here. Server actions are public HTTP
 * endpoints, so the page guard is not enough: the role is checked again on
 * each call. RLS then checks a third time inside the database.
 *
 * The returned client carries the signed-in user's session (not the service
 * role), so every write is subject to RLS as that user.
 */
export async function actionContext(
  minimum: AppRole,
): Promise<{ profile: SessionProfile; supabase: Supabase } | null> {
  const profile = await getSessionProfile();
  if (!profile || !hasRole(profile.role, minimum) || minimum === "student") return null;
  return { profile, supabase: await createClient() };
}

export const DENIED: FormState = {
  status: "error",
  message: "You do not have permission to make this change. Try signing in again.",
};

export const INVALID: FormState = {
  status: "error",
  message: "This item could not be found. Reload the page and try again.",
};

/** An update or delete that RLS filtered to zero rows reports no error, only no rows. */
export const NOT_CHANGED: FormState = {
  status: "error",
  message: "Nothing was changed: the item no longer exists or you may not edit it.",
};

export function dbFailure(error: DbError, values?: Record<string, string>): FormState {
  console.error("[admin] database error", error);
  return { status: "error", message: mapDbError(error), values };
}

export function invalidFields(
  errors: Record<string, string>,
  values: Record<string, string>,
): FormState {
  return { status: "error", message: "Please fix the highlighted fields.", errors, values };
}

/**
 * Public pages read content on every request already; this refreshes any
 * client-side router cache so staff and visitors see the change at once.
 */
export function refreshContent(): void {
  revalidatePath("/", "layout");
}
