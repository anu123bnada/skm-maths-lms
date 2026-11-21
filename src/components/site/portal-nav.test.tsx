import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { getDictionary } from "@/i18n/dictionaries";
import { navRoutes } from "@/lib/routes";

import { PortalNav } from "./portal-nav";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/students" }));

function render(locale: "en" | "si") {
  const t = getDictionary(locale);
  const links = navRoutes("admin").map((r) => ({
    key: r.key,
    path: r.path,
    label: r.label[locale],
  }));
  const html = renderToStaticMarkup(
    <PortalNav
      label={t.portal.sections}
      links={links}
      labels={{
        menu: t.portal.menu,
        close: t.nav.close,
        collapse: t.portal.collapse,
        expand: t.portal.expand,
      }}
    />,
  );
  return { html, links, t };
}

describe("PortalNav (server render)", () => {
  for (const locale of ["en", "si"] as const) {
    it(`is expanded by default with every label, route and order unchanged (${locale})`, () => {
      const { html, links, t } = render(locale);
      // Expanded: the toggle offers to collapse, and aria-expanded is true.
      expect(html).toContain('aria-expanded="true"');
      expect(html).toContain(t.portal.collapse);
      // Every link appears once in the desktop sidebar, in registry order, with its full label
      // visible (not screen-reader-only).
      const hrefs = [...html.matchAll(/<a[^>]*href="([^"]+)"/g)].map((m) => m[1]);
      expect(hrefs).toEqual(links.map((l) => l.path));
      for (const link of links) {
        expect(html).toContain(`>${link.label.replace(/&/g, "&amp;")}</span>`);
      }
      expect(html).not.toContain("sr-only");
    });

    it(`has a labelled phone menu button and marks the current page (${locale})`, () => {
      const { html, t } = render(locale);
      expect(html).toContain(t.portal.menu);
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain('aria-controls="portal-drawer"');
      expect(html.match(/aria-current="page"/g)?.length).toBe(1);
    });
  }

  it("has the new Sinhala and English strings", () => {
    for (const locale of ["en", "si"] as const) {
      const t = getDictionary(locale);
      expect(t.portal.menu.length).toBeGreaterThan(0);
      expect(t.portal.collapse.length).toBeGreaterThan(0);
      expect(t.portal.expand.length).toBeGreaterThan(0);
    }
    expect(getDictionary("si").portal.collapse).toMatch(/[඀-෿]/);
  });
});
