import { NextResponse } from "next/server";

import { getSupabaseEnv, isSupabaseConfigured } from "@/lib/env";

/**
 * Health check for uptime monitors and the post-deploy smoke test.
 *
 *   GET /api/health          liveness: the app is serving (no external calls)
 *   GET /api/health?deep=1   readiness: also checks Supabase Auth is reachable
 *
 * It reveals no secrets and no configuration values: only booleans and timings.
 * Responses are never cached. Deep checks return 503 when a dependency is down so
 * a monitor can alert on the status code alone.
 */
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export async function GET(request: Request) {
  const deep = new URL(request.url).searchParams.get("deep") === "1";
  const body: Record<string, unknown> = {
    status: "ok",
    time: new Date().toISOString(),
    // Set by Vercel at build time; lets the smoke test confirm which commit is live.
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    env: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  };

  if (!deep) return NextResponse.json(body, { headers: NO_STORE });

  const checks: Record<string, { ok: boolean; ms?: number }> = {};
  checks.supabaseConfigured = { ok: isSupabaseConfigured() };
  checks.serverSecretConfigured = { ok: Boolean(process.env.SUPABASE_SECRET_KEY) };

  if (checks.supabaseConfigured.ok) {
    const started = Date.now();
    try {
      const { url, publishableKey } = getSupabaseEnv();
      const res = await fetch(`${url}/auth/v1/health`, {
        headers: { apikey: publishableKey },
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      });
      checks.supabaseAuth = { ok: res.ok, ms: Date.now() - started };
    } catch {
      checks.supabaseAuth = { ok: false, ms: Date.now() - started };
    }
  }

  const healthy = Object.values(checks).every((c) => c.ok);
  return NextResponse.json(
    { ...body, status: healthy ? "ok" : "degraded", checks },
    { status: healthy ? 200 : 503, headers: NO_STORE },
  );
}
