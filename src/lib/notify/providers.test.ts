import { describe, expect, it } from "vitest";

import { backoffMinutes, mockOutbox, resolveAdapter, type OutgoingMessage } from "./providers";

const message: OutgoingMessage = {
  channel: "sms",
  to: "0771110001",
  template: "claim_code",
  body: "Your code is 123456",
};

describe("notification adapters", () => {
  it("never reports a message as sent when no provider is configured", async () => {
    const result = await resolveAdapter("sms", {})(message);
    expect(result).toEqual({
      status: "skipped",
      provider: "none",
      reason: "provider_not_configured",
    });
    // Real-looking credentials alone do not switch anything on.
    const withKeys = await resolveAdapter("whatsapp", { WHATSAPP_TOKEN: "x", SMS_API_KEY: "y" })(
      message,
    );
    expect(withKeys.status).toBe("skipped");
  });

  it("records messages in mock mode and says so", async () => {
    const before = mockOutbox.length;
    const result = await resolveAdapter("email", { NOTIFY_MODE: "mock" })(message);
    expect(result.status).toBe("sent");
    if (result.status === "sent") expect(result.provider).toBe("mock");
    expect(mockOutbox).toHaveLength(before + 1);
    expect(mockOutbox.at(-1)).toEqual(message);
  });

  it("backs off 1, 2, 4, 8 minutes", () => {
    expect([1, 2, 3, 4].map(backoffMinutes)).toEqual([1, 2, 4, 8]);
  });
});
