import "server-only";

import { createClient } from "@/lib/supabase/server";

export type EnrollmentStatus = "pending" | "active" | "paused" | "cancelled" | "completed";

export type EnrollmentEvent = {
  fromStatus: EnrollmentStatus | null;
  toStatus: EnrollmentStatus;
  accessExpiresOn: string | null;
  note: string | null;
  at: string;
};

export type MyEnrollment = {
  id: string;
  classId: string;
  status: EnrollmentStatus;
  enrolledOn: string;
  endedOn: string | null;
  accessExpiresOn: string | null;
  requestNote: string | null;
  reviewNote: string | null;
  events: EnrollmentEvent[];
};

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);

/** The signed-in student's enrolments with their history. RLS limits rows to their own. */
export async function listMyEnrollments(studentId: string): Promise<MyEnrollment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("enrollments")
    .select(
      `id, class_id, status, enrolled_on, ended_on, access_expires_on, request_note, review_note,
       enrollment_events ( from_status, to_status, access_expires_on, note, created_at )`,
    )
    .eq("student_id", studentId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[student] could not load enrolments", error);
    throw new Error("Could not load your classes.");
  }

  return ((data ?? []) as Row[]).map((row) => ({
    id: String(row.id),
    classId: String(row.class_id),
    status: String(row.status) as EnrollmentStatus,
    enrolledOn: String(row.enrolled_on),
    endedOn: s(row.ended_on),
    accessExpiresOn: s(row.access_expires_on),
    requestNote: s(row.request_note),
    reviewNote: s(row.review_note),
    events: (Array.isArray(row.enrollment_events) ? (row.enrollment_events as Row[]) : [])
      .map((e) => ({
        fromStatus: (s(e.from_status) as EnrollmentStatus | null) ?? null,
        toStatus: String(e.to_status) as EnrollmentStatus,
        accessExpiresOn: s(e.access_expires_on),
        note: s(e.note),
        at: String(e.created_at),
      }))
      .sort((a, b) => a.at.localeCompare(b.at)),
  }));
}

export { colomboToday, isAccessCurrent } from "./access";
