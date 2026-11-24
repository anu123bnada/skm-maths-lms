import { strToU8, Unzip, UnzipInflate, zipSync } from "fflate";

/**
 * A deliberately small .xlsx reader and writer. A spreadsheet upload is untrusted input, so this
 * reads only what an import needs (cell TEXT of the first sheet) and refuses everything else:
 *
 *  - size limits on the file, the number of archive entries, each entry and the total, enforced
 *    WHILE inflating (a lying archive header cannot grow memory past the cap);
 *  - macros (vbaProject, .bin parts), external links, embedded objects and DTD/entity declarations
 *    are rejected, never ignored;
 *  - formulas are never evaluated: a formula cell contributes only the value stored in the file,
 *    as plain text;
 *  - no XML parser with entity expansion is used (cells are read with bounded patterns).
 */
export const XLSX_LIMITS = {
  fileBytes: 2_000_000,
  entries: 100,
  entryBytes: 8_000_000,
  totalBytes: 20_000_000,
  rows: 1001,
  columns: 40,
  cellChars: 500,
  sharedStrings: 100_000,
} as const;

export type XlsxError =
  | "not_zip"
  | "too_large"
  | "too_many_entries"
  | "decompression_limit"
  | "macros"
  | "external_links"
  | "unsafe_xml"
  | "no_sheet"
  | "too_many_rows"
  | "too_many_columns"
  | "corrupt";

export type XlsxResult = { ok: true; rows: string[][] } | { ok: false; error: XlsxError };

const FORBIDDEN_PART =
  /(^|\/)(vbaProject[^/]*|[^/]*\.bin|activeX\/.*|embeddings\/.*|externalLinks\/.*)$/i;
const wanted = (name: string) =>
  name === "xl/workbook.xml" ||
  name === "xl/_rels/workbook.xml.rels" ||
  name === "xl/sharedStrings.xml" ||
  name === "[Content_Types].xml" ||
  /^xl\/worksheets\/sheet\d+\.xml$/.test(name);

export function isZip(bytes: Uint8Array): boolean {
  return (
    bytes.length > 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

class Limit extends Error {
  constructor(public code: XlsxError) {
    super(code);
  }
}

/** Streams the archive, inflating only the parts an import needs, under hard caps. */
function extract(bytes: Uint8Array): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  let entries = 0;
  let total = 0;
  // The first problem wins: later errors (fflate reports one after terminate()) must not hide it.
  let failure: XlsxError | null = null;
  const fail = (code: XlsxError) => {
    failure ??= code;
  };
  const unzip = new Unzip();
  unzip.register(UnzipInflate);
  unzip.onfile = (file) => {
    if (failure) return;
    entries += 1;
    if (entries > XLSX_LIMITS.entries) return fail("too_many_entries");
    if (FORBIDDEN_PART.test(file.name)) {
      return fail(/externalLinks/i.test(file.name) ? "external_links" : "macros");
    }
    if (!wanted(file.name)) return; // never inflated
    const chunks: Uint8Array[] = [];
    let size = 0;
    file.ondata = (error, chunk, final) => {
      if (failure) return;
      if (error) return fail("corrupt");
      size += chunk.length;
      total += chunk.length;
      if (size > XLSX_LIMITS.entryBytes || total > XLSX_LIMITS.totalBytes) {
        fail("decompression_limit");
        file.terminate();
        return;
      }
      chunks.push(chunk);
      if (final) {
        const joined = new Uint8Array(size);
        let offset = 0;
        for (const c of chunks) {
          joined.set(c, offset);
          offset += c.length;
        }
        files.set(file.name, joined);
      }
    };
    file.start();
  };
  try {
    // Small pieces, so the caps are checked long before a large entry is fully inflated.
    for (let i = 0; i < bytes.length && !failure; i += 16_384) {
      unzip.push(bytes.subarray(i, i + 16_384), i + 16_384 >= bytes.length);
    }
  } catch {
    fail("corrupt");
  }
  if (failure) throw new Limit(failure);
  return files;
}

const text = (b: Uint8Array | undefined) =>
  b ? new TextDecoder("utf-8", { fatal: false }).decode(b) : "";

const ENTITY = /&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/gi;
function decode(s: string): string {
  return s.replace(ENTITY, (_m, e: string) => {
    const lower = e.toLowerCase();
    if (lower === "amp") return "&";
    if (lower === "lt") return "<";
    if (lower === "gt") return ">";
    if (lower === "quot") return '"';
    if (lower === "apos") return "'";
    const code = lower.startsWith("#x")
      ? parseInt(lower.slice(2), 16)
      : parseInt(lower.slice(1), 10);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
      ? String.fromCodePoint(code)
      : "";
  });
}

function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? "";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function sharedStrings(xml: string): string[] {
  const out: string[] = [];
  const item = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m: RegExpExecArray | null;
  while ((m = item.exec(xml))) {
    if (out.length >= XLSX_LIMITS.sharedStrings) throw new Limit("decompression_limit");
    // Rich text is several <t> runs; phonetic hints (<rPh>) are not part of the value.
    const body = m[1]!.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
    let value = "";
    const run = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let r: RegExpExecArray | null;
    while ((r = run.exec(body))) value += decode(r[1]!);
    out.push(value.slice(0, XLSX_LIMITS.cellChars));
  }
  return out;
}

function firstSheetPath(files: Map<string, Uint8Array>): string | null {
  const workbook = text(files.get("xl/workbook.xml"));
  const rels = text(files.get("xl/_rels/workbook.xml.rels"));
  const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(workbook)?.[1];
  if (rid) {
    for (const rel of rels.matchAll(/<Relationship\b[^>]*>/g)) {
      const tag = rel[0];
      if (new RegExp(`\\bId="${rid.replace(/[^\w]/g, "")}"`).test(tag)) {
        const target = /\bTarget="([^"]+)"/.exec(tag)?.[1];
        if (target && !/^[a-z]+:/i.test(target)) {
          const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
          if (files.has(path)) return path;
        }
      }
    }
  }
  return files.has("xl/worksheets/sheet1.xml") ? "xl/worksheets/sheet1.xml" : null;
}

