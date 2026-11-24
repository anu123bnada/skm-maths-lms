import { describe, expect, it } from "vitest";

import {
  generateOtp,
  generateToken,
  hashOtp,
  hashToken,
  looksLikeToken,
  maskPhone,
  passwordProblem,
  sameDigest,
} from "./tokens";

describe("claim tokens and codes", () => {
  it("generates unguessable, well-formed tokens and stores only hashes", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(looksLikeToken(a)).toBe(true);
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(a)).not.toContain(a);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toBe(hashToken(b));
    expect(looksLikeToken("short")).toBe(false);
    expect(looksLikeToken("x".repeat(43) + "!")).toBe(false);
  });

  it("generates six-digit codes, bound to one invitation", () => {
    for (let i = 0; i < 50; i++) expect(generateOtp()).toMatch(/^\d{6}$/);
    expect(hashOtp("claim-1", "123456")).not.toBe(hashOtp("claim-2", "123456"));
    expect(hashOtp("claim-1", "123456")).not.toBe(hashOtp("claim-1", "123457"));
  });

  it("compares digests in constant time and rejects malformed ones", () => {
    const h = hashOtp("c", "000000");
    expect(sameDigest(h, h)).toBe(true);
    expect(sameDigest(h, hashOtp("c", "000001"))).toBe(false);
    expect(sameDigest(h, "")).toBe(false);
    expect(sameDigest("", "")).toBe(false);
  });

  it("applies the password policy", () => {
    expect(passwordProblem("short", "a@b.co")).toBe("too_short");
    expect(passwordProblem("password123", "a@b.co")).toBe("too_common");
    expect(passwordProblem("qwertyuiop", "a@b.co")).toBe("too_common");
    expect(passwordProblem("a@b.coa@b.co", "a@b.coa@b.co")).toBe("same_as_email");
    expect(passwordProblem("A-long-enough-pass9", "a@b.co")).toBeNull();
  });

  it("masks phone numbers", () => {
    expect(maskPhone("0771234567")).toBe("077 *** 4567");
    expect(maskPhone("12")).toBe("***");
  });
});
