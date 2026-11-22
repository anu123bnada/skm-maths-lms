import "server-only";

import { queueMessage } from "@/lib/notify/outbox";
import type { Channel } from "@/lib/notify/providers";
import { createAdminClient } from "@/lib/supabase/admin";

import { createReportLink } from "./service";

/**
 * After staff PUBLISH an exam's results: tell each student's guardians, through the outbox, that
 * new results are available and give them a private link to the report. Rules:
 *  - nothing is sent from drafts: this runs only after the publish succeeded;
 *  - a guardian is contacted only on a channel they consented to; a guardian with no consent gets
 *    one row recorded as "skipped: no_consent" (visible in the history) and no link is created;
 *  - the message never contains a mark; the report itself needs the one-time code;
 *  - the idempotency key is per result, guardian and channel, so publishing the same results twice
 *    (or toggling publish) cannot send a second message;
 *  - a failure here never undoes or blocks the publish (the caller catches it).
 */
export type PublishNotifyOutcome = { guardians: number; queued: number; skippedNoConsent: number };

type GuardianRow = {
  id: string;
  phone: string;
  whatsapp_phone: string | null;
  email: string | null;
};

export async function notifyMarksPublished(input: {
  classId: string;
  title: string;
  examDate: string;
  createdBy: string;
}): Promise<PublishNotifyOutcome> {
  const db = createAdminClient();
  const results = await db
    .from("results")
    .select("id, student_id")
    .eq("class_id", input.classId)
    .eq("title", input.title)
    .eq("exam_date", input.examDate)
    .eq("is_published", true);
  const rows = (results.data ?? []) as { id: string; student_id: string }[];
  const outcome: PublishNotifyOutcome = { guardians: 0, queued: 0, skippedNoConsent: 0 };

  for (const result of rows) {
    const student = await db
      .from("profiles")
      .select("full_name")
      .eq("id", result.student_id)
      .maybeSingle();
    const first =
      ((student.data?.full_name as string | undefined) ?? "").trim().split(/\s+/)[0] ?? "";
    const guardians = await db
      .from("guardians")
      .select("id, phone, whatsapp_phone, email")
      .eq("student_id", result.student_id);

    for (const g of (guardians.data ?? []) as GuardianRow[]) {
      outcome.guardians += 1;
      const prefs = await db
        .from("guardian_notification_prefs")
        .select("channel")
        .eq("guardian_id", g.id)
        .eq("consented", true);
      const consented = new Set(
        ((prefs.data ?? []) as { channel: Channel }[]).map((p) => p.channel),
      );
      const targets: { channel: Channel; to: string }[] = [];
      if (consented.has("sms") && g.phone) targets.push({ channel: "sms", to: g.phone });
      if (consented.has("whatsapp") && (g.whatsapp_phone ?? g.phone)) {
        targets.push({ channel: "whatsapp", to: (g.whatsapp_phone ?? g.phone) as string });
      }
      if (consented.has("email") && g.email) targets.push({ channel: "email", to: g.email });

      if (targets.length === 0) {
        // Recorded so staff can see who was not contacted and why; no link, nothing is sent.
        await queueMessage({
          kind: "marks_published",
          studentId: result.student_id,
          guardianId: g.id,
          channel: "sms",
          to: g.phone,
          template: "marks_published",
          payload: { title: input.title },
          body: "",
          idempotencyKey: `marks_published:${result.id}:${g.id}:sms`,
          createdBy: input.createdBy,
        });
        outcome.skippedNoConsent += 1;
        continue;
      }

      // Already announced for this result (publish pressed twice): no new link, no new message.
      const keys = targets.map((t) => `marks_published:${result.id}:${g.id}:${t.channel}`);
      const known = await db.from("notification_outbox").select("id").in("idempotency_key", keys);
      if ((known.data?.length ?? 0) === keys.length) continue;

      const link = await createReportLink({
        studentId: result.student_id,
        guardianId: g.id,
        createdBy: input.createdBy,
      });
      if (!link.ok) continue;
      const who = first ? ` (${first})` : "";
      const body =
        `ඔබේ දරුවාගේ${who} නව ප්‍රතිඵල ප්‍රකාශ කර ඇත: ${link.url}\n` +
        `New results have been published for your child${who}: ${link.url}`;
      for (const t of targets) {
        await queueMessage({
          kind: "marks_published",
          studentId: result.student_id,
          guardianId: g.id,
          channel: t.channel,
          to: t.to,
          template: "marks_published",
          payload: { title: input.title },
          body,
          idempotencyKey: `marks_published:${result.id}:${g.id}:${t.channel}`,
          createdBy: input.createdBy,
        });
        outcome.queued += 1;
      }
    }
  }
  return outcome;
}
