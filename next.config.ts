import type { NextConfig } from "next";

// Gallery images are served from the project's public Supabase Storage bucket.
const supabaseHost = (() => {
  try {
    return new URL((process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim()).hostname;
  } catch {
    return null;
  }
})();

/**
 * Content-Security-Policy (DEFECT-005). The origins the app really uses:
 * - Supabase: browser auth calls (Google sign-in start) and direct lesson-file uploads
 *   through signed upload URLs (connect-src); storage images (img-src).
 * - YouTube (privacy-enhanced) and Vimeo players for lesson videos (frame-src).
 * Scripts: Next.js App Router emits inline bootstrap scripts, so script-src needs
 * 'unsafe-inline' unless every page renders dynamically with a nonce; that trade-off is
 * recorded in docs/security-review.md. Everything else is locked to 'self'.
 * HSTS is sent by the host (vercel.json) so it never applies to http://localhost.
 */
const isDev = process.env.NODE_ENV !== "production";
// Only an https site may tell browsers to upgrade its own requests: on http://localhost the
// upgrade turns every same-origin fetch into https://localhost, which fails (seen in testing).
const servesHttps = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().startsWith("https://");
const supabaseOrigin = supabaseHost ? `https://${supabaseHost}` : "";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseOrigin}`.trim(),
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseOrigin}${isDev ? " ws: wss:" : ""}`.trim(),
  "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(servesHttps && !isDev ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  experimental: {
    // Gallery photos may be up to 5 MB (the public-media bucket limit); multipart overhead included.
    serverActions: { bodySizeLimit: "6mb" },
  },
  images: {
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
  reactStrictMode: true,
  poweredByHeader: false,
  // Pin the workspace root so a lockfile in a parent folder is never picked up.
  turbopack: { root: process.cwd() },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
