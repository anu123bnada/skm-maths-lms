import { timingSafeEqual } from "node:crypto";

import { processDueNotifications } from "@/lib/notify/worker";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET ?? "";
  const header = request.headers.get("authorization") ?? "";
  if (secret.length < 16 || !header.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Scheduled notification worker: delivers due jobs, retries temporary failures with backoff and
 * expires stale ones. Called by a scheduler with `Authorization: Bearer $CRON_SECRET` (Vercel Cron
 * sends it automatically when CRON_SECRET is set). Without the secret it answers 404.
 */
export async function GET(request: Request) {
  if (!authorised(request)) return new Response("Not found", { status: 404 });
  const summary = await processDueNotifications({ limit: 50 });
  return Response.json({ ok: true, ...summary }, { headers: { "Cache-Control": "no-store" } });
}
