import "server-only";

import type { Localized } from "@/lib/public-content";
import { createClient } from "@/lib/supabase/server";

import type { AttendanceStatus } from "./summary";

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);
const one = (v: unknown): Row | null =>
  Array.isArray(v)
    ? ((v[0] as Row | undefined) ?? null)
    : v && typeof v === "object"
      ? (v as Row)
      : null;
const classTitle = (v: unknown): Localized => {
  const c = one(v);
  return { en: s(c?.title_en), si: s(c?.title_si) };
};

export type AttendanceRecord = {
  id: string;
  classId: string;
  className: Localized;
  sessionDate: string;
  status: AttendanceStatus;
  note: string | null;
};

/** The student's own attendance, newest first. RLS: student_id = auth.uid(). */
export async function listMyAttendance(studentId: string): Promise<AttendanceRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance")
    .select("id, class_id, session_date, status, note, classes ( title_en, title_si )")
    .eq("student_id", studentId)
    .order("session_date", { ascending: false })
    .limit(500);

  if (error) {
    console.error("[student] could not load attendance", error);
    throw new Error("Could not load attendance.");
  }

  return ((data ?? []) as Row[]).map((row) => ({
    id: String(row.id),
    classId: String(row.class_id),
    className: classTitle(row.classes),
    sessionDate: String(row.session_date),
    status: String(row.status) as AttendanceStatus,
    note: s(row.note),
  }));
}

export type ExamKind = "monthly_paper" | "term_test" | "model_paper" | "national_exam";

export type ResultRecord = {
  id: string;
  classId: string;
  className: Localized;
  examKind: ExamKind;
  title: string;
  examDate: string;
  marks: number;
  maxMarks: number;
  gradeLetter: string | null;
  classRank: number | null;
  /** Teacher's note on this paper, if any. */
  feedback: string | null;
  /** daily | weekly | monthly | term | custom: what the teacher set the paper as. */
  assessmentType: string;
};

/** Published results only: RLS also enforces is_published, the filter here is belt and braces. */
export async function listMyResults(studentId: string): Promise<ResultRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("results")
    .select(
      `id, class_id, exam_kind, title, exam_date, marks, max_marks, grade_letter, class_rank, teacher_feedback, assessment_type,
       classes ( title_en, title_si )`,
    )
    .eq("student_id", studentId)
    .eq("is_published", true)
    // Absent / not-submitted rows have no mark; never show them as a score of 0, and keep
    // them out of the averages.
    .eq("mark_status", "graded")
    .order("exam_date", { ascending: false })
    .limit(300);

  if (error) {
    console.error("[student] could not load results", error);
    throw new Error("Could not load results.");
  }

  return ((data ?? []) as Row[]).map((row) => ({
    id: String(row.id),
    classId: String(row.class_id),
    className: classTitle(row.classes),
    examKind: String(row.exam_kind) as ExamKind,
    title: String(row.title),
    examDate: String(row.exam_date),
    marks: Number(row.marks),
    maxMarks: Number(row.max_marks),
    gradeLetter: s(row.grade_letter),
    classRank:
      row.class_rank === null || row.class_rank === undefined ? null : Number(row.class_rank),
    feedback: s(row.teacher_feedback),
    assessmentType: s(row.assessment_type) ?? "custom",
  }));
}
