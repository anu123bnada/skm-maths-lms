import "server-only";

import { queueMessage } from "@/lib/notify/outbox";
import type { Channel } from "@/lib/notify/providers";
import { createAdminClient } from "@/lib/supabase/admin";

import { createReportLink } from "./service";

/**
 * After staff PUBLISH an exam's results (or CORRECT already published marks): tell each student's
 * guardians, through the outbox, and give them a private link to the report. Rules:
 *  - nothing is sent from drafts: this runs only after the publish or correction succeeded;
 *  - a guardian is contacted only on a channel they consented to; a guardian with no consent gets
 *    one row recorded as "skipped: no_consent" (visible in the history) and no link is created;
 *  - the message never contains a mark; the report itself needs the one-time code;
 *  - publish: one event per result, so publishing twice (or toggling) cannot send twice;
 *  - correction: ONE message per student whose mark or status really changed, per edit; students
 *    whose marks did not change hear nothing;
 *  - a failure here never undoes or blocks the publish (the caller catches it).
 */
export type PublishNotifyOutcome = { guardians: number; queued: number; skippedNoConsent: number };

type GuardianRow = {
  id: string;
  phone: string;
  whatsapp_phone: string | null;
  email: string | null;
};

type AnnounceKind = "marks_published" | "marks_corrected";

type AnnounceInput = {
  classId: string;
  title: string;
  examDate: string;
  createdBy: string;
  /** Only these students (a correction touches some, not all). */
  onlyStudentIds?: string[];
};

async function announce(kind: AnnounceKind, input: AnnounceInput): Promise<PublishNotifyOutcome> {
  const db = createAdminClient();
  const results = await db
    .from("results")
    .select("id, student_id, updated_at")
    .eq("class_id", input.classId)
    .eq("title", input.title)
    .eq("exam_date", input.examDate)
    .eq("is_published", true);
  const rows = (
    (results.data ?? []) as { id: string; student_id: string; updated_at: string }[]
  ).filter((r) => !input.onlyStudentIds || input.onlyStudentIds.includes(r.student_id));
  const outcome: PublishNotifyOutcome = { guardians: 0, queued: 0, skippedNoConsent: 0 };

  for (const result of rows) {
    // A correction is a new event every time the result is edited; a publish is one per result.
    const event =
      kind === "marks_corrected"
        ? `marks_corrected:${result.id}:${result.updated_at}`
        : `marks_published:${result.id}`;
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
          kind,
          studentId: result.student_id,
          guardianId: g.id,
          channel: "sms",
          to: g.phone,
          template: kind,
          payload: { title: input.title },
          body: "",
          idempotencyKey: `${event}:${g.id}:sms`,
          createdBy: input.createdBy,
        });
        outcome.skippedNoConsent += 1;
        continue;
      }

      // Already announced for this event (publish pressed twice): no new link, no new message.
      const keys = targets.map((t) => `${event}:${g.id}:${t.channel}`);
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
        kind === "marks_corrected"
          ? `ඔබේ දරුවාගේ${who} ප්‍රතිඵලයක් නිවැරදි කර ඇත: ${link.url}\n` +
            `A result for your child${who} was corrected: ${link.url}`
          : `ඔබේ දරුවාගේ${who} නව ප්‍රතිඵල ප්‍රකාශ කර ඇත: ${link.url}\n` +
            `New results have been published for your child${who}: ${link.url}`;
      for (const t of targets) {
        await queueMessage({
          kind,
          studentId: result.student_id,
          guardianId: g.id,
          channel: t.channel,
          to: t.to,
          template: kind,
          payload: { title: input.title },
          body,
          idempotencyKey: `${event}:${g.id}:${t.channel}`,
          createdBy: input.createdBy,
        });
        outcome.queued += 1;
      }
    }
  }
  return outcome;
}

export function notifyMarksPublished(input: {
  classId: string;
  title: string;
  examDate: string;
  createdBy: string;
}): Promise<PublishNotifyOutcome> {
  return announce("marks_published", input);
}

export function notifyMarksCorrected(input: {
  classId: string;
  title: string;
  examDate: string;
  createdBy: string;
  studentIds: string[];
}): Promise<PublishNotifyOutcome> {
  return announce("marks_corrected", { ...input, onlyStudentIds: input.studentIds });
}
