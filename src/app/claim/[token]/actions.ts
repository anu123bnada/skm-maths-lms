"use server";

import { redirect } from "next/navigation";

import { completeClaim, requestCode, verifyCode, type ClaimError } from "@/lib/claims/service";

export type ClaimFormState = {
  status: "idle" | "error" | "ok";
  error?: ClaimError | "mismatch";
  maskedPhone?: string;
  /** Echoed back so a failed attempt does not clear the email field (React resets the form). */
  email?: string;
};

const field = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

export async function sendClaimCode(
  _prev: ClaimFormState,
  data: FormData,
): Promise<ClaimFormState> {
  const result = await requestCode(field(data, "token"));
  return result.ok
    ? { status: "ok", maskedPhone: result.maskedPhone }
    : { status: "error", error: result.error };
}

export async function verifyClaimCode(
  _prev: ClaimFormState,
  data: FormData,
): Promise<ClaimFormState> {
  const result = await verifyCode(field(data, "token"), field(data, "code").trim());
  return result.ok ? { status: "ok" } : { status: "error", error: result.error };
}

export async function activateClaim(
  _prev: ClaimFormState,
  data: FormData,
): Promise<ClaimFormState> {
  const password = field(data, "password");
  const email = field(data, "email");
  if (password !== field(data, "password_confirm"))
    return { status: "error", error: "mismatch", email };
  const result = await completeClaim(field(data, "token"), {
    email,
    password,
    fullName: field(data, "full_name"),
  });
  if (!result.ok) return { status: "error", error: result.error, email };
  redirect(field(data, "reset") === "1" ? "/claim/done?reset=1" : "/claim/done");
}
