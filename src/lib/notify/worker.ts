import "server-only";

import { createReportLink } from "@/lib/guardian/service";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  channelEnabled,
  DEFAULT_SETTINGS,
  decideRetry,
  kindAllowed,
  quietUntil,
  type NotificationSettings,
} from "./policy";
import { resolveAdapter, type Adapter, type Channel, type SendResult } from "./providers";
import { INTENT_KINDS, renderIntent, type IntentKind } from "./templates";

/**
 * The notification worker: claims due jobs from the outbox and delivers them.
 *
 * Safety properties (each is covered by tests/staging/notify-worker.test.ts):
 *  - a job is claimed by one worker run only (claim_due_notifications, FOR UPDATE SKIP LOCKED);
 *  - settings, consent and the published state are re-checked at send time, not at queue time;
 *  - quiet hours and per-channel rate limits DEFER a job (no attempt is used up);
 *  - the text and a fresh single-purpose report link are created only now, in memory, and discarded;
 *  - temporary failures back off exponentially up to max_attempts, then the job is "failed";
 *  - an ambiguous provider answer (timeout after sending) becomes "unconfirmed" and is NEVER retried
 *    automatically, so a recipient cannot receive the same message twice by accident;
 *  - a job that was claimed by a run that died is flagged "unconfirmed" by the claim function.
 */
export type WorkerOptions = {
  limit?: number;
  now?: () => Date;
  adapterFor?: (channel: Channel) => Adapter;
  /** Messages per channel per minute (default 30). */
  ratePerMinute?: number;
  sendTimeoutMs?: number;
};

export type WorkerSummary = {
  claimed: number;
  sent: number;
  retried: number;
  failed: number;
  skipped: number;
  unconfirmed: number;
  deferred: number;
};

type Job = {
  id: string;
  kind: string;
  student_id: string | null;
  guardian_id: string | null;
  channel: Channel;
  to_address: string;
  template: string;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
  created_by: string | null;
};

async function loadSettings(): Promise<NotificationSettings> {
  const { data } = await createAdminClient()
    .from("notification_settings")
    .select("*")
    .maybeSingle();
  return { ...DEFAULT_SETTINGS, ...((data ?? {}) as Partial<NotificationSettings>) };
}

const timeout = <T>(promise: Promise<T>, ms: number): Promise<T | "timeout"> =>
  new Promise((resolve) => {
    const timer = setTimeout(() => resolve("timeout"), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve("timeout");
      },
    );
  });

