import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { readXlsx, writeXlsx, XLSX_LIMITS } from "./xlsx";

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';

/** A minimal workbook whose sheet XML is supplied, plus any extra archive parts. */
function workbook(sheetData: string, extra: Record<string, Uint8Array> = {}, shared?: string) {
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8("<Types></Types>"),
    "xl/workbook.xml": strToU8(
      `<workbook ${NS} xmlns:r="x"><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      `<worksheet ${NS}><sheetData>${sheetData}</sheetData></worksheet>`,
    ),
    ...extra,
  };
  if (shared) files["xl/sharedStrings.xml"] = strToU8(`<sst ${NS}>${shared}</sst>`);
  return zipSync(files);
}

describe("readXlsx", () => {
  it("round-trips a generated workbook, escaping markup and keeping Sinhala", () => {
    const rows = [
      ["admission_no", "marks", "note"],
      ["SKM-1", "18", 'a < b & "c"'],
      ["SKM-2", "", "සිංහල"],
    ];
    expect(readXlsx(writeXlsx("Marks", rows))).toEqual({ ok: true, rows });
  });

  it("reads shared strings, numbers (rounded), inline strings and sparse cells", () => {
    const bytes = workbook(
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>' +
        '<row r="2"><c r="A2" t="inlineStr"><is><t>SKM-1</t></is></c><c r="B2"><v>72.5</v></c><c r="C2"><v>0.30000000000000004</v></c></row>',
      {},
      "<si><t>admission_no</t></si><si><r><t>mar</t></r><r><t>ks</t></r></si>",
    );
    expect(readXlsx(bytes)).toEqual({
      ok: true,
      rows: [
        ["admission_no", "", "marks"],
        ["SKM-1", "72.5", "0.3"],
      ],
    });
  });

  it("never evaluates formulas: only the stored value is used, as text", () => {
    const bytes = workbook(
      '<row r="1"><c r="A1" t="str"><f>HYPERLINK("http://evil","x")</f><v>=1+1</v></c><c r="B1"><f>SUM(A1:A9)</f></c></row>',
    );
    expect(readXlsx(bytes)).toEqual({ ok: true, rows: [["=1+1"]] });
  });

  it("rejects macros, external links and embedded objects", () => {
    expect(readXlsx(workbook("", { "xl/vbaProject.bin": strToU8("x") }))).toEqual({
      ok: false,
      error: "macros",
    });
    expect(
      readXlsx(workbook("", { "xl/externalLinks/externalLink1.xml": strToU8("<x/>") })),
    ).toEqual({ ok: false, error: "external_links" });
    expect(readXlsx(workbook("", { "xl/embeddings/oleObject1.bin": strToU8("x") })).ok).toBe(false);
    const macroTypes = zipSync({
      "[Content_Types].xml": strToU8(
        '<Types><Override ContentType="application/vnd.ms-excel.sheet.macroEnabled.main+xml"/></Types>',
      ),
      "xl/workbook.xml": strToU8(`<workbook ${NS}/>`),
    });
    expect(readXlsx(macroTypes)).toEqual({ ok: false, error: "macros" });
    const refs = zipSync({
      "[Content_Types].xml": strToU8("<Types/>"),
      "xl/workbook.xml": strToU8(
        `<workbook ${NS}><externalReferences><externalReference r:id="r"/></externalReferences></workbook>`,
      ),
    });
    expect(readXlsx(refs)).toEqual({ ok: false, error: "external_links" });
  });

  it("rejects DTD and entity declarations (XML bombs, XXE)", () => {
    const bomb = zipSync({
      "[Content_Types].xml": strToU8("<Types/>"),
      "xl/workbook.xml": strToU8(`<workbook ${NS}/>`),
      "xl/worksheets/sheet1.xml": strToU8(
        '<!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;">]><worksheet><sheetData><row><c t="inlineStr"><is><t>&lol2;</t></is></c></row></sheetData></worksheet>',
      ),
    });
    expect(readXlsx(bomb)).toEqual({ ok: false, error: "unsafe_xml" });
  });

  it("stops a decompression bomb at the cap", () => {
    // ~40 MB of zeros deflates to a few KB: far below the file limit, far above the entry limit.
    const huge = workbook("", { "xl/sharedStrings.xml": new Uint8Array(40_000_000) });
    expect(huge.length).toBeLessThan(XLSX_LIMITS.fileBytes);
    expect(readXlsx(huge)).toEqual({ ok: false, error: "decompression_limit" });
  });

  it("rejects oversize files, non-zip data, corrupt archives and too many entries", () => {
    expect(readXlsx(new Uint8Array(XLSX_LIMITS.fileBytes + 1))).toEqual({
      ok: false,
      error: "too_large",
    });
    expect(readXlsx(strToU8("admission_no,marks\n1,2"))).toEqual({ ok: false, error: "not_zip" });
    const valid = writeXlsx("A", [["a"]]);
    const corrupt = valid.slice(0, 40);
    expect(readXlsx(corrupt).ok).toBe(false);
    const many: Record<string, Uint8Array> = {};
    for (let i = 0; i < XLSX_LIMITS.entries + 5; i++) many[`junk/${i}.txt`] = strToU8("x");
    expect(readXlsx(zipSync(many))).toEqual({ ok: false, error: "too_many_entries" });
  });

  it("rejects too many rows and columns, and a missing sheet", () => {
    const rows = Array.from(
      { length: XLSX_LIMITS.rows + 5 },
      (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>1</v></c></row>`,
    ).join("");
    expect(readXlsx(workbook(rows))).toEqual({ ok: false, error: "too_many_rows" });
    expect(readXlsx(workbook('<row><c r="AZ1"><v>1</v></c></row>'))).toEqual({
      ok: false,
      error: "too_many_columns",
    });
    expect(
      readXlsx(
        zipSync({
          "[Content_Types].xml": strToU8("<Types/>"),
          "xl/workbook.xml": strToU8(`<workbook ${NS}/>`),
        }),
      ),
    ).toEqual({ ok: false, error: "no_sheet" });
  });

  it("truncates very long cells instead of failing", () => {
    const long = "x".repeat(5000);
    const result = readXlsx(writeXlsx("A", [[long]]));
    expect(result.ok && result.rows[0]![0]!.length).toBe(XLSX_LIMITS.cellChars);
  });
});
