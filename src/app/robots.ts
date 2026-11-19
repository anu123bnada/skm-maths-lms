import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  // Preview and staging deployments on Vercel must never be indexed (Agent 10 request).
  // VERCEL_ENV is "production" only for the production deployment; it is unset locally.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }

  const base = siteUrl.replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Portals and auth endpoints have nothing for search engines.
        disallow: ["/student", "/admin", "/auth/", "/login"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
