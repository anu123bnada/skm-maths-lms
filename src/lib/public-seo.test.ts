import { describe, expect, it } from "vitest";

import {
  isIndexable,
  organizationJsonLd,
  pageMetadata,
  serializeJsonLd,
  whatsappLink,
} from "./public-seo";

const empty = {
  contact: { phone: null, email: null, address: null },
  social: { youtube: null, facebook: null },
};

describe("pageMetadata", () => {
  it("keeps canonical, og:url and titles in step", () => {
    const meta = pageMetadata({ title: "FAQ", description: "d", path: "/faq" });
    expect(meta.alternates?.canonical).toBe("/faq");
    expect(meta.openGraph).toMatchObject({ url: "/faq", description: "d" });
    expect(String(meta.openGraph?.title)).toContain("FAQ");
  });
});

describe("organizationJsonLd", () => {
  it("omits contact fields that were not provided", () => {
    const ld = organizationJsonLd("https://example.lk/", empty);
    expect(ld.url).toBe("https://example.lk");
    expect(ld).not.toHaveProperty("telephone");
    expect(ld).not.toHaveProperty("email");
    expect(ld).not.toHaveProperty("address");
    expect(ld).not.toHaveProperty("sameAs");
  });

  it("includes real fields only", () => {
    const ld = organizationJsonLd("https://example.lk", {
      contact: { phone: "+94 1", email: "a@b.lk", address: "Colombo" },
      social: { youtube: "https://youtube.com/x", facebook: null },
    });
    expect(ld).toMatchObject({
      telephone: "+94 1",
      email: "a@b.lk",
      sameAs: ["https://youtube.com/x"],
    });
  });
});

describe("serializeJsonLd", () => {
  it("cannot close the script tag", () => {
    expect(serializeJsonLd({ a: "</script><b>" })).not.toContain("<");
  });
});

describe("isIndexable", () => {
  it("blocks localhost, staging and previews", () => {
    expect(isIndexable({ siteUrl: "http://localhost:3000", nodeEnv: "production" })).toBe(false);
    expect(isIndexable({ siteUrl: "https://staging.example.lk", vercelEnv: "preview" })).toBe(
      false,
    );
    expect(isIndexable({ siteUrl: "not a url", nodeEnv: "production" })).toBe(false);
  });
  it("allows production", () => {
    expect(isIndexable({ siteUrl: "https://example.lk", vercelEnv: "production" })).toBe(true);
    expect(isIndexable({ siteUrl: "https://example.lk", nodeEnv: "production" })).toBe(true);
    expect(isIndexable({ siteUrl: "https://example.lk", nodeEnv: "development" })).toBe(false);
  });
});

describe("whatsappLink", () => {
  it("normalises Sri Lankan numbers and rejects junk", () => {
    expect(whatsappLink("077 123 4567")).toBe("https://wa.me/94771234567");
    expect(whatsappLink("+94 77 123 4567")).toBe("https://wa.me/94771234567");
    expect(whatsappLink("abc")).toBeNull();
    expect(whatsappLink(null)).toBeNull();
  });
});
