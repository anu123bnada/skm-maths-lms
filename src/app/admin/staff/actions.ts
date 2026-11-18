"use server";

import { revalidatePath } from "next/cache";

import { getDictionary } from "@/i18n/dictionaries";
import { getLocale } from "@/i18n/server";
import { formValues, type FormState } from "@/lib/admin/form";
import { actionContext } from "@/lib/admin/guard";
import {
  escapeLike,
  parseActiveChange,
  parseGrant,
  parseRoleChange,
  staffErrorCode,
  type StaffErrorCode,
} from "@/lib/auth/staff-rules";

/*
 * Every action re-checks that the caller is an active admin (server actions are
 * public endpoints), then writes with the caller's own session, so RLS, the
 * admin-only column guard and the last-admin trigger all apply. The existing
 * profiles_audit trigger records each change with the acting admin.
 */

async function strings() {
  return getDictionary(await getLocale()).auth.staff;
}

async function fail(code: StaffErrorCode): Promise<FormState> {
  return { status: "error", message: (await strings()).errors[code] };
}

async function done(key: "role" | "deactivated" | "reactivated" | "added"): Promise<FormState> {
  revalidatePath("/admin/staff");
  return { status: "success", message: (await strings()).done[key] };
}

export async function changeRole(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return fail("denied");

  const parsed = parseRoleChange(formValues(formData), ctx.profile.id);
  if (!parsed.ok) return fail(parsed.code);

  const { data, error } = await ctx.supabase
    .from("profiles")
    .update({ role: parsed.data.role })
    .eq("id", parsed.data.id)
    .select("id");
  if (error) {
    console.error("[staff] role change failed", error.code);
    return fail(staffErrorCode(error));
  }
  if (!data?.length) return fail("invalid");
  return done("role");
}

export async function setActive(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return fail("denied");

  const parsed = parseActiveChange(formValues(formData), ctx.profile.id);
  if (!parsed.ok) return fail(parsed.code);

  const { data, error } = await ctx.supabase
    .from("profiles")
    .update({ is_active: parsed.data.active })
    .eq("id", parsed.data.id)
    .select("id");
  if (error) {
    console.error("[staff] activation change failed", error.code);
    return fail(staffErrorCode(error));
  }
  if (!data?.length) return fail("invalid");
  return done(parsed.data.active ? "reactivated" : "deactivated");
}

export async function grantAccess(_state: FormState, formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return fail("denied");

  const values = formValues(formData);
  const parsed = parseGrant(values);
  if (!parsed.ok) {
    const t = await strings();
    return {
      status: "error",
      message: t.errors[parsed.code],
      errors: parsed.code === "email" ? { email: t.errors.email } : undefined,
      values,
    };
  }

  const { data: matches, error: findError } = await ctx.supabase
    .from("profiles")
    .select("id")
    .ilike("email", escapeLike(parsed.data.email))
    .limit(2);
  if (findError) {
    console.error("[staff] lookup failed", findError.code);
    return fail("server");
  }
  if (!matches || matches.length !== 1) {
    return { ...(await fail(matches?.length ? "invalid" : "notFound")), values };
  }
  const id = String(matches[0]!.id);
  if (id === ctx.profile.id) return fail("self");

  const { error } = await ctx.supabase
    .from("profiles")
    .update({ role: parsed.data.role, is_active: true })
    .eq("id", id);
  if (error) {
    console.error("[staff] grant failed", error.code);
    return fail(staffErrorCode(error));
  }
  return done("added");
}
