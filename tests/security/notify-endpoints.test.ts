import { createHmac } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const updates: unknown[] = [];
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      update: (v: unknown) => {
        updates.push(v);
        return { eq: () => ({ in: async () => ({}) }) };
      },
    }),
    rpc: async () => ({ data: [], error: null }),
  }),
}));

import { GET as cron } from "../../src/app/api/cron/notifications/route";
import {
  GET as webhookGet,
  POST as webhookPost,
} from "../../src/app/api/webhooks/notify/[provider]/route";

const call = (provider: string) => ({ params: Promise.resolve({ provider }) });
const post = (provider: string, body: string, headers: Record<string, string> = {}) =>
  webhookPost(
    new Request(`http://x/api/webhooks/notify/${provider}`, { method: "POST", body, headers }),
    call(provider),
  );

afterEach(() => {
  vi.unstubAllEnvs();
  updates.length = 0;
});

describe("worker endpoint authentication", () => {
  it("answers 404 without a configured secret, with a short secret, and with a wrong bearer token", async () => {
    const req = (token?: string) =>
      new Request("http://x/api/cron/notifications", {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
    expect((await cron(req())).status).toBe(404);
    vi.stubEnv("CRON_SECRET", "short");
    expect((await cron(req("short"))).status).toBe(404);
    vi.stubEnv("CRON_SECRET", "a-long-enough-secret-value-123");
    expect((await cron(req())).status).toBe(404);
    expect((await cron(req("a-long-enough-secret-value-124"))).status).toBe(404);
    expect((await cron(req("a-long-enough-secret-value-123"))).status).toBe(200);
  });
});

describe("delivery webhooks", () => {
  it("reject every provider without a valid signature and change nothing", async () => {
    vi.stubEnv("WHATSAPP_APP_SECRET", "wa-secret");
    vi.stubEnv("RESEND_WEBHOOK_SECRET", "whsec_" + Buffer.from("k").toString("base64"));
    vi.stubEnv("SMS_WEBHOOK_SECRET", "sms-secret");
    const body = JSON.stringify({ message_id: "m1", status: "delivered" });
    for (const provider of ["whatsapp", "email", "sms"]) {
      expect((await post(provider, body)).status).toBe(401);
      expect(
        (await post(provider, body, { "x-signature": "00", "x-hub-signature-256": "sha256=00" }))
          .status,
      ).toBe(401);
    }
    expect(updates).toEqual([]);
  });

  it("accept a correctly signed callback, and refuse a missing server secret", async () => {
    const body = JSON.stringify({ message_id: "m1", status: "delivered" });
    // no secret configured: even a "valid looking" signature cannot verify
    expect(
      (
        await post("sms", body, {
          "x-signature": createHmac("sha256", "").update(body).digest("hex"),
        })
      ).status,
    ).toBe(401);
    vi.stubEnv("SMS_WEBHOOK_SECRET", "sms-secret");
    const ok = await post("sms", body, {
      "x-signature": createHmac("sha256", "sms-secret").update(body).digest("hex"),
    });
    expect(ok.status).toBe(200);
    expect(updates).toHaveLength(1);
  });

  it("unknown providers are 404 and oversize bodies are refused", async () => {
    expect((await post("other", "{}")).status).toBe(404);
    expect((await post("sms", "x".repeat(100_001))).status).toBe(413);
  });

  it("the WhatsApp subscription handshake needs the configured verify token", async () => {
    const url = (token: string) =>
      new Request(
        `http://x/api/webhooks/notify/whatsapp?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=abc`,
      );
    expect((await webhookGet(url("anything"), call("whatsapp"))).status).toBe(404);
    vi.stubEnv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", "a-long-enough-verify-token");
    expect((await webhookGet(url("wrong-token-value"), call("whatsapp"))).status).toBe(404);
    const good = await webhookGet(url("a-long-enough-verify-token"), call("whatsapp"));
    expect(good.status).toBe(200);
    expect(await good.text()).toBe("abc");
  });
});
