import { createHmac } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import {
  notifyLkAdapter,
  resendAdapter,
  toInternational,
  whatsappAdapter,
  whatsappTemplateName,
} from "./live-adapters";
import {
  DEFAULT_SETTINGS,
  backoffMinutes,
  decideRetry,
  kindAllowed,
  quietUntil,
  type NotificationSettings,
} from "./policy";
import { channelStatuses, resolveAdapter, type OutgoingMessage } from "./providers";
import { approvalTexts, renderIntent } from "./templates";
import {
  parseGenericUpdate,
  parseMetaUpdates,
  parseResendUpdate,
  verifyHexSignature,
  verifyMetaSignature,
  verifySvixSignature,
} from "./webhooks";

const message: OutgoingMessage = {
  channel: "sms",
  to: "0771234567",
  template: "marks_published",
  body: "hello",
  language: "si",
  params: ["Nimal", "https://x/report/abc"],
  idempotencyKey: "job-1",
};

const settings = (over: Partial<NotificationSettings> = {}): NotificationSettings => ({
  ...DEFAULT_SETTINGS,
  ...over,
});

describe("policy", () => {
  it("backs off exponentially and caps at an hour", () => {
    expect([1, 2, 3, 4, 5].map(backoffMinutes)).toEqual([1, 2, 4, 8, 16]);
    expect(backoffMinutes(20)).toBe(60);
  });

  it("retries temporary failures until the maximum, never permanent ones", () => {
    expect(decideRetry({ retryable: true, attemptsAfter: 1, maxAttempts: 5 })).toEqual({
      action: "retry",
      afterMinutes: 1,
    });
    expect(decideRetry({ retryable: true, attemptsAfter: 5, maxAttempts: 5 })).toEqual({
      action: "fail",
      reason: "max_attempts",
    });
    expect(decideRetry({ retryable: false, attemptsAfter: 1, maxAttempts: 5 })).toEqual({
      action: "fail",
      reason: "permanent",
    });
  });

  it("knows quiet hours in Sri Lanka time, including a window over midnight", () => {
    const s = settings({
      quiet_hours_enabled: true,
      quiet_start: "21:00:00",
      quiet_end: "07:00:00",
    });
    // 22:00 Colombo = 16:30 UTC → quiet until 07:00 Colombo = 01:30 UTC next day
    expect(quietUntil(s, new Date("2026-11-24T16:30:00Z"))?.toISOString()).toBe(
      "2026-11-25T01:30:00.000Z",
    );
    // 03:00 Colombo = 21:30 UTC previous day → quiet until 07:00 Colombo = 01:30 UTC
    expect(quietUntil(s, new Date("2026-11-24T21:30:00Z"))?.toISOString()).toBe(
      "2026-11-25T01:30:00.000Z",
    );
    // 12:00 Colombo = 06:30 UTC → not quiet
    expect(quietUntil(s, new Date("2026-11-24T06:30:00Z"))).toBeNull();
    expect(quietUntil(settings(), new Date("2026-11-24T16:30:00Z"))).toBeNull();
  });

  it("applies the per-type switches", () => {
    const s = settings({ notify_daily: false, notify_corrections: false });
    expect(kindAllowed(s, "marks_published", "daily")).toBe(false);
    expect(kindAllowed(s, "marks_published", "weekly")).toBe(true);
    expect(kindAllowed(s, "marks_corrected", "weekly")).toBe(false);
    expect(kindAllowed(s, "report_link", null)).toBe(true);
  });
});

describe("templates", () => {
  it("never contains a mark and uses the chosen language only", () => {
    const si = renderIntent("marks_published", { language: "si", link: "L", firstName: "Nimal" });
    const en = renderIntent("marks_corrected", { language: "en", link: "L", firstName: "" });
    expect(si.body).toContain("ප්‍රතිඵල");
    expect(si.body).not.toMatch(/results have been/i);
    expect(en.body).toContain("was corrected");
    expect(`${si.body}${en.body}`).not.toMatch(/\d+\s*\/\s*\d+/);
    expect(si.params).toEqual(["Nimal", "L"]);
  });

  it("lists every WhatsApp template for approval in both languages", () => {
    const names = approvalTexts().map((t) => t.name);
    expect(names).toContain("skm_marks_published_si");
    expect(names).toContain("skm_report_link_en");
    expect(whatsappTemplateName("marks_corrected", "si")).toBe("skm_marks_corrected_si");
  });
});

