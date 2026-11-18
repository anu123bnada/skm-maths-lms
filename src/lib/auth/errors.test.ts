import { describe, expect, it } from "vitest";

import {
  callbackErrorFromParams,
  hasSupabaseAuthCookie,
  loginPath,
  parseAuthError,
} from "./errors";

describe("parseAuthError", () => {
  it("passes known codes through", () => {
    for (const code of ["auth", "cancelled", "expired", "deactivated", "profile"]) {
      expect(parseAuthError(code)).toBe(code);
    }
  });

  it("maps unknown or tampered values to the generic message", () => {
    expect(parseAuthError("<script>")).toBe("auth");
    expect(parseAuthError("constructor")).toBe("auth");
    expect(parseAuthError(["expired", "x"])).toBe("expired");
  });

  it("shows nothing without an error", () => {
    expect(parseAuthError(undefined)).toBeNull();
    expect(parseAuthError("")).toBeNull();
  });
});

describe("callbackErrorFromParams", () => {
  const p = (q: string) => new URLSearchParams(q);

  it("accepts a code", () => {
    expect(callbackErrorFromParams(p("code=abc&next=/student"))).toBeNull();
  });

  it("treats Google consent cancel as cancelled", () => {
    expect(
      callbackErrorFromParams(p("error=access_denied&error_description=The+user+denied")),
    ).toBe("cancelled");
  });

  it("treats other provider errors and a missing code as a failure", () => {
    expect(callbackErrorFromParams(p("error=server_error"))).toBe("auth");
    expect(callbackErrorFromParams(p(""))).toBe("auth");
    // An error wins even if a code is also present.
    expect(callbackErrorFromParams(p("code=abc&error=server_error"))).toBe("auth");
  });
});

describe("hasSupabaseAuthCookie", () => {
  it("recognises the SSR session cookie and its chunks", () => {
    expect(hasSupabaseAuthCookie(["sb-guppmkgohsmzgcyefzti-auth-token"])).toBe(true);
    expect(hasSupabaseAuthCookie(["x", "sb-abc123-auth-token.1"])).toBe(true);
  });

  it("ignores other cookies, including the PKCE verifier", () => {
    expect(hasSupabaseAuthCookie([])).toBe(false);
    expect(hasSupabaseAuthCookie(["locale", "sb-abc-auth-token-code-verifier"])).toBe(false);
  });
});

describe("loginPath", () => {
  it("builds the login URL", () => {
    expect(loginPath(null)).toBe("/login");
    expect(loginPath(null, "deactivated")).toBe("/login?error=deactivated");
    expect(loginPath("/student/payments?m=1", "expired")).toBe(
      "/login?next=%2Fstudent%2Fpayments%3Fm%3D1&error=expired",
    );
  });
});