export async function processDueNotifications(options: WorkerOptions = {}): Promise<WorkerSummary> {
  const db = createAdminClient();
  const now = options.now ?? (() => new Date());
  const summary: WorkerSummary = {
    claimed: 0,
    sent: 0,
    retried: 0,
    failed: 0,
    skipped: 0,
    unconfirmed: 0,
    deferred: 0,
  };
  const claimed = await db.rpc("claim_due_notifications", { p_limit: options.limit ?? 20 });
  if (claimed.error) {
    console.error("[notify] claim failed", claimed.error.code);
    return summary;
  }
  const jobs = (claimed.data ?? []) as Job[];
  summary.claimed = jobs.length;
  if (jobs.length === 0) return summary;
  const settings = await loadSettings();

  const finish = (id: string, patch: Record<string, unknown>) =>
    db
      .from("notification_outbox")
      .update({ locked_until: null, ...patch })
      .eq("id", id)
      .eq("status", "sending");
  const skip = async (job: Job, reason: string) => {
    await finish(job.id, { status: "skipped", skipped_reason: reason, provider: "none" });
    summary.skipped += 1;
  };
  const defer = async (job: Job, until: Date) => {
    await finish(job.id, { status: "queued", next_attempt_at: until.toISOString() });
    summary.deferred += 1;
  };

  for (const job of jobs) {
    // Secret-bearing messages cannot be rebuilt: if one is still queued, it is not sent late.
    if (!INTENT_KINDS.includes(job.kind as IntentKind)) {
      await finish(job.id, { status: "unconfirmed", last_error: "cannot_rebuild_secret_message" });
      summary.unconfirmed += 1;
      continue;
    }
    const kind = job.kind as IntentKind;
    const payload = job.payload ?? {};

    if (!channelEnabled(settings, job.channel)) {
      await skip(job, "channel_disabled");
      continue;
    }
    if (!kindAllowed(settings, kind, (payload.assessment_type as string | undefined) ?? null)) {
      await skip(job, "notification_type_disabled");
      continue;
    }
    const isMarks = kind === "marks_published" || kind === "marks_corrected";
    if (isMarks) {
      const consent = job.guardian_id
        ? await db
            .from("guardian_notification_prefs")
            .select("consented")
            .eq("guardian_id", job.guardian_id)
            .eq("channel", job.channel)
            .maybeSingle()
        : null;
      if (!consent?.data?.consented) {
        await skip(job, "no_consent");
        continue;
      }
      const resultId = typeof payload.result_id === "string" ? payload.result_id : null;
      if (resultId) {
        const result = await db
          .from("results")
          .select("is_published")
          .eq("id", resultId)
          .maybeSingle();
        if (!result.data?.is_published) {
          await skip(job, "no_longer_published");
          continue;
        }
      }
      const quiet = quietUntil(settings, now());
      if (quiet) {
        await defer(job, quiet);
        continue;
      }
    }

    // Rate limit per channel: too many in the last minute pushes this job back a minute.
    const perMinute = options.ratePerMinute ?? 30;
    const since = new Date(now().getTime() - 60_000).toISOString();
    const recent = await db
      .from("notification_outbox")
      .select("id", { count: "exact", head: true })
      .eq("channel", job.channel)
      .gte("sent_at", since);
    if ((recent.count ?? 0) >= perMinute) {
      await defer(job, new Date(now().getTime() + 60_000));
      continue;
    }

    // Render at dispatch: fresh link, text in memory only.
    if (!job.student_id || !job.guardian_id) {
      await skip(job, "no_recipient");
      continue;
    }
    const link = await createReportLink({
      studentId: job.student_id,
      guardianId: job.guardian_id,
      createdBy: job.created_by,
    });
    if (!link.ok) {
      await finish(job.id, {
        status: "failed",
        attempts: job.attempts + 1,
        last_error: "could_not_create_report_link",
      });
      summary.failed += 1;
      continue;
    }
    const profile = await db
      .from("profiles")
      .select("full_name")
      .eq("id", job.student_id)
      .maybeSingle();
    const firstName = (
      ((profile.data?.full_name as string | undefined) ?? "").split(/\s+/)[0] ?? ""
    ).slice(0, 40);
    const rendered = renderIntent(kind, {
      language: settings.default_language,
      link: link.url,
      firstName,
    });

    const adapter = (options.adapterFor ?? resolveAdapter)(job.channel);
    const outcome: SendResult | "timeout" = await timeout(
      adapter({
        channel: job.channel,
        to: job.to_address,
        template: job.template,
        body: rendered.body,
        params: rendered.params,
        language: settings.default_language,
        idempotencyKey: job.id,
      }),
      options.sendTimeoutMs ?? 15_000,
    );
    const attempts = job.attempts + 1;

    if (outcome === "timeout" || outcome.status === "ambiguous") {
      await finish(job.id, {
        status: "unconfirmed",
        attempts,
        last_error: outcome === "timeout" ? "timeout_waiting_for_provider" : outcome.error,
        provider: outcome === "timeout" ? null : outcome.provider,
      });
      summary.unconfirmed += 1;
    } else if (outcome.status === "sent") {
      await finish(job.id, {
        status: "sent",
        attempts,
        provider: outcome.provider,
        provider_message_id: outcome.providerMessageId,
        sent_at: now().toISOString(),
        last_error: null,
      });
      summary.sent += 1;
    } else if (outcome.status === "skipped") {
      await finish(job.id, {
        status: "skipped",
        attempts,
        provider: outcome.provider,
        skipped_reason: outcome.reason,
      });
      summary.skipped += 1;
    } else {
      const decision = decideRetry({
        retryable: outcome.retryable,
        attemptsAfter: attempts,
        maxAttempts: job.max_attempts,
      });
      if (decision.action === "retry") {
        await finish(job.id, {
          status: "queued",
          attempts,
          provider: outcome.provider,
          last_error: outcome.error.slice(0, 300),
          next_attempt_at: new Date(now().getTime() + decision.afterMinutes * 60_000).toISOString(),
        });
        summary.retried += 1;
      } else {
        await finish(job.id, {
          status: "failed",
          attempts,
          provider: outcome.provider,
          last_error: `${outcome.error.slice(0, 280)} (${decision.reason})`,
        });
        summary.failed += 1;
      }
    }
  }
  return summary;
}

/**
 * Staff resend: a NEW job that repeats a failed, unconfirmed, expired or skipped one (never a sent
 * one). A skipped job for lack of consent stays skipped: consent must be recorded first.
 * Pressing twice within the same minute does not queue twice.
 */
export async function resendNotification(
  id: string,
  staffId: string,
  now: Date = new Date(),
): Promise<{ ok: true; id: string } | { ok: false; error: "not_found" | "not_resendable" }> {
  const db = createAdminClient();
  const { data } = await db
    .from("notification_outbox")
    .select(
      "id, kind, status, skipped_reason, student_id, guardian_id, channel, to_address, payload",
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return { ok: false, error: "not_found" };
  const resendable =
    ["failed", "unconfirmed", "expired"].includes(data.status as string) ||
    (data.status === "skipped" && data.skipped_reason !== "no_consent");
  if (!resendable || !INTENT_KINDS.includes(data.kind as IntentKind)) {
    return { ok: false, error: "not_resendable" };
  }
  const { queueIntent } = await import("./outbox");
  const queued = await queueIntent({
    kind: data.kind as IntentKind,
    studentId: data.student_id as string,
    guardianId: data.guardian_id as string | null,
    channel: data.channel as Channel,
    to: data.to_address as string,
    payload: (data.payload ?? {}) as Record<string, string | number>,
    idempotencyKey: `resend:${id}:${Math.floor(now.getTime() / 60_000)}`,
    createdBy: staffId,
    resendOf: id,
  });
  return { ok: true, id: queued.id };
}
