import { createAdminClient } from "@/lib/supabase/admin";
import {
  parseGenericUpdate,
  parseMetaUpdates,
  parseResendUpdate,
  verifyHexSignature,
  verifyMetaSignature,
  verifySvixSignature,
  type DeliveryUpdate,
} from "@/lib/notify/webhooks";

export const dynamic = "force-dynamic";

const PROVIDERS = ["whatsapp", "email", "sms"] as const;
type Provider = (typeof PROVIDERS)[number];

/** WhatsApp (Meta) subscribes a webhook with a one-time GET challenge. */
export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const url = new URL(request.url);
  const token = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN ?? "";
  if (
    provider === "whatsapp" &&
    token.length >= 16 &&
    url.searchParams.get("hub.mode") === "subscribe" &&
    url.searchParams.get("hub.verify_token") === token
  ) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Not found", { status: 404 });
}

async function apply(updates: DeliveryUpdate[]) {
  const db = createAdminClient();
  for (const u of updates) {
    await db
      .from("notification_outbox")
      .update(
        u.status === "delivered"
          ? { status: "delivered", delivered_at: new Date().toISOString() }
          : {
              status: "failed",
              last_error: (u.error ?? "provider_reported_failure").slice(0, 300),
            },
      )
      .eq("provider_message_id", u.providerMessageId)
      .in("status", ["sent", "delivered", "unconfirmed"]);
  }
}

/**
 * Provider delivery callbacks. The signature is checked against the raw body before anything is
 * parsed or written; a request that cannot be verified changes nothing and gets 401.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params;
  if (!PROVIDERS.includes(provider as Provider)) return new Response("Not found", { status: 404 });
  const raw = await request.text();
  if (raw.length > 100_000) return new Response("Too large", { status: 413 });

  let verified = false;
  if (provider === "whatsapp") {
    verified = verifyMetaSignature(
      raw,
      request.headers.get("x-hub-signature-256"),
      process.env.WHATSAPP_APP_SECRET ?? "",
    );
  } else if (provider === "email") {
    verified = verifySvixSignature(
      raw,
      {
        id: request.headers.get("svix-id"),
        timestamp: request.headers.get("svix-timestamp"),
        signature: request.headers.get("svix-signature"),
      },
      process.env.RESEND_WEBHOOK_SECRET ?? "",
    );
  } else {
    verified = verifyHexSignature(
      raw,
      request.headers.get("x-signature"),
      process.env.SMS_WEBHOOK_SECRET ?? "",
    );
  }
  if (!verified) return new Response("Unauthorized", { status: 401 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const updates =
    provider === "whatsapp"
      ? parseMetaUpdates(body)
      : [provider === "email" ? parseResendUpdate(body) : parseGenericUpdate(body)].filter(
          (u): u is DeliveryUpdate => u !== null,
        );
  await apply(updates);
  return Response.json({ ok: true, applied: updates.length });
}
