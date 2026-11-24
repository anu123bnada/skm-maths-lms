import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Delivery-status webhooks from the providers. Every request is verified against the raw body with a
 * secret only the server knows BEFORE anything is read from it; an unverifiable request changes
 * nothing. Pure functions (no I/O) so they are unit-tested with known vectors.
 */
export type DeliveryUpdate = {
  providerMessageId: string;
  status: "delivered" | "failed";
  error?: string;
};

const safeEqual = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Meta (WhatsApp Cloud API): header `X-Hub-Signature-256: sha256=<hex hmac of the raw body>`. */
export function verifyMetaSignature(rawBody: string, header: string | null, appSecret: string) {
  if (!header?.startsWith("sha256=") || !appSecret) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest("hex");
  return safeEqual(header.slice("sha256=".length), expected);
}

/** Svix (used by Resend): signature over `${id}.${timestamp}.${body}`, secret `whsec_<base64>`. */
export function verifySvixSignature(
  rawBody: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  now: Date = new Date(),
  toleranceSeconds = 300,
): boolean {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature || !secret) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(now.getTime() / 1000 - ts) > toleranceSeconds) return false;
  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  const expected = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${rawBody}`)
    .digest("base64");
  return signature
    .split(" ")
    .some((part) => part.startsWith("v1,") && safeEqual(part.slice(3), expected));
}

/** Generic gateway callback: header `X-Signature: <hex hmac of the raw body>` (SMS_WEBHOOK_SECRET). */
export function verifyHexSignature(rawBody: string, header: string | null, secret: string) {
  if (!header || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(header.trim().toLowerCase(), expected);
}

const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export function parseMetaUpdates(body: unknown): DeliveryUpdate[] {
  const out: DeliveryUpdate[] = [];
  for (const entry of (obj(body)?.entry as unknown[]) ?? []) {
    for (const change of (obj(entry)?.changes as unknown[]) ?? []) {
      for (const st of (obj(obj(change)?.value)?.statuses as unknown[]) ?? []) {
        const s = obj(st);
        const id = typeof s?.id === "string" ? s.id : null;
        if (!id) continue;
        if (s?.status === "delivered" || s?.status === "read") {
          out.push({ providerMessageId: id, status: "delivered" });
        } else if (s?.status === "failed") {
          const err = obj((s.errors as unknown[] | undefined)?.[0]);
          out.push({
            providerMessageId: id,
            status: "failed",
            error: typeof err?.code === "number" ? `whatsapp_${err.code}` : "whatsapp_failed",
          });
        }
      }
    }
  }
  return out;
}

export function parseResendUpdate(body: unknown): DeliveryUpdate | null {
  const b = obj(body);
  const data = obj(b?.data);
  const id = typeof data?.email_id === "string" ? data.email_id : null;
  if (!id) return null;
  if (b?.type === "email.delivered") return { providerMessageId: id, status: "delivered" };
  if (b?.type === "email.bounced" || b?.type === "email.failed" || b?.type === "email.complained") {
    return { providerMessageId: id, status: "failed", error: String(b.type) };
  }
  return null;
}

export function parseGenericUpdate(body: unknown): DeliveryUpdate | null {
  const b = obj(body);
  const id = typeof b?.message_id === "string" ? b.message_id : null;
  if (!id) return null;
  if (b?.status === "delivered") return { providerMessageId: id, status: "delivered" };
  if (b?.status === "failed")
    return { providerMessageId: id, status: "failed", error: "sms_failed" };
  return null;
}