describe("provider selection and status", () => {
  it("is NOT CONFIGURED by default, and credentials alone never switch live delivery on", async () => {
    expect(channelStatuses({}).every((c) => c.state === "not_configured")).toBe(true);
    const creds = {
      NOTIFYLK_USER_ID: "1",
      NOTIFYLK_API_KEY: "k",
      NOTIFYLK_SENDER_ID: "s",
    };
    expect(channelStatuses(creds).find((c) => c.channel === "sms")?.state).toBe(
      "credentials_present_not_enabled",
    );
    const result = await resolveAdapter("sms", creds)(message);
    expect(result).toMatchObject({ status: "skipped", reason: "provider_not_configured" });
    expect(
      channelStatuses({ ...creds, NOTIFY_LIVE: "1" }).find((c) => c.channel === "sms")?.state,
    ).toBe("live");
    // live requires EVERY credential of the channel
    expect(
      channelStatuses({ NOTIFY_LIVE: "1", NOTIFYLK_USER_ID: "1" }).find((c) => c.channel === "sms")
        ?.state,
    ).toBe("not_configured");
    expect(channelStatuses({ NOTIFY_MODE: "mock" }).every((c) => c.state === "test")).toBe(true);
  });
});

describe("live adapters (fake network)", () => {
  const env = {
    NOTIFYLK_USER_ID: "u",
    NOTIFYLK_API_KEY: "k",
    NOTIFYLK_SENDER_ID: "s",
    WHATSAPP_ACCESS_TOKEN: "t",
    WHATSAPP_PHONE_NUMBER_ID: "p",
    RESEND_API_KEY: "r",
    EMAIL_FROM: "a@b.test",
  };
  const reply = (status: number, body: unknown = {}) =>
    vi.fn(
      async (_u: unknown, _i?: RequestInit) => new Response(JSON.stringify(body), { status }),
    ) as unknown as typeof fetch;

  it("normalises Sri Lankan numbers", () => {
    expect(toInternational("0771234567")).toBe("94771234567");
    expect(toInternational("+94 77 123 4567")).toBe("94771234567");
    expect(toInternational("771234567")).toBe("94771234567");
  });

  it("sms: success, gateway rejection, rate limit, server error and refusal", async () => {
    expect(
      await notifyLkAdapter(env, reply(200, { status: "success", data: "id-1" }))(message),
    ).toEqual({ status: "sent", provider: "notifylk", providerMessageId: "id-1" });
    expect(await notifyLkAdapter(env, reply(200, { status: "error" }))(message)).toMatchObject({
      status: "failed",
      retryable: false,
    });
    expect(await notifyLkAdapter(env, reply(429))(message)).toMatchObject({
      status: "failed",
      retryable: true,
    });
    // a 5xx may or may not have queued the SMS: ambiguous, not retried automatically
    expect(await notifyLkAdapter(env, reply(502))(message)).toMatchObject({ status: "ambiguous" });
    expect(await notifyLkAdapter(env, reply(401))(message)).toMatchObject({
      status: "failed",
      retryable: false,
    });
  });

  it("sms: a network error before sending is retryable; the request carries the number and no secret in the body of results", async () => {
    const down = vi.fn(async (_u: unknown, _i?: RequestInit) => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;
    expect(await notifyLkAdapter(env, down)(message)).toMatchObject({
      status: "failed",
      retryable: true,
    });
    const spy = vi.fn(
      async (_u: unknown, _i?: RequestInit) =>
        new Response(JSON.stringify({ status: "success" }), { status: 200 }),
    );
    await notifyLkAdapter(env, spy as unknown as typeof fetch)(message);
    const init = spy.mock.calls[0]![1] as RequestInit;
    expect(String(init.body)).toContain("to=94771234567");
  });

  it("whatsapp: sends an approved template with the language and placeholders", async () => {
    const spy = vi.fn(
      async (_u: unknown, _i?: RequestInit) =>
        new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }), { status: 200 }),
    );
    const result = await whatsappAdapter(
      env,
      spy as unknown as typeof fetch,
    )({
      ...message,
      channel: "whatsapp",
    });
    expect(result).toEqual({
      status: "sent",
      provider: "whatsapp_cloud",
      providerMessageId: "wamid.1",
    });
    const body = JSON.parse(String((spy.mock.calls[0]![1] as RequestInit).body));
    expect(body.template.name).toBe("skm_marks_published_si");
    expect(body.template.language.code).toBe("si");
    expect(body.template.components[0].parameters.map((p: { text: string }) => p.text)).toEqual([
      "Nimal",
      "https://x/report/abc",
    ]);
    expect(
      await whatsappAdapter(env, reply(200, {}))({ ...message, channel: "whatsapp" }),
    ).toMatchObject({
      status: "ambiguous",
    });
  });

  it("email: uses an idempotency key so a retry is safe, and treats 5xx as retryable", async () => {
    const spy = vi.fn(
      async (_u: unknown, _i?: RequestInit) =>
        new Response(JSON.stringify({ id: "em_1" }), { status: 200 }),
    );
    const ok = await resendAdapter(
      env,
      spy as unknown as typeof fetch,
    )({ ...message, channel: "email" });
    expect(ok).toEqual({ status: "sent", provider: "resend", providerMessageId: "em_1" });
    expect((spy.mock.calls[0]![1] as RequestInit).headers).toMatchObject({
      "Idempotency-Key": "job-1",
    });
    expect(await resendAdapter(env, reply(503))({ ...message, channel: "email" })).toMatchObject({
      status: "failed",
      retryable: true,
    });
  });

  it("a timeout after the request was sent is ambiguous for sms, retryable for idempotent email", async () => {
    vi.useFakeTimers();
    const hang = vi.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const e = new Error("aborted");
            e.name = "AbortError";
            reject(e);
          });
        }),
    ) as unknown as typeof fetch;
    const sms = notifyLkAdapter(env, hang)(message);
    const mail = resendAdapter(env, hang)({ ...message, channel: "email" });
    await vi.advanceTimersByTimeAsync(11_000);
    expect(await sms).toMatchObject({ status: "ambiguous" });
    expect(await mail).toMatchObject({ status: "failed", retryable: true });
    vi.useRealTimers();
  });
});

