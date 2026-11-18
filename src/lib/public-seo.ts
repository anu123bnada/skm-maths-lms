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
