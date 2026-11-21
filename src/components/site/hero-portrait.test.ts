import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { HERO_PORTRAIT_SRC } from "./hero-portrait";

describe("hero portrait asset", () => {
  const file = readFileSync(join(process.cwd(), "public", HERO_PORTRAIT_SRC));

  it("is the supplied PNG with an alpha channel", () => {
    expect(file.subarray(1, 4).toString()).toBe("PNG");
    expect(file[25]).toBe(6); // colour type 6 = RGBA, so the background is transparent
  });

  it("keeps the supplied proportions used for the layout", () => {
    expect(file.readUInt32BE(16)).toBe(1377);
    expect(file.readUInt32BE(20)).toBe(1142);
  });
});