export function readXlsx(bytes: Uint8Array): XlsxResult {
  if (bytes.length > XLSX_LIMITS.fileBytes) return { ok: false, error: "too_large" };
  if (!isZip(bytes)) return { ok: false, error: "not_zip" };
  try {
    const files = extract(bytes);
    const contentTypes = text(files.get("[Content_Types].xml"));
    if (/macroEnabled|vbaProject|ms-office\.vbaProject/i.test(contentTypes)) {
      return { ok: false, error: "macros" };
    }
    const workbook = text(files.get("xl/workbook.xml"));
    if (/<externalReferences\b/.test(workbook)) return { ok: false, error: "external_links" };
    for (const [name, data] of files) {
      if (name.endsWith(".xml") || name.endsWith(".rels")) {
        if (/<!DOCTYPE|<!ENTITY/i.test(text(data))) return { ok: false, error: "unsafe_xml" };
      }
    }
    const sheetPath = firstSheetPath(files);
    if (!sheetPath) return { ok: false, error: "no_sheet" };

    const strings = sharedStrings(text(files.get("xl/sharedStrings.xml")));
    const sheet = text(files.get(sheetPath));
    const rows: string[][] = [];
    const rowPattern = /<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;
    let rm: RegExpExecArray | null;
    while ((rm = rowPattern.exec(sheet))) {
      if (rows.length >= XLSX_LIMITS.rows) return { ok: false, error: "too_many_rows" };
      const cells: string[] = [];
      const body = rm[1] ?? "";
      const cellPattern = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
      let cm: RegExpExecArray | null;
      let next = 0;
      while ((cm = cellPattern.exec(body))) {
        const attrs = cm[1]!;
        const inner = cm[2] ?? "";
        const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
        const index = ref ? columnIndex(ref) : next;
        if (index >= XLSX_LIMITS.columns) return { ok: false, error: "too_many_columns" };
        next = index + 1;
        const type = /\bt="([^"]+)"/.exec(attrs)?.[1] ?? "n";
        // A formula's <f> is never read or run: only the stored result <v> counts, as text.
        const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        let value = "";
        if (type === "s") value = strings[Number(v)] ?? "";
        else if (type === "inlineStr") {
          const parts = [...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decode(t[1]!));
          value = parts.join("");
        } else if (type === "str") value = v === undefined ? "" : decode(v);
        else if (type === "b") value = v === "1" ? "TRUE" : "FALSE";
        else if (type === "e") value = "";
        else if (v !== undefined) {
          const n = Number(v);
          value = Number.isFinite(n) ? String(Math.round(n * 100) / 100) : "";
        }
        cells[index] = value.trim().slice(0, XLSX_LIMITS.cellChars);
      }
      for (let i = 0; i < cells.length; i++) cells[i] ??= "";
      rows.push(cells);
    }
    const trimmed = rows
      .map((r) => {
        let end = r.length;
        while (end > 0 && (r[end - 1] ?? "") === "") end -= 1;
        return r.slice(0, end);
      })
      .filter((r) => r.length > 0);
    return { ok: true, rows: trimmed };
  } catch (error) {
    return { ok: false, error: error instanceof Limit ? error.code : "corrupt" };
  }
}

// --- writing (templates) -----------------------------------------------------------------------

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function columnName(index: number): string {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** Builds a plain workbook (one sheet, text cells only, no formulas, no macros). */
export function writeXlsx(sheetName: string, rows: string[][]): Uint8Array {
  const sheetRows = rows
    .map(
      (row, r) =>
        `<row r="${r + 1}">${row
          .map(
            (value, c) =>
              `<c r="${columnName(c)}${r + 1}" t="inlineStr"><is><t>${esc(value)}</t></is></c>`,
          )
          .join("")}</row>`,
    )
    .join("");
  const files = {
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`,
    ),
  };
  return zipSync(files);
}
