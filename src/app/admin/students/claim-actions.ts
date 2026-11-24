"use server";

import { isUuid } from "@/lib/admin/form";
import { actionContext } from "@/lib/admin/guard";
import { createInvitation } from "@/lib/claims/service";
import { recordGuardianConsent } from "@/lib/guardian/consent";
import { sendReportLink } from "@/lib/guardian/service";

export type InvitationState =
  | { status: "idle" }
  | { status: "error" }
  | {
      status: "ok";
      link: string;
      expiresAt: string;
      guardianPhone: string;
      delivery: { channel: string; status: string }[];
    };

/**
 * Staff create an activation link for an UNCLAIMED student. The staff session is checked here;
 * the service role is used only inside createInvitation, after that check.
 */
export async function createClaimInvitation(
  _state: InvitationState,
  formData: FormData,
): Promise<InvitationState> {
  const ctx = await actionContext("staff");
  if (!ctx) return { status: "error" };
  const studentId = formData.get("student_id");
  if (typeof studentId !== "string" || !isUuid(studentId)) return { status: "error" };

  const result = await createInvitation({ studentId, createdBy: ctx.profile.id });
  if (!result.ok) return { status: "error" };
  return {
    status: "ok",
    link: result.link,
    expiresAt: result.expiresAt,
    guardianPhone: result.guardianPhone,
    delivery: result.delivery,
  };
}

export type ReportLinkState =
  | { status: "idle" }
  | { status: "error" }
  | {
      status: "ok";
      url: string;
      guardianPhone: string;
      delivery: { channel: string; status: string }[];
    };

/** Staff: send the guardian a private report link (the guardian still has to confirm an SMS code). */
export async function sendGuardianReportLink(
  _state: ReportLinkState,
  formData: FormData,
): Promise<ReportLinkState> {
  const ctx = await actionContext("staff");
  if (!ctx) return { status: "error" };
  const studentId = formData.get("student_id");
  if (typeof studentId !== "string" || !isUuid(studentId)) return { status: "error" };
  const result = await sendReportLink({ studentId, createdBy: ctx.profile.id });
  if (!result.ok) return { status: "error" };
  return {
    status: "ok",
    url: result.url,
    guardianPhone: result.guardianPhone,
    delivery: result.delivery,
  };
}

export type ConsentState = { status: "idle" | "saved" | "error" };

/** Staff record which channels a guardian agreed to (SMS, WhatsApp, email). */
export async function saveGuardianConsent(
  _state: ConsentState,
  formData: FormData,
): Promise<ConsentState> {
  const ctx = await actionContext("staff");
  if (!ctx) return { status: "error" };
  const studentId = formData.get("student_id");
  const guardianId = formData.get("guardian_id");
  if (
    typeof studentId !== "string" ||
    typeof guardianId !== "string" ||
    !isUuid(studentId) ||
    !isUuid(guardianId)
  ) {
    return { status: "error" };
  }
  const result = await recordGuardianConsent({
    studentId,
    guardianId,
    staffId: ctx.profile.id,
    channels: {
      sms: formData.get("sms") === "on",
      whatsapp: formData.get("whatsapp") === "on",
      email: formData.get("email") === "on",
    },
  });
  return { status: result.ok ? "saved" : "error" };
}
