import { describe, expect, it } from "vitest";

import { colomboMonthStart, summariseMonth } from "./finance-summary";

describe("summariseMonth", () => {
  it("bills only non-void, non-waived invoices and counts verified money as collected", () => {
    const s = summariseMonth([
      { amountLkr: 2500, status: "paid", verifiedLkr: 2500 },
      { amountLkr: 2500, status: "pending_review", verifiedLkr: 1000 },
      { amountLkr: 2500, status: "unpaid", verifiedLkr: 0 },
      { amountLkr: 2500, status: "waived", verifiedLkr: 0 },
      { amountLkr: 2500, status: "void", verifiedLkr: 0 },
    ]);
    expect(s).toEqual({
      invoices: 3,
      billedLkr: 7500,
      collectedLkr: 3500,
      outstandingLkr: 4000,
      waivedLkr: 2500,
      collectedPercent: 47,
    });
  });

  it("has no percentage when nothing is billed", () => {
    expect(summariseMonth([]).collectedPercent).toBeNull();
  });
});

describe("colomboMonthStart", () => {
  it("uses the Sri Lanka calendar (UTC+5:30)", () => {
    // 30 Nov 2026 20:00 UTC is already 1 Dec in Colombo.
    expect(colomboMonthStart(new Date("2026-11-30T20:00:00Z"))).toBe("2026-12-01");
    expect(colomboMonthStart(new Date("2026-11-30T18:00:00Z"))).toBe("2026-11-01");
  });
});
