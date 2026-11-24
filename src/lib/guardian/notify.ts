import "server-only";

import { queueIntent, recordSkipped } from "@/lib/notify/outbox";
import type { Channel } from "@/lib/notify/providers";
import { createAdminClient } from "@/lib/supabase/admin";

import { processDueNotifications } from "@/lib/notify/worker";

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
    .select("id, student_id, updated_at, assessment_type")
    .eq("class_id", input.classId)
    .eq("title", input.title)
    .eq("exam_date", input.examDate)
    .eq("is_published", true);
  const rows = (
    (results.data ?? []) as {
      id: string;
      student_id: string;
      updated_at: string;
      assessment_type: string;
    }[]
  ).filter((r) => !input.onlyStudentIds || input.onlyStudentIds.includes(r.student_id));
  const outcome: PublishNotifyOutcome = { guardians: 0, queued: 0, skippedNoConsent: 0 };

  for (const result of rows) {
    // A correction is a new event every time the result is edited; a publish is one per result.
    const event =
      kind === "marks_corrected"
        ? `marks_corrected:${result.id}:${result.updated_at}`
        : `marks_published:${result.id}`;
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
        // Recorded so staff can see who was not contacted and why; nothing is queued or sent.
        await recordSkipped({
          kind,
          studentId: result.student_id,
          guardianId: g.id,
          channel: "sms",
          to: g.phone,
          reason: "no_consent",
          payload: { title: input.title },
          idempotencyKey: `${event}:${g.id}:sms`,
          createdBy: input.createdBy,
        });
        outcome.skippedNoConsent += 1;
        continue;
      }

      // The job records only what to tell. The worker creates a fresh private link and renders the
      // text when it sends (and again on every retry), so nothing reusable is stored here.
      for (const t of targets) {
        const queued = await queueIntent({
          kind,
          studentId: result.student_id,
          guardianId: g.id,
          channel: t.channel,
          to: t.to,
          payload: {
            title: input.title,
            assessment_type: result.assessment_type,
            result_id: result.id,
          },
          idempotencyKey: `${event}:${g.id}:${t.channel}`,
          createdBy: input.createdBy,
        });
        if (!queued.duplicate) outcome.queued += 1;
      }
    }
  }
  // Deliver now; anything that fails is retried by the scheduled worker. Never blocks the publish.
  try {
    await processDueNotifications({ limit: 100 });
  } catch (error) {
    console.error("[notify] immediate delivery run failed", (error as Error).message);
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
