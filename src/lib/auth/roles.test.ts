import { describe, expect, it } from "vitest";

import {
  canAccessPortal,
  hasRole,
  homePathForRole,
  isAppRole,
  portalForPath,
  safeRedirectPath,
} from "./roles";

describe("hasRole", () => {
  it("orders student < staff < admin", () => {
    expect(hasRole("admin", "staff")).toBe(true);
    expect(hasRole("staff", "staff")).toBe(true);
    expect(hasRole("student", "staff")).toBe(false);
    expect(hasRole("staff", "admin")).toBe(false);
  });

  it("rejects a missing role", () => {
    expect(hasRole(null, "student")).toBe(false);
    expect(hasRole(undefined, "student")).toBe(false);
  });
});

describe("isAppRole", () => {
  it("accepts only the database enum values", () => {
    expect(isAppRole("admin")).toBe(true);
    expect(isAppRole("superuser")).toBe(false);
    expect(isAppRole(undefined)).toBe(false);
  });
});

describe("portalForPath", () => {
  it("classifies paths by portal", () => {
    expect(portalForPath("/")).toBe("public");
    expect(portalForPath("/classes")).toBe("public");
    expect(portalForPath("/student")).toBe("student");
    expect(portalForPath("/student/lessons/abc")).toBe("student");
    expect(portalForPath("/admin/payments")).toBe("admin");
  });

  it("does not treat look-alike prefixes as portals", () => {
    expect(portalForPath("/students-of-the-year")).toBe("public");
    expect(portalForPath("/administrator")).toBe("public");
  });
});

describe("canAccessPortal", () => {
  it("keeps students out of admin and staff out of the student portal", () => {
    expect(canAccessPortal("student", "admin")).toBe(false);
    expect(canAccessPortal("staff", "admin")).toBe(true);
    expect(canAccessPortal("admin", "admin")).toBe(true);
    expect(canAccessPortal("student", "student")).toBe(true);
    expect(canAccessPortal("staff", "student")).toBe(false);
  });

  it("requires a role for both portals but not the public site", () => {
    expect(canAccessPortal(null, "public")).toBe(true);
    expect(canAccessPortal(null, "student")).toBe(false);
    expect(canAccessPortal(null, "admin")).toBe(false);
  });
});

describe("homePathForRole", () => {
  it("routes by role", () => {
    expect(homePathForRole("student")).toBe("/student");
    expect(homePathForRole("staff")).toBe("/admin");
    expect(homePathForRole("admin")).toBe("/admin");
  });
});

describe("safeRedirectPath", () => {
  it("allows same-site paths and keeps the query string", () => {
    expect(safeRedirectPath("/student/payments?month=2027-01")).toBe(
      "/student/payments?month=2027-01",
    );
  });

  it("blocks open redirects", () => {
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "///evil.example",
      "/..//evil.example", // DEFECT-006: dot segments normalise to "//evil.example"
      "/./..//evil.example",
      "/a/../..//evil.example",
      "/%2e%2e//evil.example",
      "/\t/evil.example",
      "javascript:alert(1)",
      "evil",
      "",
      null,
      undefined,
    ]) {
      expect(safeRedirectPath(bad, "/fallback")).toBe("/fallback");
    }
  });
});
