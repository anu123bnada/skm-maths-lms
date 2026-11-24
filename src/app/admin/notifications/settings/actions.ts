"use server";

import { formValues, isUuid, type FormState } from "@/lib/admin/form";
import { DENIED, INVALID, actionContext, dbFailure } from "@/lib/admin/guard";
import { processDueNotifications, resendNotification } from "@/lib/notify/worker";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Administrators change how and when guardians are contacted. Providers and secrets are not here. */
export async function saveNotificationSettings(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;
  const v = formValues(formData);
  const on = (name: string) => v[name] === "on";
  const errors: Record<string, string> = {};
  if (v.default_language !== "si" && v.default_language !== "en") {
    errors.default_language = "Choose Sinhala or English.";
  }
  const quietEnabled = on("quiet_hours_enabled");
  if (!TIME.test(v.quiet_start ?? "")) errors.quiet_start = "Use a time such as 21:00.";
  if (!TIME.test(v.quiet_end ?? "")) errors.quiet_end = "Use a time such as 07:00.";
  if (quietEnabled && v.quiet_start === v.quiet_end && !errors.quiet_start && !errors.quiet_end) {
    errors.quiet_end = "The start and end must be different.";
  }
  if (Object.keys(errors).length > 0) return { status: "error", errors, values: v };

  const { data, error } = await ctx.supabase
    .from("notification_settings")
    .update({
      sms_enabled: on("sms_enabled"),
      whatsapp_enabled: on("whatsapp_enabled"),
      email_enabled: on("email_enabled"),
      notify_daily: on("notify_daily"),
      notify_weekly: on("notify_weekly"),
      notify_monthly: on("notify_monthly"),
      notify_term: on("notify_term"),
      notify_corrections: on("notify_corrections"),
      default_language: v.default_language,
      quiet_hours_enabled: quietEnabled,
      quiet_start: `${v.quiet_start}:00`,
      quiet_end: `${v.quiet_end}:00`,
      updated_by: ctx.profile.id,
    })
    .eq("id", true)
    .select("id");
  if (error) return dbFailure(error, v);
  if (!data || data.length === 0) return INVALID;
  return { status: "success", message: "Notification settings saved." };
}

/** Staff repeat a failed, unconfirmed, expired or skipped message as a NEW job. */
export async function resendFailedNotification(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;
  const id = formData.get("id");
  if (typeof id !== "string" || !isUuid(id)) return INVALID;
  const result = await resendNotification(id, ctx.profile.id);
  if (!result.ok) {
    return {
      status: "error",
      message:
        result.error === "not_found"
          ? "That message no longer exists."
          : "This message cannot be resent (already delivered, or the guardian has not agreed to this channel).",
    };
  }
  await processDueNotifications({ limit: 20 }).catch((error: Error) =>
    console.error("[notify] resend run failed", error.message),
  );
  return { status: "success", message: "Queued again." };
}

/** Runs the worker once, now (the scheduled run does the same). */
export async function runWorkerNow(_state: FormState, _formData: FormData): Promise<FormState> {
  const ctx = await actionContext("admin");
  if (!ctx) return DENIED;
  const s = await processDueNotifications({ limit: 50 });
  return {
    status: "success",
    message: `Processed ${s.claimed}: ${s.sent} sent, ${s.retried} to retry, ${s.failed} failed, ${s.skipped} skipped, ${s.deferred} postponed, ${s.unconfirmed} unconfirmed.`,
  };
}
