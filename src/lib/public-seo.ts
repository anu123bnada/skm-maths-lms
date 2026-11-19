import type { Metadata } from "next";

import { site } from "@/lib/site";

/**
 * Pure SEO helpers for the public site. Nothing here is invented: structured
 * data only carries fields that exist in `site_settings` or `src/lib/site.ts`.
 */

/** Metadata for a public page, with Open Graph and Twitter tags that match it. */
export function pageMetadata(input: {
  title: string;
  description?: string;
  path: string;
}): Metadata {
  const { title, description, path } = input;
  const fullTitle = `${title} · ${site.name}`;
  return {
    title,
    ...(description ? { description } : {}),
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: site.name,
      title: fullTitle,
      ...(description ? { description } : {}),
      url: path,
      locale: "si_LK",
      alternateLocale: ["en_LK"],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      ...(description ? { description } : {}),
    },
  };
}

type OrganizationInfo = {
  contact: { phone: string | null; email: string | null; address: string | null };
  social: { youtube: string | null; facebook: string | null };
};

/** schema.org EducationalOrganization built only from real, published fields. */
export function organizationJsonLd(baseUrl: string, info: OrganizationInfo) {
  const url = baseUrl.replace(/\/$/, "");
  const sameAs = [info.social.youtube, info.social.facebook].filter((value): value is string =>
    Boolean(value),
  );
  return {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: site.name,
    url,
    description:
      "Mathematics classes for Grade 6–11 students in Sri Lanka with Supun Karunarathne.",
    founder: { "@type": "Person", name: "Supun Karunarathne" },
    areaServed: { "@type": "Country", name: "Sri Lanka" },
    ...(info.contact.email ? { email: info.contact.email } : {}),
    ...(info.contact.phone ? { telephone: info.contact.phone } : {}),
    ...(info.contact.address
      ? { address: { "@type": "PostalAddress", streetAddress: info.contact.address } }
      : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

/** JSON for a <script type="application/ld+json">: `<` escaped so it cannot close the tag. */
export function serializeJsonLd(data: unknown): string {
  const backslash = String.fromCharCode(92);
  return JSON.stringify(data).replace(/</g, `${backslash}u003c`);
}

/**
 * Search engines may index the site only on the real production deployment.
 * Staging, previews and local runs must not be indexed.
 */
export function isIndexable(env: {
  siteUrl: string;
  vercelEnv?: string;
  nodeEnv?: string;
}): boolean {
  let host = "";
  try {
    host = new URL(env.siteUrl).hostname;
  } catch {
    return false;
  }
  if (host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost")) return false;
  if (env.vercelEnv) return env.vercelEnv === "production";
  return env.nodeEnv === "production";
}

/** A wa.me link from an admin-entered number, or null if it is not a plausible number. */
export function whatsappLink(value: string | null): string | null {
  if (!value) return null;
  let digits = value.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = "94" + digits.slice(1); // Sri Lankan local format
  if (!/^\d{9,15}$/.test(digits)) return null;
  return `https://wa.me/${digits}`;
}
