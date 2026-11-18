/**
 * Public Supabase configuration. Both values are safe to ship to the browser:
 * data access is enforced by RLS, not by hiding the key.
 */

/**
 * The Supabase clients need the bare project origin. Dashboard pages also show
 * URLs such as `https://<ref>.supabase.co/rest/v1/`; pasting one of those into
 * NEXT_PUBLIC_SUPABASE_URL makes every request fail with "Invalid path
 * specified in request URL". Reduce whatever was configured to its origin.
 */
export function normalizeSupabaseUrl(value: string | undefined): string | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;
  try {
    return new URL(raw).origin;
  } catch {
    return undefined;
  }
}

const url = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export function isSupabaseConfigured(): boolean {
  return Boolean(url && publishableKey);
}

export function getSupabaseEnv(): { url: string; publishableKey: string } {
  if (!url || !publishableKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL (the project URL, e.g. https://<ref>.supabase.co) and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).",
    );
  }
  return { url, publishableKey };
}

export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
