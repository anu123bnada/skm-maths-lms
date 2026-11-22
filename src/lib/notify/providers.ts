/**
 * Provider-independent messaging. Each channel has an adapter; which adapter runs is decided by
 * configuration, and the default NEVER pretends a message was sent.
 *
 *   NOTIFY_MODE=mock   development and staging: messages are rendered and recorded, nothing leaves
 *                      the server. Delivery is reported as sent by provider "mock".
 *   (unset)            production today: no provider is configured, so every message is SKIPPED
 *                      with reason "provider_not_configured". It is never reported as sent.
 *
 * Live adapters (WhatsApp Business Platform, an SMS gateway, a transactional email service) are
 * intentionally not implemented until the owner has chosen providers, created accounts and had
 * WhatsApp templates approved. See docs/design-student-identity-and-paper-marks.md section 5.
 */
export type Channel = "sms" | "whatsapp" | "email";

export type OutgoingMessage = {
  channel: Channel;
  to: string;
  template: string;
  /** Plain text, already rendered. May contain a link or code: it is NEVER stored by the queue. */
  body: string;
};

export type SendResult =
  | { status: "sent"; provider: string; providerMessageId: string }
  | { status: "skipped"; provider: string; reason: string }
  | { status: "failed"; provider: string; error: string; retryable: boolean };

export type Adapter = (message: OutgoingMessage) => Promise<SendResult>;

/** What the mock adapter has "sent" in this process. Tests and the staging script read it. */
export const mockOutbox: OutgoingMessage[] = [];

const mockAdapter: Adapter = async (message) => {
  mockOutbox.push(message);
  // Mock mode exists only on development and staging, where every recipient is synthetic. The
  // message is printed so a tester can read the one-time code; this never runs without
  // NOTIFY_MODE=mock, and production leaves that variable unset.
  console.info("[notify:mock]", message.channel, message.to, message.body.split("\n").join(" | "));
  return { status: "sent", provider: "mock", providerMessageId: `mock-${mockOutbox.length}` };
};

const notConfigured: Adapter = async () => ({
  status: "skipped",
  provider: "none",
  reason: "provider_not_configured",
});

export function resolveAdapter(
  _channel: Channel,
  env: Record<string, string | undefined> = process.env,
): Adapter {
  if (env.NOTIFY_MODE === "mock") return mockAdapter;
  // Live providers plug in here, per channel, once configured and approved.
  return notConfigured;
}

/** Retry schedule for temporary failures: 1, 2, 4, 8 minutes, then give up. */
export const MAX_ATTEMPTS = 5;

export function backoffMinutes(attemptsSoFar: number): number {
  return 2 ** Math.max(0, attemptsSoFar - 1);
}
