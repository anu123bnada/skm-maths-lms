import { describe, expect, it } from "vitest";

import { organizationJsonLd, pageMetadata, serializeJsonLd } from "./public-seo";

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
