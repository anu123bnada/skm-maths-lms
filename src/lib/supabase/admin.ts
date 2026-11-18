import "server-only";

import { createClient } from "@supabase/supabase-js";

import { normalizeSupabaseUrl } from "@/lib/env";

const url = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
const secretKey = process.env.SUPABASE_SECRET_KEY;

export function isAdminClientConfigured(): boolean {
  return Boolean(url && secretKey);
}

/**
 * Service-role client. It BYPASSES Row Level Security, so:
 *   - import it only from server actions / route handlers ("server-only" enforces this)
 *   - never pass it user-controlled table names or filters
 *   - validate every value before writing
 * Its only use today is inserting validated contact-form messages.
 */
export function createAdminClient() {
  if (!url || !secretKey) {
    throw new Error("SUPABASE_SECRET_KEY is not configured.");
  }
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
