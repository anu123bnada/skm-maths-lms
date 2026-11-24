import "server-only";

import { createClient } from "@/lib/supabase/server";

import {
  summariseAttendance,
  summariseBilling,
  summarisePractice,
  type AttendanceRow,
  type AttendanceSummary,
  type BillingSummary,
  type InvoiceRow,
  type PracticeAttemptRow,
  type PracticeSummary,
} from "./student-360-summary";

/**
 * Admin Student 360°: read-only facts about one student, loaded under the signed-in staff
 * member's own session (RLS `*_staff_*` policies). No service-role client, no writes.
 * Each section fails on its own: a failed read shows "could not load", never a fake zero.
 */

type Row = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0)) || 0;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const one = (v: unknown): Row | null =>
  Array.isArray(v) ? ((v[0] as Row) ?? null) : v && typeof v === "object" ? (v as Row) : null;

export type Section<T> = { ok: true; data: T } | { ok: false };

export type ResultItem = {
  title: string;
  className: string;
  examDate: string;
  marks: number;
  maxMarks: number;
  published: boolean;
};

export type InvoiceItem = InvoiceRow & { invoiceNo: number; className: string };

export type ProgressItem = { className: string; completed: number; started: number };

export type Student360 = {
  /** Window used for attendance: the last 90 days (Sri Lanka date). */
  attendanceSince: string;
  attendance: Section<AttendanceSummary>;
  results: Section<ResultItem[]>;
  billing: Section<{ summary: BillingSummary; recent: InvoiceItem[] }>;
  progress: Section<ProgressItem[]>;
  practice: Section<PracticeSummary>;
};

function colomboDateDaysAgo(days: number): string {
  const d = new Date(Date.now() - days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(d);
}

async function settle<T>(work: () => Promise<T>, label: string): Promise<Section<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    console.error(`[student-360] ${label} failed`, error);
    return { ok: false };
  }
}

export async function getStudent360(studentId: string): Promise<Student360> {
  const supabase = await createClient();
  const since = colomboDateDaysAgo(90);

  const [attendance, results, billing, progress, practice] = await Promise.all([
    settle(async () => {
      const { data, error } = await supabase
        .from("attendance")
        .select("status, session_date")
        .eq("student_id", studentId)
        .gte("session_date", since)
        .order("session_date", { ascending: false })
        .limit(500);
      if (error) throw error;
      return summariseAttendance(
        ((data ?? []) as Row[]).map((r): AttendanceRow => ({
          status: str(r.status) as AttendanceRow["status"],
          date: str(r.session_date),
        })),
      );
    }, "attendance"),

    settle(async () => {
      const { data, error } = await supabase
        .from("results")
        .select("title, exam_date, marks, max_marks, is_published, classes ( title_en )")
        .eq("student_id", studentId)
        .eq("mark_status", "graded") // absent / not submitted have no mark: not a zero
        .order("exam_date", { ascending: false })
        .limit(10);
      if (error) throw error;
      return ((data ?? []) as Row[]).map((r): ResultItem => ({
        title: str(r.title),
        className: str(one(r.classes)?.title_en),
        examDate: str(r.exam_date),
        marks: num(r.marks),
        maxMarks: num(r.max_marks),
        published: r.is_published === true,
      }));
    }, "results"),

    settle(async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select(
          "invoice_no, billing_month, amount_lkr, status, classes ( title_en ), payments ( amount_lkr, status )",
        )
        .eq("student_id", studentId)
        .order("billing_month", { ascending: false })
        .limit(60);
      if (error) throw error;
      const items = ((data ?? []) as Row[]).map((r): InvoiceItem => ({
        invoiceNo: num(r.invoice_no),
        className: str(one(r.classes)?.title_en),
        billingMonth: str(r.billing_month),
        amountLkr: num(r.amount_lkr),
        status: str(r.status) as InvoiceRow["status"],
        verifiedLkr: (Array.isArray(r.payments) ? (r.payments as Row[]) : [])
          .filter((p) => p.status === "verified")
          .reduce((s, p) => s + num(p.amount_lkr), 0),
      }));
      return { summary: summariseBilling(items), recent: items.slice(0, 6) };
    }, "billing"),

    settle(async () => {
      const { data, error } = await supabase
        .from("lesson_progress")
        .select("completed_at, lessons ( classes ( title_en ) )")
        .eq("student_id", studentId)
        .limit(1000);
      if (error) throw error;
      const byClass = new Map<string, ProgressItem>();
      for (const r of (data ?? []) as Row[]) {
        const name = str(one(one(r.lessons)?.classes)?.title_en) || "—";
        const item = byClass.get(name) ?? { className: name, completed: 0, started: 0 };
        item.started += 1;
        if (r.completed_at) item.completed += 1;
        byClass.set(name, item);
      }
      return [...byClass.values()];
    }, "progress"),

    settle(async () => {
      const { data, error } = await supabase
        .from("practice_attempts")
        .select("status, auto_score, auto_max")
        .eq("student_id", studentId)
        .limit(500);
      if (error) throw error;
      return summarisePractice(
        ((data ?? []) as Row[]).map((r): PracticeAttemptRow => ({
          status: str(r.status) as PracticeAttemptRow["status"],
          autoScore: num(r.auto_score),
          autoMax: num(r.auto_max),
        })),
      );
    }, "practice"),
  ]);

  return { attendanceSince: since, attendance, results, billing, progress, practice };
}
