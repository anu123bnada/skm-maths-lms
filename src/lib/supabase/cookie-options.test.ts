import { describe, expect, it } from "vitest";

import { sessionCookieOptions } from "./cookie-options";

describe("sessionCookieOptions", () => {
  it("marks the session cookie Secure in production", () => {
    expect(sessionCookieOptions("production")).toEqual({
      path: "/",
      sameSite: "lax",
      secure: true,
    });
  });

  it("does not require HTTPS in development and tests", () => {
    expect(sessionCookieOptions("development").secure).toBe(false);
    expect(sessionCookieOptions("test").secure).toBe(false);
    expect(sessionCookieOptions(undefined).secure).toBe(false);
  });

  it("never weakens SameSite, so cross-site POSTs do not carry the session", () => {
    for (const env of ["production", "development", undefined]) {
      expect(sessionCookieOptions(env).sameSite).toBe("lax");
    }
  });
});
