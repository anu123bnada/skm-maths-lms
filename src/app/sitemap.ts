import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/env";
import { sitemapRoutes } from "@/lib/routes";
import { GRADE_LEVELS } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl.replace(/\/$/, "");

  const pages = sitemapRoutes().map((route) => ({
    url: `${base}${route.path === "/" ? "" : route.path}`,
    changeFrequency: "weekly" as const,
    priority: route.path === "/" ? 1 : 0.7,
  }));

  const grades = GRADE_LEVELS.map((grade) => ({
    url: `${base}/classes/${grade}`,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  return [...pages, ...grades];
}
