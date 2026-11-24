import { describe, expect, it } from "vitest";

import { parseCsv, planMarksImport, type RosterEntry } from "./marks-csv";

const roster: RosterEntry[] = [
  { id: "s1", name: "TEST Amara", admissionNo: "SKM-001" },
  { id: "s2", name: "TEST Kasun", admissionNo: "SKM-002" },
  { id: "s3", name: "TEST Nimali", admissionNo: "SKM-003" },
  { id: "s4", name: "TEST No Number", admissionNo: null },
];

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, CRLF, BOM and blank lines", () => {
    const rows = parseCsv(
      '﻿admission_no,marks,note\r\nSKM-001,"72.5","said ""hi"", twice"\r\n\r\nSKM-002,40,\r\n',
    );
    expect(rows).toEqual([
      ["admission_no", "marks", "note"],
      ["SKM-001", "72.5", 'said "hi", twice'],
      ["SKM-002", "40", ""],
    ]);
  });

  it("detects semicolon and tab delimiters", () => {
    expect(parseCsv("a;b\n1;2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
    expect(parseCsv("a\tb\n1\t2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("planMarksImport", () => {
  it("matches by admission number and accepts graded, absent and not-submitted rows", () => {
    const plan = planMarksImport(
      "Admission No,Marks,Status\nskm-001,18,\nSKM-002,,absent\nSKM-003,,not_submitted\n",
      roster,
      20,
    );
    expect(plan.problems).toEqual([]);
    expect(plan.entries.map((e) => [e.studentId, e.status, e.marks])).toEqual([
      ["s1", "graded", 18],
      ["s2", "absent", null],
      ["s3", "not_submitted", null],
    ]);
    expect(plan.missingFromFile).toEqual(["TEST No Number"]);
  });

  it("keeps a genuine zero distinct from absent", () => {
    const plan = planMarksImport("admission_no,marks\nSKM-001,0\nSKM-002,AB\n", roster, 20);
    expect(plan.problems).toEqual([]);
    expect(plan.entries.find((e) => e.studentId === "s1")).toMatchObject({
      status: "graded",
      marks: 0,
    });
    expect(plan.entries.find((e) => e.studentId === "s2")).toMatchObject({
      status: "absent",
      marks: null,
    });
  });

  it("reports every problem with its line and imports nothing silently", () => {
    const plan = planMarksImport(
      [
        "admission_no,marks,status",
        "SKM-001,25,",
        "SKM-999,10,",
        "SKM-002,abc,",
        "SKM-002,10,",
        "SKM-003,5,absent",
        ",7,",
        "SKM-001,3,",
      ].join("\n"),
      roster,
      20,
    );
    expect(plan.problems.map((p) => p.line)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(plan.problems[0]!.message).toMatch(/more than the maximum of 20/);
    expect(plan.problems[1]!.message).toMatch(/SKM-999/);
    expect(plan.problems[2]!.message).toMatch(/not a valid mark/);
    // A student who appears twice is ambiguous, so the second line is refused even though the
    // first one was itself invalid.
    expect(plan.problems[3]!.message).toMatch(/more than once/);
    expect(plan.problems[4]!.message).toMatch(/must not have marks/);
    expect(plan.problems[5]!.message).toMatch(/Missing admission number/);
    expect(plan.problems[6]!.message).toMatch(/more than once/);
    expect(plan.entries).toEqual([]);
  });

  it("does not match by name and ignores students without an admission number", () => {
    const plan = planMarksImport("admission_no,marks\nTEST Amara,10\n", roster, 20);
    expect(plan.entries).toEqual([]);
    expect(plan.problems).toHaveLength(1);
  });

  it("requires the right header, bounds the size and rejects an empty file", () => {
    expect(planMarksImport("name,score\nx,1", roster, 20).problems[0]!.message).toMatch(
      /header row/,
    );
    expect(planMarksImport("", roster, 20).problems[0]!.message).toMatch(/empty/);
    expect(planMarksImport("a".repeat(200_001), roster, 20).problems[0]!.message).toMatch(
      /too large/,
    );
    const many =
      "admission_no,marks\n" + Array.from({ length: 1001 }, (_, i) => `X${i},1`).join("\n");
    expect(planMarksImport(many, roster, 20).problems[0]!.message).toMatch(/Too many rows/);
  });

  it("reads an optional feedback column and refuses an over-long note", () => {
    const roster = [{ id: "s1", name: "A", admissionNo: "SKM-1" }];
    const nl = String.fromCharCode(10);
    const ok = planMarksImport(
      ["admission_no,marks,feedback", "SKM-1,18,Good work"].join(nl),
      roster,
      20,
    );
    expect(ok.problems).toEqual([]);
    expect(ok.entries[0]!.feedback).toBe("Good work");
    const none = planMarksImport(["admission_no,marks", "SKM-1,18"].join(nl), roster, 20);
    expect(none.entries[0]!.feedback).toBeNull();
    const long = planMarksImport(
      ["admission_no,marks,feedback", `SKM-1,18,${"x".repeat(501)}`].join(nl),
      roster,
      20,
    );
    expect(long.problems[0]!.message).toMatch(/500/);
  });
});
