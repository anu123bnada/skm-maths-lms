import { parseCsv, MAX_CSV_BYTES, MAX_CSV_ROWS } from "./marks-csv";
import { parseNewStudent } from "./validation";

/**
 * CSV import of students (pure functions: no database, no server imports).
 *
 * Header row required, any order, case-insensitive. Columns:
 *   full_name (required), grade (required, 6–11 or "Grade 10"), guardian_name (required),
 *   guardian_phone (required), admission_no, school, student_phone, guardian_relationship,
 *   guardian_whatsapp, guardian_email.
 * The academic year is chosen once on the form. Rows become students WITHOUT a login (the same
 * database function as the Add student screen), never merged into an existing student.
 */
export type GradeOption = { value: string; label: string };
export type ExistingStudents = {
  /** Lower-cased admission numbers already in use. */
  admissionNos: Set<string>;
  /** Keys from duplicateKey(), for students that already exist. */
  duplicateKeys: Set<string>;
};
export type StudentRow = {
  line: number;
  full_name: string;
  admission_no: string | null;
  grade_id: string;
  academic_year_id: string;
  school: string | null;
  student_phone: string | null;
  guardian_name: string;
  guardian_relationship: string;
  guardian_phone: string;
  guardian_whatsapp: string | null;
  guardian_email: string | null;
};
export type StudentProblem = { line: number; message: string };
export type StudentImportPlan = {
  rows: StudentRow[];
  problems: StudentProblem[];
  rowsRead: number;
};

export function duplicateKey(name: string, gradeId: string, guardianPhone: string): string {
  return `${name.trim().toLowerCase()}|${gradeId}|${guardianPhone}`;
}

const ALIASES: Record<string, string> = {
  full_name: "full_name",
  name: "full_name",
  student_name: "full_name",
  "full name": "full_name",
  grade: "grade",
  admission_no: "admission_no",
  admission: "admission_no",
  "admission no": "admission_no",
  school: "school",
  student_phone: "student_phone",
  guardian_name: "guardian_name",
  parent_name: "guardian_name",
  guardian_relationship: "guardian_relationship",
  relationship: "guardian_relationship",
  guardian_phone: "guardian_phone",
  parent_phone: "guardian_phone",
  guardian_whatsapp: "guardian_whatsapp",
  whatsapp: "guardian_whatsapp",
  guardian_email: "guardian_email",
  parent_email: "guardian_email",
};

export function planStudentImport(
  text: string,
  grades: GradeOption[],
  academicYearId: string,
  existing: ExistingStudents,
): StudentImportPlan {
  const problems: StudentProblem[] = [];
  const out = (rowsRead: number, rows: StudentRow[] = []): StudentImportPlan => ({
    rows,
    problems,
    rowsRead,
  });

  if (new TextEncoder().encode(text).length > MAX_CSV_BYTES) {
    problems.push({ line: 0, message: "The file is too large (limit 200 KB)." });
    return out(0);
  }
  const table = parseCsv(text);
  if (table.length === 0) {
    problems.push({ line: 0, message: "The file is empty." });
    return out(0);
  }
  const header = table[0]!.map((h) => ALIASES[h.toLowerCase().replace(/\s+/g, " ").trim()] ?? "");
  for (const need of ["full_name", "grade", "guardian_name", "guardian_phone"]) {
    if (!header.includes(need)) {
      problems.push({
        line: 1,
        message: "The header row needs full_name, grade, guardian_name and guardian_phone columns.",
      });
      return out(0);
    }
  }
  const body = table.slice(1);
  if (body.length === 0) {
    problems.push({ line: 0, message: "The file has no student rows." });
    return out(0);
  }
  if (body.length > MAX_CSV_ROWS) {
    problems.push({ line: 0, message: `Too many rows (limit ${MAX_CSV_ROWS}).` });
    return out(body.length);
  }

  const gradeByNumber = new Map<string, string>();
  for (const g of grades) {
    const n = g.label.match(/\d+/)?.[0];
    if (n) gradeByNumber.set(n, g.value);
  }

  const seenAdmission = new Set<string>();
  const seenDuplicate = new Set<string>();
  const rows: StudentRow[] = [];
  body.forEach((cells, index) => {
    const line = index + 2;
    const get = (field: string) => {
      const i = header.indexOf(field);
      return i >= 0 ? (cells[i] ?? "").trim() : "";
    };
    const gradeId = gradeByNumber.get(get("grade").match(/\d+/)?.[0] ?? "");
    if (!gradeId) {
      problems.push({ line, message: `Unknown grade “${get("grade")}”. Use 6 to 11.` });
      return;
    }
    const parsed = parseNewStudent({
      full_name: get("full_name"),
      admission_no: get("admission_no"),
      grade_id: gradeId,
      academic_year_id: academicYearId,
      school: get("school"),
      student_phone: get("student_phone"),
      guardian_name: get("guardian_name"),
      guardian_relationship: get("guardian_relationship"),
      guardian_phone: get("guardian_phone"),
      guardian_whatsapp: get("guardian_whatsapp"),
      guardian_email: get("guardian_email"),
    });
    if (!parsed.ok) {
      const [field, message] = Object.entries(parsed.errors)[0] ?? ["row", "Invalid row."];
      problems.push({ line, message: `${field}: ${message}` });
      return;
    }
    const d = parsed.data;
    if (d.admission_no) {
      const key = d.admission_no.toLowerCase();
      if (existing.admissionNos.has(key)) {
        problems.push({ line, message: `Admission number ${d.admission_no} is already used.` });
        return;
      }
      if (seenAdmission.has(key)) {
        problems.push({
          line,
          message: `Admission number ${d.admission_no} appears more than once in the file.`,
        });
        return;
      }
      seenAdmission.add(key);
    }
    const dup = duplicateKey(
      d.full_name as string,
      d.grade_id as string,
      d.guardian_phone as string,
    );
    if (existing.duplicateKeys.has(dup) || seenDuplicate.has(dup)) {
      problems.push({
        line,
        message: `${d.full_name} looks like a student who already exists (same name, grade and guardian phone). Add them on the Add student screen if this is a different child.`,
      });
      return;
    }
    seenDuplicate.add(dup);
    rows.push({
      line,
      full_name: d.full_name as string,
      admission_no: d.admission_no,
      grade_id: d.grade_id as string,
      academic_year_id: d.academic_year_id as string,
      school: d.school,
      student_phone: d.student_phone,
      guardian_name: d.guardian_name as string,
      guardian_relationship: d.guardian_relationship,
      guardian_phone: d.guardian_phone as string,
      guardian_whatsapp: d.guardian_whatsapp,
      guardian_email: d.guardian_email,
    });
  });
  return out(body.length, rows);
}

/** Fields the importer understands, for the column-mapping choices. */
export const STUDENT_IMPORT_FIELDS = [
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
] as const;

export const SAMPLE_STUDENTS_CSV =
  "full_name,grade,guardian_name,guardian_phone,admission_no,school\nTEST Student One,10,TEST Guardian,0771234567,SKM-2027-001,Example School";
