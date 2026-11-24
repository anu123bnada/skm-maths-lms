import type { Adapter, Channel, OutgoingMessage, SendResult } from "./providers";

/**
 * Live delivery adapters behind the provider-independent `Adapter` interface:
 *
 *   sms       Notify.lk (a Sri Lanka SMS gateway)           NOTIFYLK_USER_ID, NOTIFYLK_API_KEY, NOTIFYLK_SENDER_ID
 *   whatsapp  WhatsApp Business Cloud API (Meta)            WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID
 *   email     Resend (transactional email)                  RESEND_API_KEY, EMAIL_FROM
 *
 * They are written from the providers' public documentation. NONE has been run against the real
 * service (no accounts, sender IDs or approved WhatsApp templates exist yet), and nothing here
 * reaches the network unless NOTIFY_LIVE=1 AND every credential of that channel is present.
 *
 * Failure policy (so a message is neither lost silently nor sent twice):
 *   - the provider refuses the request (4xx other than 429): permanent failure;
 *   - 429 and network errors BEFORE the request is sent: temporary failure, retried with backoff;
 *   - a timeout or dropped connection AFTER the request was sent, or a 5xx reply: "ambiguous" for
 *     providers without idempotency keys (never retried automatically), temporary for Resend, which
 *     deduplicates on the Idempotency-Key header.
 */
export type LiveProvider = "notifylk" | "whatsapp_cloud" | "resend";

type Env = Record<string, string | undefined>;

const REQUIRED: Record<Channel, string[]> = {
  sms: ["NOTIFYLK_USER_ID", "NOTIFYLK_API_KEY", "NOTIFYLK_SENDER_ID"],
  whatsapp: ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
  email: ["RESEND_API_KEY", "EMAIL_FROM"],
};

export function liveConfigured(channel: Channel, env: Env): boolean {
  return REQUIRED[channel].every((name) => (env[name] ?? "").trim() !== "");
}

export const REQUIRED_ENV = REQUIRED;
export const SEND_TIMEOUT_MS = 10_000;

/** Sri Lankan numbers to international form without "+": 0771234567 → 94771234567. */
export function toInternational(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("94") && digits.length === 11) return digits;
  if (digits.startsWith("0") && digits.length === 10) return `94${digits.slice(1)}`;
  if (digits.length === 9) return `94${digits}`;
  return digits;
}

type Fetch = typeof fetch;

async function call(
  fetcher: Fetch,
  url: string,
  init: RequestInit,
): Promise<{ kind: "response"; response: Response } | { kind: "timeout" } | { kind: "network" }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const response = await fetcher(url, { ...init, signal: controller.signal });
    return { kind: "response", response };
  } catch (error) {
    if ((error as { name?: string }).name === "AbortError") return { kind: "timeout" };
    return { kind: "network" };
  } finally {
    clearTimeout(timer);
  }
}

function fromTransport(
  provider: string,
  outcome: { kind: "timeout" } | { kind: "network" },
  idempotent: boolean,
): SendResult {
  if (outcome.kind === "timeout") {
    return idempotent
      ? { status: "failed", provider, error: "timeout", retryable: true }
      : { status: "ambiguous", provider, error: "timeout_after_request_sent" };
  }
  // The request may never have left this server: safe to retry.
  return { status: "failed", provider, error: "network_error", retryable: true };
}

function fromStatus(provider: string, status: number, idempotent: boolean): SendResult | null {
  if (status === 429) return { status: "failed", provider, error: "rate_limited", retryable: true };
  if (status >= 500) {
    return idempotent
      ? { status: "failed", provider, error: `http_${status}`, retryable: true }
      : { status: "ambiguous", provider, error: `http_${status}` };
  }
  if (status >= 400)
    return { status: "failed", provider, error: `http_${status}`, retryable: false };
  return null;
}

