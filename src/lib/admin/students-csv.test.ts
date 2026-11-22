import { describe, expect, it } from "vitest";

import { planStudentImport, type ExistingStudents } from "./students-csv";

const G10 = "11111111-1111-4111-8111-111111111111";
const G9 = "22222222-2222-4222-8222-222222222222";
const YEAR = "33333333-3333-4333-8333-333333333333";
const grades = [
  { value: G10, label: "Grade 10" },
  { value: G9, label: "Grade 9" },
];
const none: ExistingStudents = { admissionNos: new Set(), duplicateKeys: new Set() };
const head = "full_name,grade,guardian_name,guardian_phone,admission_no\n";

describe("planStudentImport", () => {
  it("reads valid rows and maps grades", () => {
    const p = planStudentImport(
      head + "Nimal Perera,Grade 10,Kamal,0771234567,SKM-1\nSunil,9,Amara,0712345678,",
      grades,
      YEAR,
      none,
    );
    expect(p.problems).toEqual([]);
    expect(p.rows.map((r) => [r.full_name, r.grade_id])).toEqual([
      ["Nimal Perera", G10],
      ["Sunil", G9],
    ]);
  });
  it("needs the required header columns", () => {
    const p = planStudentImport("full_name,grade\nA,10", grades, YEAR, none);
    expect(p.problems[0]!.line).toBe(1);
    expect(p.rows).toEqual([]);
  });
  it("rejects unknown grade, missing guardian phone and bad admission", () => {
    const p = planStudentImport(
      head + "A,12,K,0771234567,\nB,10,K,,\nC,10,K,0771234567,bad id!",
      grades,
      YEAR,
      none,
    );
    expect(p.problems.map((x) => x.line)).toEqual([2, 3, 4]);
    expect(p.rows).toEqual([]);
  });
  it("detects duplicates in the file and against existing students", () => {
    const existing: ExistingStudents = {
      admissionNos: new Set(["skm-9"]),
      duplicateKeys: new Set([`old child|${G10}|0771234567`]),
    };
    const p = planStudentImport(
      head +
        "A,10,K,0771234567,SKM-1\nB,10,K,0771234567,SKM-1\nC,10,K,0771234567,SKM-9\nOld Child,10,K,0771234567,\nA,10,K,0771234567,",
      grades,
      YEAR,
      existing,
    );
    expect(p.rows).toHaveLength(1);
    expect(p.problems.map((x) => x.line)).toEqual([3, 4, 5, 6]);
  });
  it("handles empty and oversize input", () => {
    expect(planStudentImport("", grades, YEAR, none).problems).toHaveLength(1);
    expect(planStudentImport("x".repeat(300_000), grades, YEAR, none).problems[0]!.line).toBe(0);
  });
});
