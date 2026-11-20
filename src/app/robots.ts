import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/env";
import { isIndexable } from "@/lib/public-seo";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl.replace(/\/$/, "");
  const indexable = isIndexable({
    siteUrl,
    vercelEnv: process.env.VERCEL_ENV,
    nodeEnv: process.env.NODE_ENV,
  });
  // Staging, previews and local runs: keep every crawler out.
  if (!indexable) return { rules: [{ userAgent: "*", disallow: "/" }] };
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
