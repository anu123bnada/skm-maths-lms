/**
 * Pure rules the notification worker applies before a message is sent: which settings allow it,
 * whether it is quiet hours (Sri Lanka time), and the retry schedule. No I/O, fully unit-tested.
 */
export type NotificationSettings = {
  sms_enabled: boolean;
  whatsapp_enabled: boolean;
  email_enabled: boolean;
  notify_daily: boolean;
  notify_weekly: boolean;
  notify_monthly: boolean;
  notify_term: boolean;
  notify_corrections: boolean;
  default_language: "si" | "en";
  quiet_hours_enabled: boolean;
  quiet_start: string; // "21:00:00"
  quiet_end: string; // "07:00:00"
};

export const DEFAULT_SETTINGS: NotificationSettings = {
  sms_enabled: true,
  whatsapp_enabled: true,
  email_enabled: true,
  notify_daily: true,
  notify_weekly: true,
  notify_monthly: true,
  notify_term: true,
  notify_corrections: true,
  default_language: "si",
  quiet_hours_enabled: false,
  quiet_start: "21:00:00",
  quiet_end: "07:00:00",
};

const COLOMBO_OFFSET_MINUTES = 330; // UTC+05:30, no daylight saving

const minutesOf = (time: string): number => {
  const [h = "0", m = "0"] = time.split(":");
  return Number(h) * 60 + Number(m);
};

/** Minutes since midnight in Sri Lanka for a UTC instant. */
export function colomboMinutes(now: Date): number {
  return (
    (((now.getUTCHours() * 60 + now.getUTCMinutes() + COLOMBO_OFFSET_MINUTES) % 1440) + 1440) % 1440
  );
}

/** If now is inside quiet hours, the instant they end; otherwise null. Handles windows over midnight. */
export function quietUntil(settings: NotificationSettings, now: Date): Date | null {
  if (!settings.quiet_hours_enabled) return null;
  const start = minutesOf(settings.quiet_start);
  const end = minutesOf(settings.quiet_end);
  if (start === end) return null;
  const current = colomboMinutes(now);
  const inside =
    start < end ? current >= start && current < end : current >= start || current < end;
  if (!inside) return null;
  const wait = (end - current + 1440) % 1440 || 1440;
  const until = new Date(now.getTime() + wait * 60_000);
  until.setUTCSeconds(0, 0);
  return until;
}

export function channelEnabled(s: NotificationSettings, channel: "sms" | "whatsapp" | "email") {
  return s[`${channel}_enabled` as const];
}

/** Whether this kind of message is switched on. `assessmentType` comes from the job's payload. */
export function kindAllowed(
  s: NotificationSettings,
  kind: string,
  assessmentType: string | null | undefined,
): boolean {
  if (kind === "marks_corrected") return s.notify_corrections;
  if (kind !== "marks_published") return true; // report links, tests: not governed by paper toggles
  switch (assessmentType) {
    case "daily":
      return s.notify_daily;
    case "weekly":
      return s.notify_weekly;
    case "monthly":
      return s.notify_monthly;
    case "term":
      return s.notify_term;
    default:
      return true; // "custom" papers follow the monthly switch's sibling: always allowed
  }
}

/** Exponential backoff in minutes (1, 2, 4, 8, …) capped at one hour. */
export function backoffMinutes(attemptsSoFar: number): number {
  return Math.min(60, 2 ** Math.max(0, attemptsSoFar - 1));
}

export type RetryDecision =
  | { action: "retry"; afterMinutes: number }
  | { action: "fail"; reason: "permanent" | "max_attempts" };

export function decideRetry(input: {
  retryable: boolean;
  attemptsAfter: number;
  maxAttempts: number;
}): RetryDecision {
  if (!input.retryable) return { action: "fail", reason: "permanent" };
  if (input.attemptsAfter >= input.maxAttempts) return { action: "fail", reason: "max_attempts" };
  return { action: "retry", afterMinutes: backoffMinutes(input.attemptsAfter) };
}
