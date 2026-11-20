/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- remove once @playwright/test is a devDependency (see docs/qa/README.md).
import { expect, test } from "@playwright/test";

/**
 * Sinhala and English on every public page, at desktop and phone widths (the two Playwright
 * projects). The language is switched the way a visitor does it: through the locale cookie.
 */
const PAGES = [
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
const LOCALES = [
  { code: "si", script: /[඀-෿]/ },
  { code: "en", script: /[A-Za-z]{4,}/ },
];

for (const locale of LOCALES) {
  test.describe(`language ${locale.code}`, () => {
    test.beforeEach(async ({ context, baseURL }) => {
      await context.addCookies([{ name: "locale", value: locale.code, url: baseURL }]);
    });

    for (const path of PAGES) {
      test(`${path}: <html lang>, translated text, no horizontal scroll`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        expect(await page.locator("html").getAttribute("lang")).toBe(locale.code);
        const text = await page.locator("main").innerText();
        expect(text).toMatch(locale.script);
        if (locale.code === "en") {
          expect(text, "Sinhala text left on an English page").not.toMatch(/[඀-෿]{8,}/);
        }
        const { scroll, client } = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
        }));
        expect(scroll).toBeLessThanOrEqual(client + 1);
      });
    }
  });
}
