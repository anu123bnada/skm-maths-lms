/**
 * Input rules for the admin "Staff & roles" screen. Pure, so it is unit tested.
 * The database enforces the same rules again (admin-only column guard on
 * profiles.role / is_active, last-admin trigger); these give clear messages.
 */
import { APP_ROLES, type AppRole } from "./roles";

export type StaffErrorCode =
  "denied" | "invalid" | "self" | "email" | "notFound" | "lastAdmin" | "server";

type Result<T> = { ok: true; data: T } | { ok: false; code: StaffErrorCode };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Roles an admin may hand out from the "Give staff access" form. */
export const GRANTABLE_ROLES = ["staff", "admin"] as const satisfies readonly AppRole[];

function targetId(value: string | undefined, actorId: string): Result<string> {
  if (!value || !UUID.test(value)) return { ok: false, code: "invalid" };
  if (value.toLowerCase() === actorId.toLowerCase()) return { ok: false, code: "self" };
  return { ok: true, data: value };
}

/** Change an existing account's role (including back to student, which removes staff access). */
export function parseRoleChange(
  values: Record<string, string | undefined>,
  actorId: string,
): Result<{ id: string; role: AppRole }> {
  const id = targetId(values.id, actorId);
  if (!id.ok) return id;
  const role = values.role;
  if (!role || !(APP_ROLES as readonly string[]).includes(role))
    return { ok: false, code: "invalid" };
  return { ok: true, data: { id: id.data, role: role as AppRole } };
}

/** Deactivate or reactivate an account. */
export function parseActiveChange(
  values: Record<string, string | undefined>,
  actorId: string,
): Result<{ id: string; active: boolean }> {
  const id = targetId(values.id, actorId);
  if (!id.ok) return id;
  if (values.active !== "true" && values.active !== "false") return { ok: false, code: "invalid" };
  return { ok: true, data: { id: id.data, active: values.active === "true" } };
}

/** Give a signed-up account staff or admin access, by its Google email. */
export function parseGrant(
  values: Record<string, string | undefined>,
): Result<{ email: string; role: (typeof GRANTABLE_ROLES)[number] }> {
  const email = (values.email ?? "").trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL.test(email)) return { ok: false, code: "email" };
  const role = values.role;
  if (!role || !(GRANTABLE_ROLES as readonly string[]).includes(role)) {
    return { ok: false, code: "invalid" };
  }
  return { ok: true, data: { email, role: role as (typeof GRANTABLE_ROLES)[number] } };
}

/** Maps a database error from a profiles update to a message code. */
export function staffErrorCode(error: { code?: string; message?: string } | null): StaffErrorCode {
  if (!error) return "server";
  if (error.message?.includes("last_active_admin")) return "lastAdmin";
  if (error.code === "42501" || error.code === "PGRST301") return "denied";
  return "server";
}

/** Escapes LIKE wildcards so an email is matched literally by `ilike`. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
