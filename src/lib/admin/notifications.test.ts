import { describe, expect, it } from "vitest";

import { maskAddress, reasonLabel } from "./notifications";

describe("maskAddress", () => {
  it("keeps only the last three digits of a phone number", () => {
    expect(maskAddress("0771234567")).toBe("•••••••567");
    expect(maskAddress("+94 77 123 4567")).toBe("•••••••567");
    expect(maskAddress("0771234567")).not.toContain("77123");
  });
  it("keeps the first letter and the domain of an email", () => {
    expect(maskAddress("parent@example.com")).toBe("p***@example.com");
  });
  it("never leaks a very short value", () => {
    expect(maskAddress("123")).toBe("***");
  });
});

describe("reasonLabel", () => {
  it("explains known reasons and passes unknown ones through", () => {
    expect(reasonLabel(null)).toBeNull();
    expect(reasonLabel("no_consent")).toMatch(/agreed/);
    expect(reasonLabel("weird")).toBe("weird");
  });
});
