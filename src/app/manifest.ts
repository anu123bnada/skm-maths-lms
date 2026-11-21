import type { MetadataRoute } from "next";

import { site } from "@/lib/site";

/**
 * Web app manifest: makes the site installable as an app on Windows (Edge/Chrome), Android
 * (Chrome) and iOS (Add to Home Screen). It only describes the app; the pages, sign-in and
 * data are the same live site, so the same authentication and RLS rules apply.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${site.name} · Mathematics`,
    short_name: "SK Maths",
    description:
      "Mathematics classes for Grade 6–11 students: lessons, papers, practice and payments.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0a1428",
    theme_color: "#0a1428",
    lang: "si",
    categories: ["education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Student portal", url: "/student" },
      { name: "Admin", url: "/admin" },
    ],
  };
}
