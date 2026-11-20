import { describe, expect, it } from "vitest";

// @ts-expect-error plain .mjs script, no type declarations
import { checkLinked } from "../../scripts/check-linked-project.mjs";

const STAGING = "guppmkgohsmzgcyefzti";
const PROD = "abcdefghijklmnopqrst";

describe("checkLinked", () => {
  it("passes only when linked to the expected project", () => {
    expect(checkLinked(PROD, PROD, STAGING)).toBeNull();
  });

  it("refuses when still linked to staging for a production run", () => {
    expect(checkLinked(STAGING, PROD, STAGING)).toMatch(/must NOT target/);
    expect(checkLinked(STAGING, PROD)).toMatch(/expected/);
  });

  it("refuses a missing link or a malformed expected ref", () => {
    expect(checkLinked("", PROD)).toMatch(/No linked project/);
    expect(checkLinked(PROD, "not-a-ref")).toMatch(/20-letter/);
  });
});
