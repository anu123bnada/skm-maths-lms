import { describe, expect, it } from "vitest";

import { analyseResults } from "./result-analytics";

describe("analyseResults", () => {
  it("returns null when there is nothing to analyse", () => {
    expect(analyseResults([])).toBeNull();
    expect(
      analyseResults([{ id: "x", title: "bad", examDate: "2026-11-01", marks: 5, maxMarks: 0 }]),
    ).toBeNull();
  });

  it("normalises papers with different maximum marks", () => {
    const a = analyseResults([
      { id: "1", title: "Daily 1", examDate: "2026-11-01", marks: 8, maxMarks: 10 },
      { id: "2", title: "Weekly 1", examDate: "2026-11-08", marks: 40, maxMarks: 100 },
    ])!;
    // 80% and 40%: average 60, not (8+40)/(10+100)
    expect(a.averagePercent).toBe(60);
    expect(a.highestPercent).toBe(80);
    expect(a.lowestPercent).toBe(40);
    expect(a.latest.title).toBe("Weekly 1");
    expect(a.latest.percent).toBe(40);
    expect(a.trend).toBe(-40);
    expect(a.history.map((h) => h.percent)).toEqual([80, 40]);
  });

  it("orders history by date and has no trend for a single paper", () => {
    const a = analyseResults([
      { id: "b", title: "Later", examDate: "2026-12-01", marks: 70, maxMarks: 100 },
      { id: "a", title: "Earlier", examDate: "2026-11-01", marks: 50, maxMarks: 100 },
    ])!;
    expect(a.history.map((h) => h.id)).toEqual(["a", "b"]);
    expect(a.trend).toBe(20);
    expect(
      analyseResults([{ id: "z", title: "One", examDate: "2026-11-01", marks: 1, maxMarks: 2 }])!
        .trend,
    ).toBeNull();
  });

  it("ignores impossible rows (marks above the maximum, negative marks)", () => {
    const a = analyseResults([
      { id: "1", title: "ok", examDate: "2026-11-01", marks: 50, maxMarks: 100 },
      { id: "2", title: "over", examDate: "2026-11-02", marks: 120, maxMarks: 100 },
      { id: "3", title: "neg", examDate: "2026-11-03", marks: -1, maxMarks: 100 },
    ])!;
    expect(a.count).toBe(1);
    expect(a.averagePercent).toBe(50);
  });

  it("counts a genuine zero", () => {
    const a = analyseResults([
      { id: "1", title: "zero", examDate: "2026-11-01", marks: 0, maxMarks: 20 },
      { id: "2", title: "full", examDate: "2026-11-02", marks: 20, maxMarks: 20 },
    ])!;
    expect(a.averagePercent).toBe(50);
    expect(a.lowestPercent).toBe(0);
  });
});
