import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

import {
  backoffMinutes,
  MAX_ATTEMPTS,
  resolveAdapter,
  type Channel,
  type OutgoingMessage,
} from "./providers";

/**
 * The notification outbox (table notification_outbox, server-only).
 *
 * - Every message is first written as a durable row; the idempotency key is unique, so asking
 *   twice for the same event never produces a second message.
 * - Messages that carry a secret (an invitation link, a one-time code) are handed to the provider
 *   from memory and are NEVER stored. They are not retried: staff or the guardian ask again and a
 *   fresh secret is generated.
 * - Marks notifications need a recorded consent for that guardian and channel, otherwise they are
 *   skipped with a reason. Nothing is "sent" unless an adapter confirms it.
 */
export type QueueInput = {
  kind:
    | "claim_invitation"
    | "claim_code"
    | "marks_published"
    | "marks_corrected"
    | "report_link"
    | "report_code"
    | "test";
  studentId: string;
  guardianId: string | null;
  channel: Channel;
  to: string;
  template: string;
  /** Non-secret facts only (for example the assessment title). Stored. */
  payload?: Record<string, string | number>;
  /** Fully rendered text. For secret-bearing kinds it is used once and never stored. */
  body: string;
  idempotencyKey: string;
  createdBy: string | null;
};

export type QueueResult = { id: string; status: string; reason?: string; duplicate?: boolean };

// Messages that carry a link or a code: rendered in memory, never stored, never retried.
const SECRET_KINDS = new Set([
  "claim_invitation",
  "claim_code",
  "report_link",
  "report_code",
  "marks_published",
  "marks_corrected",
]);
// Messages sent only to a guardian who has agreed to that channel.
const CONSENT_KINDS = new Set(["marks_published", "marks_corrected"]);

export async function queueMessage(input: QueueInput): Promise<QueueResult> {
  const db = createAdminClient();

  const inserted = await db
    .from("notification_outbox")
    .insert({
      kind: input.kind,
      student_id: input.studentId,
      guardian_id: input.guardianId,
      channel: input.channel,
      to_address: input.to,
      template: input.template,
      payload: input.payload ?? {},
      idempotency_key: input.idempotencyKey,
      created_by: input.createdBy,
    })
    .select("id")
    .single();

  if (inserted.error) {
    if (inserted.error.code === "23505") {
      const existing = await db
        .from("notification_outbox")
        .select("id, status, skipped_reason")
        .eq("idempotency_key", input.idempotencyKey)
        .single();
      return {
        id: existing.data?.id ?? "",
        status: existing.data?.status ?? "queued",
        reason: existing.data?.skipped_reason ?? undefined,
        duplicate: true,
      };
    }
    throw new Error("Could not queue the notification.");
  }
  const id = inserted.data.id as string;

  // Consent: marks messages only go to a guardian who agreed to that channel.
  if (CONSENT_KINDS.has(input.kind)) {
    const pref = input.guardianId
      ? await db
          .from("guardian_notification_prefs")
          .select("consented")
          .eq("guardian_id", input.guardianId)
          .eq("channel", input.channel)
          .maybeSingle()
      : null;
    if (!pref?.data?.consented) {
      await db
        .from("notification_outbox")
        .update({ status: "skipped", skipped_reason: "no_consent", provider: "none" })
        .eq("id", id);
      return { id, status: "skipped", reason: "no_consent" };
    }
  }

  return attempt(id, 0, {
    channel: input.channel,
    to: input.to,
    template: input.template,
    body: input.body,
  });
}

async function attempt(
  id: string,
  attemptsSoFar: number,
  message: OutgoingMessage,
): Promise<QueueResult> {
  const db = createAdminClient();
  const result = await resolveAdapter(message.channel)(message);
  const attempts = attemptsSoFar + 1;

  if (result.status === "sent") {
    await db
      .from("notification_outbox")
      .update({
        status: "sent",
        attempts,
        provider: result.provider,
        provider_message_id: result.providerMessageId,
        sent_at: new Date().toISOString(),
        last_error: null,
      })
      .eq("id", id);
    return { id, status: "sent" };
  }
  if (result.status === "skipped") {
    await db
      .from("notification_outbox")
      .update({
        status: "skipped",
        attempts,
        provider: result.provider,
        skipped_reason: result.reason,
      })
      .eq("id", id);
    return { id, status: "skipped", reason: result.reason };
  }
  // Failed: retry later only when allowed and when the message carries no secret.
  const retry = result.retryable && attempts < MAX_ATTEMPTS && !SECRET_KINDS.has(await kindOf(id));
  await db
    .from("notification_outbox")
    .update({
      status: retry ? "queued" : "failed",
      attempts,
      provider: result.provider,
      last_error: result.error.slice(0, 300),
      next_attempt_at: new Date(Date.now() + backoffMinutes(attempts) * 60_000).toISOString(),
    })
    .eq("id", id);
  return { id, status: retry ? "queued" : "failed", reason: result.error };
}

async function kindOf(id: string): Promise<string> {
  const db = createAdminClient();
  const { data } = await db.from("notification_outbox").select("kind").eq("id", id).single();
  return (data?.kind as string | undefined) ?? "";
}
