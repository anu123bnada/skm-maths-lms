/**
 * CSV import of paper marks: parsing and matching, as pure functions (no database, no server
 * imports) so they can be tested and used by both the preview and the save step.
 *
 * Columns (header row required, any order, case-insensitive):
 *   admission_no | admission | student_no | student_id   the student's admission number (the match key)
 *   marks | mark | score                                 the mark, e.g. 72 or 72.5
 *   status (optional)                                    graded (default), absent / ab, not_submitted / ns
 *   feedback (optional)                                  a short note for the student (500 characters)
 * Students are matched ONLY by admission number, never by name.
 */
export const MAX_CSV_BYTES = 200_000;
export const MAX_CSV_ROWS = 1000;

/** Splits CSV text into rows of cells: quotes, escaped quotes, CRLF, BOM; delimiter auto-detected. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const counts = { ",": 0, ";": 0, "\t": 0 };
  for (const ch of firstLine) if (ch in counts) counts[ch as keyof typeof counts] += 1;
  const delimiter = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ",") as string;

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row.map((c) => c.trim()));
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row.map((c) => c.trim()));
  return rows;
}

const KEY_HEADERS = ["admission_no", "admission", "admission no", "student_no", "student_id"];
const MARK_HEADERS = ["marks", "mark", "score"];
const STATUS_HEADERS = ["status"];
const FEEDBACK_HEADERS = ["feedback", "teacher_feedback", "comment", "remarks"];
const MARKS = /^\d{1,4}(\.\d{1,2})?$/;

export type RosterEntry = { id: string; name: string; admissionNo: string | null };
export type ImportEntry = {
  line: number;
  studentId: string;
  name: string;
  admissionNo: string;
  status: "graded" | "absent" | "not_submitted";
  marks: number | null;
  feedback: string | null;
};
export type ImportProblem = { line: number; message: string };
export type ImportPlan = {
  entries: ImportEntry[];
  problems: ImportProblem[];
  /** Active students in the class with no row in the file (informational). */
  missingFromFile: string[];
  rowsRead: number;
};

const STATUS_WORDS: Record<string, ImportEntry["status"]> = {
  graded: "graded",
  "": "graded",
  absent: "absent",
  ab: "absent",
  a: "absent",
  not_submitted: "not_submitted",
  "not submitted": "not_submitted",
  ns: "not_submitted",
};

export function planMarksImport(text: string, roster: RosterEntry[], maxMarks: number): ImportPlan {
  const problems: ImportProblem[] = [];
  const plan = (
    rowsRead: number,
    entries: ImportEntry[] = [],
    missing: string[] = [],
  ): ImportPlan => ({
    entries,
    problems,
    missingFromFile: missing,
    rowsRead,
  });

  if (new TextEncoder().encode(text).length > MAX_CSV_BYTES) {
    problems.push({ line: 0, message: "The file is too large (limit 200 KB)." });
    return plan(0);
  }
  const table = parseCsv(text);
  if (table.length === 0) {
    problems.push({ line: 0, message: "The file is empty." });
    return plan(0);
  }
  const header = table[0]!.map((h) => h.toLowerCase().replace(/\s+/g, " ").trim());
  const col = (names: string[]) => header.findIndex((h) => names.includes(h));
  const keyCol = col(KEY_HEADERS);
  const markCol = col(MARK_HEADERS);
  const statusCol = col(STATUS_HEADERS);
  const feedbackCol = col(FEEDBACK_HEADERS);
  if (keyCol < 0 || markCol < 0) {
    problems.push({
      line: 1,
      message: "The header row needs an admission_no column and a marks column.",
    });
    return plan(0);
  }
  const body = table.slice(1);
  if (body.length > MAX_CSV_ROWS) {
    problems.push({ line: 0, message: `Too many rows (limit ${MAX_CSV_ROWS}).` });
    return plan(body.length);
  }

  const byAdmission = new Map<string, RosterEntry>();
  for (const r of roster) if (r.admissionNo) byAdmission.set(r.admissionNo.trim().toLowerCase(), r);

  const seen = new Set<string>();
  const entries: ImportEntry[] = [];
  body.forEach((cells, index) => {
    const line = index + 2;
    const key = (cells[keyCol] ?? "").trim();
    const marksRaw = (cells[markCol] ?? "").trim();
    const statusRaw = statusCol >= 0 ? (cells[statusCol] ?? "").trim().toLowerCase() : "";
    const feedbackRaw = feedbackCol >= 0 ? (cells[feedbackCol] ?? "").trim() : "";
    if (feedbackRaw.length > 500) {
      problems.push({ line, message: "Feedback can be at most 500 characters." });
      return;
    }
    const feedback = feedbackRaw === "" ? null : feedbackRaw;
    if (!key) {
      problems.push({ line, message: "Missing admission number." });
      return;
    }
    const student = byAdmission.get(key.toLowerCase());
    if (!student) {
      problems.push({
        line,
        message: `No actively enrolled student in this class has admission number ${key}.`,
      });
      return;
    }
    if (seen.has(student.id)) {
      problems.push({ line, message: `Admission number ${key} appears more than once.` });
      return;
    }
    seen.add(student.id);

    let status = STATUS_WORDS[statusRaw];
    if (status === undefined) {
      problems.push({
        line,
        message: `Unknown status “${statusRaw}”. Use graded, absent or not_submitted.`,
      });
      return;
    }
    // A mark of AB / ABS in the marks column means absent, a common way of writing a sheet.
    if (status === "graded" && /^(ab|abs|absent)$/i.test(marksRaw)) status = "absent";

    if (status !== "graded") {
      if (marksRaw && !/^(ab|abs|absent)$/i.test(marksRaw)) {
        problems.push({ line, message: "An absent or not-submitted row must not have marks." });
        return;
      }
      entries.push({
        line,
        studentId: student.id,
        name: student.name,
        admissionNo: key,
        status,
        marks: null,
        feedback,
      });
      return;
    }
    if (marksRaw === "") {
      problems.push({
        line,
        message: "Marks are missing. Write the mark, or absent / not_submitted.",
      });
      return;
    }
    if (!MARKS.test(marksRaw)) {
      problems.push({ line, message: `“${marksRaw}” is not a valid mark. Use 72 or 72.5.` });
      return;
    }
    const marks = Number(marksRaw);
    if (marks > maxMarks) {
      problems.push({ line, message: `${marks} is more than the maximum of ${maxMarks}.` });
      return;
    }
    entries.push({
      line,
      studentId: student.id,
      name: student.name,
      admissionNo: key,
      status: "graded",
      marks,
      feedback,
    });
  });

  const missing = roster.filter((r) => !seen.has(r.id)).map((r) => r.name);
  return plan(body.length, entries, missing);
}

/** Example rows shown as the placeholder of the paste box (technical text, not translated). */
export const SAMPLE_CSV = "admission_no,marks,status\nSKM-2027-001,18,\nSKM-2027-002,,absent";
