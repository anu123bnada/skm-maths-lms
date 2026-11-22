import { describe, expect, it } from "vitest";

import {
  examKindFor,
  isCounted,
  passed,
  percentOf,
  percentTrend,
  summarise,
  type MarkEntry,
} from "./paper-marks";

const g = (marks: number, maxMarks: number, passMarks?: number): MarkEntry => ({
  status: "graded",
  marks,
  maxMarks,
  passMarks,
});
const absent: MarkEntry = { status: "absent", marks: null, maxMarks: 50 };
const missing: MarkEntry = { status: "not_submitted", marks: null, maxMarks: 50 };

describe("percentOf and isCounted", () => {
  it("normalises against each paper's own maximum", () => {
    expect(percentOf(g(15, 20))).toBe(75);
    expect(percentOf(g(75, 100))).toBe(75);
    expect(percentOf(g(1, 3))).toBe(33.33);
  });
  it("counts a graded zero but never absent or not submitted", () => {
    expect(percentOf(g(0, 50))).toBe(0);
    expect(percentOf(absent)).toBeNull();
    expect(percentOf(missing)).toBeNull();
    expect(isCounted(g(0, 50))).toBe(true);
  });
  it("refuses impossible values rather than skewing an average", () => {
    expect(percentOf(g(60, 50))).toBeNull();
    expect(percentOf(g(-1, 50))).toBeNull();
    expect(percentOf(g(5, 0))).toBeNull();
    expect(percentOf({ status: "graded", marks: null, maxMarks: 50 })).toBeNull();
  });
});

describe("passed", () => {
  it("compares with the pass mark, inclusive", () => {
    expect(passed(g(20, 50, 20))).toBe(true);
    expect(passed(g(19.5, 50, 20))).toBe(false);
  });
  it("is unknown without a pass mark or a real mark", () => {
    expect(passed(g(30, 50))).toBeNull();
    expect(passed({ ...absent, passMarks: 20 })).toBeNull();
  });
});

describe("summarise", () => {
  it("excludes absent and not submitted from every statistic but reports them", () => {
    const s = summarise([g(40, 50, 20), g(10, 50, 20), absent, missing]);
    expect(s).toMatchObject({
      total: 4,
      graded: 2,
      absent: 1,
      notSubmitted: 1,
      averagePercent: 50,
      highestPercent: 80,
      lowestPercent: 20,
      passEvaluated: 2,
      passed: 1,
      passRatePercent: 50,
    });
  });
  it("includes a real zero in the average", () => {
    expect(summarise([g(0, 50), g(50, 50)]).averagePercent).toBe(50);
  });
  it("mixes papers with different maximums as percentages", () => {
    const s = summarise([g(15, 20), g(40, 100)]);
    expect(s.averagePercent).toBe(57.5); // (75 + 40) / 2
    expect(s.weightedPercent).toBe(45.83); // 55 / 120
  });
  it("returns nulls, not NaN, when nothing is graded", () => {
    expect(summarise([absent, missing])).toMatchObject({
      graded: 0,
      averagePercent: null,
      weightedPercent: null,
      highestPercent: null,
      lowestPercent: null,
      passRatePercent: null,
    });
    expect(summarise([]).averagePercent).toBeNull();
  });
  it("leaves the pass rate empty when no paper has a pass mark", () => {
    expect(summarise([g(30, 50)]).passRatePercent).toBeNull();
  });
});

describe("percentTrend", () => {
  it("orders by date and drops papers that were not sat", () => {
    const trend = percentTrend([
      { ...g(40, 100), date: "2026-11-20" },
      { ...absent, date: "2026-11-10" },
      { ...g(15, 20), date: "2026-11-01" },
    ]);
    expect(trend).toEqual([
      { date: "2026-11-01", percent: 75 },
      { date: "2026-11-20", percent: 40 },
    ]);
  });
});

describe("examKindFor", () => {
  it("keeps the legacy kind sensible", () => {
    expect(examKindFor("term")).toBe("term_test");
    expect(examKindFor("daily")).toBe("monthly_paper");
  });
});
