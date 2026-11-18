import { describe, expect, it } from "vitest";

import {
  escapeLike,
  parseActiveChange,
  parseGrant,
  parseRoleChange,
  staffErrorCode,
} from "./staff-rules";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

describe("parseRoleChange", () => {
  it("accepts any app role for another account", () => {
    for (const role of ["student", "staff", "admin"]) {
      expect(parseRoleChange({ id: OTHER, role }, ME)).toEqual({
        ok: true,
        data: { id: OTHER, role },
      });
    }
  });

  it("refuses changing your own role, in any letter case", () => {
    expect(parseRoleChange({ id: ME, role: "student" }, ME)).toEqual({ ok: false, code: "self" });
    expect(parseRoleChange({ id: ME.toUpperCase(), role: "staff" }, ME)).toEqual({
      ok: false,
      code: "self",
    });
  });

  it("rejects unknown roles and bad ids", () => {
    expect(parseRoleChange({ id: OTHER, role: "superuser" }, ME)).toMatchObject({ ok: false });
    expect(parseRoleChange({ id: OTHER }, ME)).toMatchObject({ ok: false });
    expect(parseRoleChange({ id: "1; drop table", role: "staff" }, ME)).toMatchObject({
      ok: false,
      code: "invalid",
    });
  });
});

describe("parseActiveChange", () => {
  it("parses true/false only", () => {
    expect(parseActiveChange({ id: OTHER, active: "false" }, ME)).toEqual({
      ok: true,
      data: { id: OTHER, active: false },
    });
    expect(parseActiveChange({ id: OTHER, active: "yes" }, ME)).toMatchObject({ ok: false });
  });

  it("refuses deactivating yourself", () => {
    expect(parseActiveChange({ id: ME, active: "false" }, ME)).toEqual({
      ok: false,
      code: "self",
    });
  });
});

describe("parseGrant", () => {
  it("normalises the email and allows staff or admin", () => {
    expect(parseGrant({ email: "  Teacher@Example.COM ", role: "staff" })).toEqual({
      ok: true,
      data: { email: "teacher@example.com", role: "staff" },
    });
    expect(parseGrant({ email: "a@b.lk", role: "admin" })).toMatchObject({ ok: true });
  });

  it("never grants the student role or unknown roles here", () => {
    expect(parseGrant({ email: "a@b.lk", role: "student" })).toEqual({
      ok: false,
      code: "invalid",
    });
    expect(parseGrant({ email: "a@b.lk", role: "owner" })).toMatchObject({ ok: false });
  });

  it("rejects invalid emails", () => {
    for (const email of ["", "nope", "a@b", "a b@c.lk"]) {
      expect(parseGrant({ email, role: "staff" })).toEqual({ ok: false, code: "email" });
    }
  });
});

describe("staffErrorCode", () => {
  it("maps database errors", () => {
    expect(staffErrorCode({ code: "P0001", message: "last_active_admin: at least one ..." })).toBe(
      "lastAdmin",
    );
    expect(staffErrorCode({ code: "42501", message: "column role cannot be changed" })).toBe(
      "denied",
    );
    expect(staffErrorCode({ code: "XX000" })).toBe("server");
    expect(staffErrorCode(null)).toBe("server");
  });
});

describe("escapeLike", () => {
  it("escapes LIKE wildcards so emails match literally", () => {
    expect(escapeLike("a_b%c\\d@x.lk")).toBe("a\\_b\\%c\\\\d@x.lk");
  });
});