describe("webhook verification", () => {
  it("meta: accepts the right signature only", () => {
    const body = JSON.stringify({ entry: [] });
    const good = `sha256=${createHmac("sha256", "app-secret").update(body).digest("hex")}`;
    expect(verifyMetaSignature(body, good, "app-secret")).toBe(true);
    expect(verifyMetaSignature(body + " ", good, "app-secret")).toBe(false);
    expect(verifyMetaSignature(body, good, "other")).toBe(false);
    expect(verifyMetaSignature(body, null, "app-secret")).toBe(false);
    expect(verifyMetaSignature(body, good, "")).toBe(false);
  });

  it("svix (resend): checks the signature and rejects stale or replayed timestamps", () => {
    const secret = `whsec_${Buffer.from("topsecret").toString("base64")}`;
    const body = "{}";
    const now = new Date("2026-11-24T10:00:00Z");
    const ts = String(Math.floor(now.getTime() / 1000));
    const sig = createHmac("sha256", Buffer.from("topsecret"))
      .update(`id1.${ts}.${body}`)
      .digest("base64");
    const headers = { id: "id1", timestamp: ts, signature: `v1,${sig}` };
    expect(verifySvixSignature(body, headers, secret, now)).toBe(true);
    expect(verifySvixSignature(body, { ...headers, signature: "v1,AAAA" }, secret, now)).toBe(
      false,
    );
    expect(verifySvixSignature(body, headers, secret, new Date(now.getTime() + 3_600_000))).toBe(
      false,
    );
    expect(verifySvixSignature(body, { ...headers, id: null }, secret, now)).toBe(false);
  });

  it("generic sms callback: hex hmac", () => {
    const body = '{"message_id":"m1","status":"delivered"}';
    const sig = createHmac("sha256", "s").update(body).digest("hex");
    expect(verifyHexSignature(body, sig, "s")).toBe(true);
    expect(verifyHexSignature(body, sig, "x")).toBe(false);
  });

  it("parses delivery updates and ignores everything else", () => {
    expect(
      parseMetaUpdates({
        entry: [
          {
            changes: [
              {
                value: {
                  statuses: [
                    { id: "w1", status: "delivered" },
                    { id: "w2", status: "failed", errors: [{ code: 131026 }] },
                    { id: "w3", status: "sent" },
                  ],
                },
              },
            ],
          },
        ],
      }),
    ).toEqual([
      { providerMessageId: "w1", status: "delivered" },
      { providerMessageId: "w2", status: "failed", error: "whatsapp_131026" },
    ]);
    expect(parseMetaUpdates("junk")).toEqual([]);
    expect(parseResendUpdate({ type: "email.delivered", data: { email_id: "e1" } })).toEqual({
      providerMessageId: "e1",
      status: "delivered",
    });
    expect(parseResendUpdate({ type: "email.opened", data: { email_id: "e1" } })).toBeNull();
    expect(parseGenericUpdate({ message_id: "m", status: "failed" })).toMatchObject({
      status: "failed",
    });
  });
});
