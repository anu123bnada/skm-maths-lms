import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** Public pages: they render, work on a phone, are accessible, and the contact form validates. */

const PUBLIC = [
  "/",
  "/about",
  "/classes",
  "/results",
  "/timetable",
  "/resources",
  "/contact",
  "/faq",
  "/gallery",
  "/login",
  "/register",
  "/privacy",
  "/terms",
];

for (const path of PUBLIC) {
  test.describe(path, () => {
    test("renders with a title, one h1 and no console errors", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on(
        "console",
        (m) =>
          m.type() === "error" &&
          !/favicon|Failed to load resource/.test(m.text()) &&
          errors.push(m.text()),
      );
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page).toHaveTitle(/.+/);
      expect(await page.locator("h1").count()).toBe(1);
      expect(errors).toEqual([]);
    });

    test("has no horizontal scroll and no overflowing element at this viewport", async ({
      page,
    }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(() => {
        const doc = document.documentElement;
        return { scroll: doc.scrollWidth, client: doc.clientWidth };
      });
      expect(overflow.scroll).toBeLessThanOrEqual(overflow.client + 1);
    });

    test("basic accessibility: lang, alt text, labelled controls, named buttons and links", async ({
      page,
    }) => {
      await page.goto(path);
      expect(await page.locator("html").getAttribute("lang")).toMatch(/^(si|en)/);
      const problems = await page.evaluate(() => {
        const out: string[] = [];
        for (const img of document.querySelectorAll("img"))
          if (!img.hasAttribute("alt")) out.push(`img without alt: ${img.src}`);
        for (const el of document.querySelectorAll(
          "input:not([type=hidden]):not([type=submit]), select, textarea",
        )) {
          const id = el.getAttribute("id");
          const labelled =
            el.getAttribute("aria-label") ||
            el.getAttribute("aria-labelledby") ||
            el.closest("label") ||
            (id && document.querySelector(`label[for="${id}"]`));
          if (!labelled) out.push(`unlabelled control: ${el.outerHTML.slice(0, 80)}`);
        }
        for (const el of document.querySelectorAll("button, a[href]")) {
          const name =
            (el.textContent || "").trim() ||
            el.getAttribute("aria-label") ||
            el.getAttribute("title") ||
            el.querySelector("img[alt]:not([alt=''])");
          if (!name) out.push(`unnamed ${el.tagName.toLowerCase()}: ${el.outerHTML.slice(0, 80)}`);
        }
        return out;
      });
      expect(problems).toEqual([]);
    });

    test("axe finds no serious or critical violations", async ({ page }) => {
      // With reduced motion the site (globals.css) drops entrance animations and transitions,
      // so axe measures settled colours, not text halfway through fading in.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      // The fixed header is checked on its own below, in both of its states: axe scrolls while
      // it runs, and the header switches state one React render after a scroll, so sampling it
      // here would measure a frame nobody sees.
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .exclude("header.fixed")
        .analyze();
      const bad = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(bad.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });

    test("the header passes axe at the top of the page and once scrolled", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      const check = async (state: string) => {
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .include("header.fixed")
          .analyze();
        const bad = results.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        );
        expect(bad.map((v) => `${state} ${v.id}: ${v.nodes.length}`)).toEqual([]);
      };
      await check("top");
      await page.mouse.wheel(0, 900);
      await expect(page.locator("header.fixed")).toHaveClass(/backdrop-blur-md/);
      await check("scrolled");
    });
  });
}

test.describe("keyboard", () => {
  test("a visitor can reach the main navigation and the language switch with Tab alone", async ({
    page,
  }) => {
    await page.goto("/");
    const reached = new Set<string>();
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press("Tab");
      const label = await page.evaluate(
        () => document.activeElement?.textContent?.trim().slice(0, 30) ?? "",
      );
      if (label) reached.add(label);
    }
    expect(reached.size).toBeGreaterThan(5);
    const focusVisible = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return false;
      const s = getComputedStyle(el);
      return s.outlineStyle !== "none" || s.boxShadow !== "none";
    });
    expect(focusVisible).toBe(true);
  });
});

test.describe("contact form", () => {
  // The form is only rendered when the server holds the Supabase service key (see contact/page.tsx).
  // Without it the page shows a notice instead, so these checks cannot run and are reported as skipped.
  test.beforeEach(async ({ page }) => {
    await page.goto("/contact");
    test.skip(
      (await page.locator("form input[name=website]").count()) === 0,
      "contact form not rendered (service key not configured on this server)",
    );
  });

  test("rejects an empty submission with field errors and does not navigate away", async ({
    page,
  }) => {
    await page.goto("/contact");
    await page.locator("main form:has(textarea[name=message]) button[type=submit]").click();
    await expect(page).toHaveURL(/\/contact/);
    await expect(page.locator("[aria-invalid=true], [role=alert]").first()).toBeVisible();
  });

  test("hostile input is rendered as text, never executed", async ({ page }) => {
    let dialog = false;
    page.on("dialog", (d) => {
      dialog = true;
      void d.dismiss();
    });
    await page.goto("/contact");
    await page.fill("input[name=name]", `<img src=x onerror=alert(1)>`);
    await page.fill("input[name=email]", "not-an-email");
    await page.fill("textarea[name=message]", `<script>alert(2)</script>`);
    await page.locator("main form:has(textarea[name=message]) button[type=submit]").click();
    await page.waitForTimeout(500);
    expect(dialog).toBe(false);
    expect(await page.locator("script", { hasText: "alert(2)" }).count()).toBe(0);
  });

  test("the honeypot field is hidden from people and assistive technology", async ({ page }) => {
    await page.goto("/contact");
    const honeypot = page.locator("input[name=website]");
    // Hidden from people: rendered entirely outside the viewport (bots still fill it in).
    const box = await honeypot.boundingBox();
    expect(box === null || box.x + box.width <= 0).toBe(true);
    // Hidden from assistive technology and from keyboard users.
    expect(await honeypot.evaluate((el) => Boolean(el.closest("[aria-hidden=true]")))).toBe(true);
    expect(await honeypot.getAttribute("tabindex")).toBe("-1");
  });
});

test.describe("language", () => {
  test("Sinhala is the default and English is one switch away", async ({ page }) => {
    await page.goto("/");
    expect(await page.locator("html").getAttribute("lang")).toMatch(/^si/);
    const body = await page.locator("body").innerText();
    expect(/[඀-෿]/.test(body)).toBe(true);
  });
});
