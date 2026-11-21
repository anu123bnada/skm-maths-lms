import { describe, expect, it } from "vitest";

import { translate } from "./catalogue-core";

describe("student profile Sinhala", () => {
  const keys = [
    "Pending — registered, not yet approved",
    "Suspended — no class access",
    "Archived — left the class",
    "No admission number yet",
    "Email",
    "Mobile",
    "School",
    "District",
    "Registered",
  ];
  it("translates every status and detail label", () => {
    for (const key of keys) {
      const si = translate("si", key);
      expect(si).not.toBe(key);
      expect(si).toMatch(/[඀-෿]/);
      expect(translate("en", key)).toBe(key);
    }
  });
  it("translates the admission number sentence and keeps the number", () => {
    expect(translate("si", "Admission no. SKM-2027-001")).toContain("SKM-2027-001");
    expect(translate("si", "Admission no. SKM-2027-001")).toMatch(/[඀-෿]/);
  });
});
