import { parseCsv } from "@/lib/admin/marks-csv";

import { isZip, readXlsx, writeXlsx, XLSX_LIMITS, type XlsxError } from "./xlsx";

/**
 * Turns an uploaded file or pasted text into a plain table of strings, for the import screens.
 * Everything here is pure (no server imports) so it is unit-tested; the actions call it.
 */
export type IngestError = "unsupported_format" | "empty" | "binary_csv" | "too_large" | XlsxError;

export type Ingested =
  | { ok: true; source: "csv" | "xlsx" | "paste"; fileName: string | null; table: string[][] }
  | { ok: false; error: IngestError };

/** Messages for staff, English source text (translated by the action). */
export const INGEST_MESSAGE: Record<IngestError, string> = {
  unsupported_format:
    "Only .csv and .xlsx files can be imported (not .xls, .xlsm, .ods or others).",
  empty: "The file is empty.",
  binary_csv: "That file is not a text CSV. Save it as CSV or XLSX and try again.",
  too_large: "The file is too large (limit 2 MB).",
  not_zip: "That is not a valid .xlsx file.",
  too_many_entries: "That .xlsx file is not a normal workbook (too many parts).",
  decompression_limit: "That .xlsx file expands to far more data than a mark sheet needs.",
  macros: "Workbooks with macros are not accepted. Save a plain .xlsx without macros.",
  external_links: "Workbooks with links to other files are not accepted.",
  unsafe_xml: "That .xlsx file contains unsafe content and was not read.",
  no_sheet: "No worksheet was found in that .xlsx file.",
  too_many_rows: "Too many rows (limit 1000).",
  too_many_columns: "Too many columns (limit 40).",
  corrupt: "That file could not be read. It may be damaged.",
};

const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0]; // legacy .xls / .doc containers

export function ingestUpload(input: { name: string; bytes: Uint8Array }): Ingested {
  const name = input.name.slice(0, 200);
  const lower = name.toLowerCase();
  const { bytes } = input;
  if (bytes.length === 0) return { ok: false, error: "empty" };
  if (bytes.length > XLSX_LIMITS.fileBytes) return { ok: false, error: "too_large" };
  if (OLE_MAGIC.every((b, i) => bytes[i] === b)) return { ok: false, error: "unsupported_format" };

  if (isZip(bytes)) {
    if (!lower.endsWith(".xlsx")) return { ok: false, error: "unsupported_format" };
    const parsed = readXlsx(bytes);
    if (!parsed.ok) return parsed;
    if (parsed.rows.length === 0) return { ok: false, error: "empty" };
    return { ok: true, source: "xlsx", fileName: name, table: parsed.rows };
  }
  if (!(lower.endsWith(".csv") || lower.endsWith(".txt"))) {
    return { ok: false, error: "unsupported_format" };
  }
  if (bytes.includes(0)) return { ok: false, error: "binary_csv" };
  const table = parseCsv(new TextDecoder("utf-8").decode(bytes));
  if (table.length === 0) return { ok: false, error: "empty" };
  return { ok: true, source: "csv", fileName: name, table };
}

export function ingestPaste(text: string): Ingested {
  if (text.trim() === "") return { ok: false, error: "empty" };
  const table = parseCsv(text);
  if (table.length === 0) return { ok: false, error: "empty" };
  return { ok: true, source: "paste", fileName: null, table };
}

const csvCell = (value: string) =>
  /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

/** Quotes a table back into CSV text, so every source goes through the same validation. */
export function tableToCsv(table: string[][]): string {
  return table.map((row) => row.map(csvCell).join(",")).join("\n");
}

/**
 * Column mapping: `mapping` says, for each field the importer understands, which column of the
 * file holds it (by its header text). The header row is rewritten so the field's own name is used.
 * Unknown or missing choices are ignored, never guessed.
 */
export function applyMapping(
  table: string[][],
  mapping: Record<string, string | undefined>,
): string[][] {
  const header = table[0];
  if (!header) return table;
  const next = header.map((h) => h);
  for (const [field, chosen] of Object.entries(mapping)) {
    if (!chosen) continue;
    const index = header.findIndex((h) => h === chosen);
    if (index >= 0) next[index] = field;
  }
  return [next, ...table.slice(1)];
}

// --- templates ---------------------------------------------------------------------------------

export const MARKS_TEMPLATE: string[][] = [
  ["admission_no", "marks", "status", "feedback"],
  ["SKM-2027-001", "18", "", "Good work"],
  ["SKM-2027-002", "", "absent", ""],
  ["SKM-2027-003", "", "not_submitted", ""],
];

export const STUDENTS_TEMPLATE: string[][] = [
  [
    "full_name",
    "grade",
    "guardian_name",
    "guardian_phone",
    "admission_no",
    "school",
    "student_phone",
    "guardian_relationship",
    "guardian_whatsapp",
    "guardian_email",
  ],
  [
    "Example Student",
    "10",
    "Example Guardian",
    "0771234567",
    "SKM-2027-001",
    "Example School",
    "",
    "mother",
    "",
    "",
  ],
];

export function templateBytes(
  kind: "marks" | "students",
  format: "xlsx" | "csv",
): { body: Uint8Array | string; contentType: string; fileName: string } {
  const table = kind === "marks" ? MARKS_TEMPLATE : STUDENTS_TEMPLATE;
  const base = kind === "marks" ? "marks-template" : "students-template";
  if (format === "xlsx") {
    return {
      body: writeXlsx(kind === "marks" ? "Marks" : "Students", table),
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileName: `${base}.xlsx`,
    };
  }
  return {
    body: tableToCsv(table) + "\n",
    contentType: "text/csv; charset=utf-8",
    fileName: `${base}.csv`,
  };
}
