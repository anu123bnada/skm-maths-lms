"use server";

import { cookies } from "next/headers";

import { SESSION_COOKIE } from "@/lib/guardian/cookie";
import { requestReportCode, verifyReportCode, type ReportError } from "@/lib/guardian/service";

export type ReportFormState = {
  status: "idle" | "error" | "ok";
  error?: ReportError;
  maskedPhone?: string;
};

const field = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

export async function sendReportCode(
  _prev: ReportFormState,
  data: FormData,
): Promise<ReportFormState> {
  const result = await requestReportCode(field(data, "token"));
  return result.ok
    ? { status: "ok", maskedPhone: result.maskedPhone }
    : { status: "error", error: result.error };
}

/** On a correct code the server sets an HttpOnly cookie that holds only a random session token. */
export async function verifyReportCodeAction(
  _prev: ReportFormState,
  data: FormData,
): Promise<ReportFormState> {
  const result = await verifyReportCode(field(data, "token"), field(data, "code").trim());
  if (!result.ok) return { status: "error", error: result.error };
  const store = await cookies();
  store.set(SESSION_COOKIE, result.sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/report",
    expires: result.expiresAt,
  });
  return { status: "ok" };
}
