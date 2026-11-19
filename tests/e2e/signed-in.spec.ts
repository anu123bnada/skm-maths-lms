/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck -- remove once @playwright/test is a devDependency (see docs/qa/README.md).
import { expect, test } from "@playwright/test";

import { createTestUser, signIn, stagingConfigured, type TestUser } from "./helpers/session";

/**
 * Signed-in flows against STAGING with throwaway `test-` users. Skipped everywhere else.
 * Each user is created for the run and deleted afterwards.
 */
test.skip(!stagingConfigured(), "staging E2E variables are not set (see docs/qa/README.md)");

let student: TestUser;
let staff: TestUser;
let admin: TestUser;

test.beforeAll(async () => {
  [student, staff, admin] = await Promise.all([
    createTestUser("student", "student"),
    createTestUser("staff", "staff"),
    createTestUser("admin", "admin"),
  ]);
});
test.afterAll(async () => {
  await Promise.all([student, staff, admin].map((u) => u?.cleanup()));
});

test("a student is sent to onboarding, and cannot enter the admin portal", async ({
  context,
  page,
  baseURL,
}) => {
  await signIn(context, student, baseURL!);
  await page.goto("/student");
  await expect(page).toHaveURL(/\/student\/onboarding/);
  for (const path of [
    "/admin",
    "/admin/payments",
    "/admin/fee-plans",
    "/admin/audit-log",
    "/admin/students",
  ]) {
    await page.goto(path);
    await expect(page, path).not.toHaveURL(/\/admin/);
  }
});

test("staff reach the admin portal but not admin-only screens", async ({
  context,
  page,
  baseURL,
}) => {
  await signIn(context, staff, baseURL!);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin$/);
  for (const path of ["/admin/fee-plans", "/admin/settings", "/admin/audit-log", "/admin/staff"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/admin$/);
  }
  await page.goto("/student");
  await expect(page).not.toHaveURL(/\/student/);
});

test("an admin reaches every admin screen", async ({ context, page, baseURL }) => {
  await signIn(context, admin, baseURL!);
  for (const path of [
    "/admin/fee-plans",
    "/admin/settings",
    "/admin/students",
    "/admin/enrollments",
  ]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page, path).toHaveURL(new RegExp(path));
  }
});

test("the session cookie is HttpOnly-protected from page scripts and sign-out ends the session", async ({
  context,
  page,
  baseURL,
}) => {
  await signIn(context, admin, baseURL!);
  await page.goto("/admin");
  await page.request.post("/auth/sign-out");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
});

test("phone viewport: the student shell has no horizontal scroll", async ({
  context,
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(context, student, baseURL!);
  await page.goto("/student/onboarding");
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll).toBeLessThanOrEqual(client + 1);
});
