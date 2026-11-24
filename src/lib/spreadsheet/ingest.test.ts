import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { planMarksImport } from "@/lib/admin/marks-csv";

import {
  applyMapping,
  ingestPaste,
  ingestUpload,
  MARKS_TEMPLATE,
  STUDENTS_TEMPLATE,
  tableToCsv,
  templateBytes,
} from "./ingest";
import { writeXlsx } from "./xlsx";

const bytes = (s: string) => strToU8(s);

describe("ingestUpload", () => {
  it("reads csv and xlsx into the same table", () => {
    const csv = ingestUpload({ name: "m.csv", bytes: bytes("admission_no,marks\nSKM-1,18\n") });
    const xlsx = ingestUpload({
      name: "m.xlsx",
      bytes: writeXlsx("Marks", [
        ["admission_no", "marks"],
        ["SKM-1", "18"],
      ]),
    });
    expect(csv).toMatchObject({ ok: true, source: "csv" });
    expect(xlsx).toMatchObject({ ok: true, source: "xlsx" });
    expect(csv.ok && xlsx.ok && csv.table).toEqual(xlsx.ok && xlsx.table);
  });

  it("refuses legacy .xls, macro-style names, zip files that are not xlsx and binary csv", () => {
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]);
    expect(ingestUpload({ name: "a.xls", bytes: ole })).toEqual({
      ok: false,
      error: "unsupported_format",
    });
    const zip = zipSync({ "a.txt": bytes("x") });
    expect(ingestUpload({ name: "a.xlsm", bytes: zip })).toEqual({
      ok: false,
      error: "unsupported_format",
    });
    expect(ingestUpload({ name: "a.zip", bytes: zip })).toEqual({
      ok: false,
      error: "unsupported_format",
    });
    expect(ingestUpload({ name: "a.csv", bytes: new Uint8Array([97, 0, 98]) })).toEqual({
      ok: false,
      error: "binary_csv",
    });
    expect(ingestUpload({ name: "a.pdf", bytes: bytes("%PDF") })).toEqual({
      ok: false,
      error: "unsupported_format",
    });
    expect(ingestUpload({ name: "a.csv", bytes: new Uint8Array() })).toEqual({
      ok: false,
      error: "empty",
    });
  });

  it("does not execute or trust formula-looking cells: they stay plain text for the validators", () => {
    const upload = ingestUpload({
      name: "m.xlsx",
      bytes: writeXlsx("Marks", [
        ["admission_no", "marks"],
        ["SKM-1", "=1+1"],
      ]),
    });
    expect(upload.ok).toBe(true);
    if (!upload.ok) return;
    const plan = planMarksImport(
      tableToCsv(upload.table),
      [{ id: "s1", name: "A", admissionNo: "SKM-1" }],
      100,
    );
    expect(plan.entries).toHaveLength(0);
    expect(plan.problems[0]!.message).toMatch(/not a valid mark/);
  });
});

describe("column mapping and csv round-trip", () => {
  it("renames the chosen columns and leaves others", () => {
    const table = [
      ["Adm No", "Total", "Remarks"],
      ["SKM-1", "18", "good"],
    ];
    const mapped = applyMapping(table, { admission_no: "Adm No", marks: "Total", status: "Nope" });
    expect(mapped[0]).toEqual(["admission_no", "marks", "Remarks"]);
    const plan = planMarksImport(
      tableToCsv(mapped),
      [{ id: "s1", name: "A", admissionNo: "SKM-1" }],
      100,
    );
    expect(plan.problems).toEqual([]);
    expect(plan.entries[0]!.marks).toBe(18);
  });

  it("quotes commas, quotes and newlines", () => {
    expect(tableToCsv([["a,b", 'c"d', "e\nf"]])).toBe('"a,b","c""d","e\nf"');
  });
});

describe("templates", () => {
  it("download as a readable xlsx and csv with the right headers", () => {
    for (const kind of ["marks", "students"] as const) {
      const xlsx = templateBytes(kind, "xlsx");
      const read = ingestUpload({ name: xlsx.fileName, bytes: xlsx.body as Uint8Array });
      expect(read).toMatchObject({ ok: true, source: "xlsx" });
      const csv = templateBytes(kind, "csv");
      const parsed = ingestPaste(csv.body as string);
      expect(parsed.ok && parsed.table[0]).toEqual(
        (kind === "marks" ? MARKS_TEMPLATE : STUDENTS_TEMPLATE)[0],
      );
    }
  });
});
