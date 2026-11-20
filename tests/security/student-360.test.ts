/**
 * Agent 01: the admin Student 360° view (src/lib/admin/student-360.ts) reads six tables
 * under the signed-in staff member's own session. Prove staff can read each of them for
 * any student, and that the same reads stay closed to other students and visitors.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, errorOf } from "../db/harness";

import { buildWorld, type World } from "./fixtures";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
  await w.db.query(
    "insert into public.attendance (class_id, student_id, session_date, status) values ($1, $2, '2027-01-07', 'present')",
    [w.classId, w.ids.alice],
  );
  await w.db.query(
    `insert into public.results (student_id, class_id, exam_kind, title, exam_date, marks, max_marks)
     values ($1, $2, 'term_test', 'TEST term 1', '2027-01-20', 60, 100)`,
    [w.ids.alice, w.classId],
  );
  await w.db.query(
    "insert into public.lesson_progress (student_id, lesson_id, progress_percent, completed_at) values ($1, $2, 100, now())",
    [w.ids.alice, w.lessons.jan],
  );
});

const READS = {
  attendance: "select status from public.attendance where student_id = $1",
  results: "select title from public.results where student_id = $1",
  invoices: "select invoice_no from public.invoices where student_id = $1",
  payments: "select id from public.payments where student_id = $1",
  lesson_progress: "select lesson_id from public.lesson_progress where student_id = $1",
  practice_attempts: "select id from public.practice_attempts where student_id = $1",
};

describe("Student 360° reads", () => {
  it("staff can read every section for any student", async () => {
    for (const [table, sql] of Object.entries(READS)) {
      const error = await errorOf(asUser(w.db, w.ids.staff, (tx) => tx.query(sql, [w.ids.alice])));
      expect(error, table).toBeNull();
    }
    const seen = await asUser(w.db, w.ids.staff, async (tx) => ({
      attendance: (await tx.query(READS.attendance, [w.ids.alice])).rows.length,
      results: (await tx.query(READS.results, [w.ids.alice])).rows.length,
      invoices: (await tx.query(READS.invoices, [w.ids.alice])).rows.length,
      progress: (await tx.query(READS.lesson_progress, [w.ids.alice])).rows.length,
    }));
    expect(seen).toEqual({ attendance: 1, results: 1, invoices: 2, progress: 1 });
  });

  it("another student sees none of these rows", async () => {
    for (const [table, sql] of Object.entries(READS)) {
      const rows = await asUser(
        w.db,
        w.ids.bob,
        async (tx) => (await tx.query(sql, [w.ids.alice])).rows,
      );
      expect(rows, table).toEqual([]);
    }
  });

  it("visitors are refused outright", async () => {
    for (const [table, sql] of Object.entries(READS)) {
      const error = await errorOf(asUser(w.db, null, (tx) => tx.query(sql, [w.ids.alice])));
      expect(error, table).toMatch(/permission denied/);
    }
  });
});
