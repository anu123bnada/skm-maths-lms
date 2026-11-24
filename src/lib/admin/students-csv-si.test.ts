import { describe, expect, it } from "vitest";

import { translate } from "./catalogue-core";

describe("student import messages in Sinhala", () => {
  const messages = [
    "Unknown grade “99”. Use 6 to 11.",
    "guardian_phone: Enter a phone number such as 0771234567 or +94771234567.",
    "Admission number SKM-1 is already used.",
    "Admission number SKM-1 appears more than once in the file.",
    "TEST Name looks like a student who already exists (same name, grade and guardian phone). Add them on the Add student screen if this is a different child.",
    "The header row needs full_name, grade, guardian_name and guardian_phone columns.",
    "The file has no student rows.",
  ];
  it("translates every message the import can produce and keeps the values", () => {
    for (const m of messages) {
      const si = translate("si", m);
      expect(si, m).not.toBe(m);
      expect(si, m).toMatch(/[඀-෿]/);
      expect(translate("en", m)).toBe(m);
    }
    expect(translate("si", messages[0]!)).toContain("99");
    expect(translate("si", messages[2]!)).toContain("SKM-1");
    expect(translate("si", messages[4]!)).toContain("TEST Name");
    expect(translate("si", messages[1]!).startsWith("guardian_phone: ")).toBe(true);
  });
});
