import { describe, expect, it } from "vitest";

import { summariseAttendance, summariseBilling, summarisePractice } from "./student-360-summary";

describe("summariseAttendance", () => {
  it("leaves excused sessions out of the rate and counts the current absence streak", () => {
    const s = summariseAttendance([
      { status: "present", date: "2026-11-01" },
      { status: "late", date: "2026-11-08" },
      { status: "absent", date: "2026-11-15" },
      { status: "excused", date: "2026-11-18" },
      { status: "absent", date: "2026-11-22" },
    ]);
    expect(s).toMatchObject({ marked: 5, present: 1, late: 1, absent: 2, excused: 1 });
    expect(s.ratePercent).toBe(50); // (1 + 1) / (1 + 1 + 2)
    expect(s.currentAbsentStreak).toBe(2); // the excused session does not break the run
  });

  it("has no rate when nothing countable is marked", () => {
    expect(summariseAttendance([]).ratePercent).toBeNull();
    expect(summariseAttendance([{ status: "excused", date: "2026-11-01" }]).ratePercent).toBeNull();
  });

  it("a present session ends the absence streak", () => {
    const s = summariseAttendance([
      { status: "absent", date: "2026-11-01" },
      { status: "present", date: "2026-11-08" },
    ]);
    expect(s.currentAbsentStreak).toBe(0);
  });
});

describe("summariseBilling", () => {
  it("counts only what is still owed on open invoices", () => {
    const s = summariseBilling([
      { billingMonth: "2026-11-01", amountLkr: 2500, status: "paid", verifiedLkr: 2500 },
      { billingMonth: "2026-12-01", amountLkr: 2500, status: "pending_review", verifiedLkr: 1000 },
      { billingMonth: "2027-01-01", amountLkr: 2500, status: "unpaid", verifiedLkr: 0 },
      { billingMonth: "2027-02-01", amountLkr: 2500, status: "waived", verifiedLkr: 0 },
      { billingMonth: "2027-03-01", amountLkr: 2500, status: "void", verifiedLkr: 0 },
    ]);
    expect(s).toEqual({ invoices: 4, outstandingLkr: 4000, openInvoices: 2, paid: 1, waived: 1 });
  });
});

describe("summarisePractice", () => {
  it("averages MCQ marks over finished attempts only", () => {
    const s = summarisePractice([
      { status: "graded", autoScore: 1, autoMax: 2 },
      { status: "submitted", autoScore: 3, autoMax: 4 },
      { status: "in_progress", autoScore: 0, autoMax: 5 },
    ]);
    expect(s).toEqual({
      finished: 2,
      inProgress: 1,
      mcqPercent: 67,
      mcqScored: 4,
      mcqAvailable: 6,
    });
  });

  it("has no percentage before any attempt is finished", () => {
    expect(summarisePractice([]).mcqPercent).toBeNull();
  });
});
