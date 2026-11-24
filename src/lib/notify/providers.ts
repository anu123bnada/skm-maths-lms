import { liveAdapter, liveConfigured, type LiveProvider } from "./live-adapters";

/**
 * Provider-independent messaging. Each channel has an adapter; which adapter runs is decided by
 * configuration, and the default NEVER pretends a message was sent.
 *
 *   NOTIFY_MODE=mock   development and staging: messages are rendered and recorded, nothing leaves
 *                      the server. Delivery is reported as sent by provider "mock" (shown as TEST).
 *   NOTIFY_LIVE=1      the explicit switch for real delivery. Without it, provider credentials alone
 *                      change nothing. With it, a channel is live only if ALL of its credentials
 *                      exist; otherwise that channel stays NOT CONFIGURED.
 *   (unset)            production today: no provider is configured, so every message is SKIPPED
 *                      with reason "provider_not_configured". It is never reported as sent.
 *
 * Live adapters (see ./live-adapters.ts and docs/notifications.md) are written from each provider's
 * public API documentation and have NOT been exercised against the real services: no accounts,
 * approved WhatsApp templates or sender IDs exist yet.
 */
export type Channel = "sms" | "whatsapp" | "email";

export type OutgoingMessage = {
  channel: Channel;
  to: string;
  template: string;
  /** Plain text, already rendered. May contain a link or code: it is NEVER stored by the queue. */
  body: string;
  /** Message language, used to pick the approved WhatsApp template. */
  language?: "si" | "en";
  /** Ordered values for a WhatsApp template's placeholders (for example the report link). */
  params?: string[];
  /** Stable per message (the outbox row id): providers that support it deduplicate on it. */
  idempotencyKey?: string;
};

export type SendResult =
  | { status: "sent"; provider: string; providerMessageId: string }
  | { status: "skipped"; provider: string; reason: string }
  | { status: "failed"; provider: string; error: string; retryable: boolean }
  /**
   * The provider may or may not have accepted the message (timeout, dropped connection after the
   * request was sent). The queue never retries these automatically: staff resend deliberately.
   */
  | { status: "ambiguous"; provider: string; error: string };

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

type Env = Record<string, string | undefined>;

export function resolveAdapter(channel: Channel, env: Env = process.env): Adapter {
  if (env.NOTIFY_MODE === "mock") return mockAdapter;
  if (env.NOTIFY_LIVE === "1" && liveConfigured(channel, env)) {
    return (message) => liveAdapter(channel, env)(message);
  }
  return notConfigured;
}

/** For the settings screen: what each channel would do right now. Never includes a secret. */
export type ChannelStatus = {
  channel: Channel;
  provider: LiveProvider | "mock" | "none";
  state: "not_configured" | "test" | "live" | "credentials_present_not_enabled";
};

export function channelStatuses(env: Env = process.env): ChannelStatus[] {
  const provider: Record<Channel, LiveProvider> = {
    sms: "notifylk",
    whatsapp: "whatsapp_cloud",
    email: "resend",
  };
  return (["sms", "whatsapp", "email"] as const).map((channel) => {
    if (env.NOTIFY_MODE === "mock") return { channel, provider: "mock", state: "test" };
    const configured = liveConfigured(channel, env);
    if (configured && env.NOTIFY_LIVE === "1") {
      return { channel, provider: provider[channel], state: "live" };
    }
    if (configured) {
      return { channel, provider: provider[channel], state: "credentials_present_not_enabled" };
    }
    return { channel, provider: "none", state: "not_configured" };
  });
}

/** Retry schedule for temporary failures: 1, 2, 4, 8 minutes, then give up. */
export const MAX_ATTEMPTS = 5;

export function backoffMinutes(attemptsSoFar: number): number {
  return 2 ** Math.max(0, attemptsSoFar - 1);
}
