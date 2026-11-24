import { describe, expect, it } from "vitest";

import { competitionRanks, RANKED_TYPES, recomputePaperRanks } from "./ranks";

describe("competitionRanks", () => {
  it("ranks by marks, ties share a rank and the next is skipped", () => {
    const ranks = competitionRanks([
      { id: "a", marks: 80 },
      { id: "b", marks: 95 },
      { id: "c", marks: 80 },
      { id: "d", marks: 40 },
      { id: "e", marks: null },
    ]);
    expect(Object.fromEntries(ranks)).toEqual({ b: 1, a: 2, c: 2, d: 4 });
  });
  it("gives a zero a rank (a zero is a real mark) but not an absent student", () => {
    const ranks = competitionRanks([
      { id: "a", marks: 0 },
      { id: "b", marks: null },
    ]);
    expect(Object.fromEntries(ranks)).toEqual({ a: 1 });
  });
  it("only monthly and term papers are ranked", () => {
    expect(RANKED_TYPES).toEqual(["monthly", "term"]);
  });
});

describe("recomputePaperRanks", () => {
  const fake = (rows: Record<string, unknown>[]) => {
    const updates: { id: string; rank: number | null }[] = [];
    const db = {
      from: () => ({
        select: () => ({
          eq: () => ({ eq: () => ({ eq: async () => ({ data: rows }) }) }),
        }),
        update: (v: { class_rank: number | null }) => ({
          eq: async (_c: string, id: string) => {
            updates.push({ id, rank: v.class_rank });
            return {};
          },
        }),
      }),
    };
    return { db, updates };
  };
  const paper = { classId: "c", title: "t", examDate: "2026-11-20" };
  const row = (id: string, marks: number | null, extra = {}) => ({
    id,
    marks,
    mark_status: "graded",
    is_published: true,
    assessment_type: "monthly",
    class_rank: null,
    ...extra,
  });

  it("stores ranks for published graded rows of a monthly paper and clears the others", async () => {
    const { db, updates } = fake([
      row("a", 70),
      row("b", 90),
      row("c", 50, { is_published: false, class_rank: 3 }),
      row("d", null, { mark_status: "absent" }),
    ]);
    await recomputePaperRanks(db as never, paper);
    expect(updates).toEqual(
      expect.arrayContaining([
        { id: "b", rank: 1 },
        { id: "a", rank: 2 },
        { id: "c", rank: null },
      ]),
    );
    expect(updates.find((u) => u.id === "d")).toBeUndefined();
  });
  it("leaves daily and weekly papers without ranks", async () => {
    const { db, updates } = fake([row("a", 70, { assessment_type: "weekly", class_rank: 1 })]);
    await recomputePaperRanks(db as never, paper);
    expect(updates).toEqual([{ id: "a", rank: null }]);
  });
});