export function notifyLkAdapter(env: Env, fetcher: Fetch = fetch): Adapter {
  return async (message) => {
    const params = new URLSearchParams({
      user_id: env.NOTIFYLK_USER_ID!,
      api_key: env.NOTIFYLK_API_KEY!,
      sender_id: env.NOTIFYLK_SENDER_ID!,
      to: toInternational(message.to),
      message: message.body,
    });
    const outcome = await call(fetcher, "https://app.notify.lk/api/v1/send", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    if (outcome.kind !== "response") return fromTransport("notifylk", outcome, false);
    const refused = fromStatus("notifylk", outcome.response.status, false);
    if (refused) return refused;
    const json = (await outcome.response.json().catch(() => null)) as {
      status?: string;
      data?: unknown;
    } | null;
    if (json?.status !== "success") {
      // 2xx but not a success: the gateway rejected the request (credentials, sender, balance).
      return {
        status: "failed",
        provider: "notifylk",
        error: "rejected_by_gateway",
        retryable: false,
      };
    }
    return {
      status: "sent",
      provider: "notifylk",
      providerMessageId: typeof json.data === "string" ? json.data : "accepted",
    };
  };
}

/** Approved WhatsApp template names follow this convention: skm_<template>_<language>. */
export function whatsappTemplateName(template: string, language: "si" | "en"): string {
  return `skm_${template}_${language}`;
}

export function whatsappAdapter(env: Env, fetcher: Fetch = fetch): Adapter {
  return async (message: OutgoingMessage) => {
    const language = message.language ?? "si";
    const outcome = await call(
      fetcher,
      `https://graph.facebook.com/v21.0/${encodeURIComponent(env.WHATSAPP_PHONE_NUMBER_ID!)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: toInternational(message.to),
          type: "template",
          template: {
            name: whatsappTemplateName(message.template, language),
            language: { code: language },
            components: [
              {
                type: "body",
                parameters: (message.params ?? []).map((text) => ({ type: "text", text })),
              },
            ],
          },
        }),
      },
    );
    if (outcome.kind !== "response") return fromTransport("whatsapp_cloud", outcome, false);
    const refused = fromStatus("whatsapp_cloud", outcome.response.status, false);
    if (refused) return refused;
    const json = (await outcome.response.json().catch(() => null)) as {
      messages?: { id?: string }[];
    } | null;
    const id = json?.messages?.[0]?.id;
    if (!id) {
      return {
        status: "ambiguous",
        provider: "whatsapp_cloud",
        error: "accepted_without_message_id",
      };
    }
    return { status: "sent", provider: "whatsapp_cloud", providerMessageId: id };
  };
}

export function resendAdapter(env: Env, fetcher: Fetch = fetch): Adapter {
  return async (message) => {
    const [first, ...rest] = message.body.split("\n");
    const outcome = await call(fetcher, "https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        // Resend deduplicates on this header, so a retry after an uncertain reply cannot double-send.
        ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [message.to],
        subject: (first ?? "").slice(0, 120) || "Supun Karunarathne Mathematics",
        text: [first, ...rest].join("\n"),
      }),
    });
    const idempotent = Boolean(message.idempotencyKey);
    if (outcome.kind !== "response") return fromTransport("resend", outcome, idempotent);
    const refused = fromStatus("resend", outcome.response.status, idempotent);
    if (refused) return refused;
    const json = (await outcome.response.json().catch(() => null)) as { id?: string } | null;
    if (!json?.id) {
      return { status: "ambiguous", provider: "resend", error: "accepted_without_message_id" };
    }
    return { status: "sent", provider: "resend", providerMessageId: json.id };
  };
}

export function liveAdapter(channel: Channel, env: Env, fetcher?: Fetch): Adapter {
  if (channel === "sms") return notifyLkAdapter(env, fetcher);
  if (channel === "whatsapp") return whatsappAdapter(env, fetcher);
  return resendAdapter(env, fetcher);
}
