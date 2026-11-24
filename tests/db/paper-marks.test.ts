import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/** Paper-class marks on public.results: statuses, ranges, publish stamps, revision trail. */

let db: PGlite;
const ids = { staff: "", staff2: "", student: "", other: "", classId: "" };

beforeAll(async () => {
  db = await createDatabase();
  ids.staff = await createUser(db, "pm-staff", "staff");
  ids.staff2 = await createUser(db, "pm-staff2", "staff");
  ids.student = await createUser(db, "pm-student");
  ids.other = await createUser(db, "pm-other");
  for (const id of [ids.student, ids.other]) {
    await db.query("insert into public.students (id) values ($1) on conflict do nothing", [id]);
    await db.query("update public.students set status = 'active' where id = $1", [id]);
  }
  const year = (await db.query<{ id: string }>("select id from public.academic_years limit 1"))
    .rows[0]!.id;
  const grade = (await db.query<{ id: string }>("select id from public.grades where level = 9"))
    .rows[0]!.id;
  ids.classId = (
    await db.query<{ id: string }>(
      `insert into public.classes (academic_year_id, grade_id, slug, title_en, title_si, mode, status)
       values ($1, $2, 'paper-marks', 'Paper marks', 'පරීක්ෂණ', 'online', 'published') returning id`,
      [year, grade],
    )
  ).rows[0]!.id;
});

type Row = {
  student?: string;
  title: string;
  marks: number | null;
  status?: string;
  max?: number;
  pass?: number | null;
  published?: boolean;
  type?: string;
  topic?: string | null;
};

const insert = (who: string, r: Row) =>
  asUser(db, who, (tx) =>
    tx.query(
      `insert into public.results
         (class_id, student_id, title, exam_date, exam_kind, assessment_type, topic,
          marks, mark_status, max_marks, pass_marks, is_published, entered_by)
       values ($1, $2, $3, '2026-11-20', 'monthly_paper', $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        ids.classId,
        r.student ?? ids.student,
        r.title,
        r.type ?? "weekly",
        r.topic ?? null,
        r.marks,
        r.status ?? "graded",
        r.max ?? 50,
        r.pass === undefined ? 20 : r.pass,
        r.published ?? false,
        who,
      ],
    ),
  );

const revisions = async (title: string) =>
  (
    await db.query<{
      old_marks: string | null;
      new_marks: string | null;
      old_status: string;
      new_status: string | null;
      changed_by: string | null;
      action: string;
    }>(
      `select v.* from public.result_revisions v join public.results r on r.id = v.result_id
       where r.title = $1 order by v.id`,
      [title],
    )
  ).rows;

describe("marks and statuses", () => {
  it("accepts each assessment type and a real zero as graded", async () => {
    for (const type of ["daily", "weekly", "monthly", "term", "custom"]) {
      expect(
        await errorOf(insert(ids.staff, { title: `Type ${type}`, type, marks: 10 })),
      ).toBeNull();
    }
    expect(await errorOf(insert(ids.staff, { title: "Zero", marks: 0 }))).toBeNull();
    expect(
      await errorOf(insert(ids.staff, { title: "Bad type", type: "yearly", marks: 1 })),
    ).toMatch(/enum|invalid input/i);
    const zero = await db.query<{ marks: string; mark_status: string }>(
      "select marks, mark_status from public.results where title = 'Zero'",
    );
    expect(zero.rows[0]).toEqual({ marks: "0.00", mark_status: "graded" });
  });

  it("absent and not submitted carry no mark; graded needs one", async () => {
    expect(
      await errorOf(insert(ids.staff, { title: "Abs", marks: null, status: "absent" })),
    ).toBeNull();
    expect(
      await errorOf(
        insert(ids.staff, {
          title: "NS",
          marks: null,
          status: "not_submitted",
          student: ids.other,
        }),
      ),
    ).toBeNull();
    expect(await errorOf(insert(ids.staff, { title: "Graded null", marks: null }))).toMatch(
      /results_status_marks_check/,
    );
    expect(
      await errorOf(insert(ids.staff, { title: "Absent with mark", marks: 5, status: "absent" })),
    ).toMatch(/results_status_marks_check/);
  });

  it("enforces range: marks within 0..max, pass mark within 0..max, topic not blank", async () => {
    expect(await errorOf(insert(ids.staff, { title: "Over", marks: 51 }))).toMatch(/check/i);
    expect(await errorOf(insert(ids.staff, { title: "Neg", marks: -1 }))).toMatch(/check/i);
    expect(await errorOf(insert(ids.staff, { title: "Pass high", marks: 10, pass: 60 }))).toMatch(
      /results_pass_marks_check/,
    );
    expect(await errorOf(insert(ids.staff, { title: "Topic", marks: 10, topic: "  " }))).toMatch(
      /results_topic_check/,
    );
    expect(
      await errorOf(
        insert(ids.staff, { title: "Topic ok", marks: 10, topic: "Algebra: factorising" }),
      ),
    ).toBeNull();
  });

  it("a student cannot write marks", async () => {
    expect(
      await errorOf(insert(ids.student, { title: "Self", marks: 50, published: true })),
    ).toMatch(/row-level security|permission denied/i);
  });
});

describe("draft and publish", () => {
  it("stamps who published and when; unpublishing clears it", async () => {
    await insert(ids.staff, { title: "Stamp", marks: 30 });
    const read = async () =>
      (
        await db.query<{ published_at: string | null; published_by: string | null }>(
          "select published_at, published_by from public.results where title = 'Stamp'",
        )
      ).rows[0]!;
    expect((await read()).published_at).toBeNull();
    await asUser(db, ids.staff, (tx) =>
      tx.query("update public.results set is_published = true where title = 'Stamp'"),
    );
    const published = await read();
    expect(published.published_at).not.toBeNull();
    expect(published.published_by).toBe(ids.staff);
    await asUser(db, ids.staff, (tx) =>
      tx.query("update public.results set is_published = false where title = 'Stamp'"),
    );
    expect((await read()).published_at).toBeNull();
  });

  it("students see only published graded marks, never drafts, absent or not submitted", async () => {
    await insert(ids.staff, { title: "Vis draft", marks: 40, published: false });
    await insert(ids.staff, { title: "Vis pub", marks: 41, published: true });
    await insert(ids.staff, {
      title: "Vis absent",
      marks: null,
      status: "absent",
      published: true,
    });
    const seen = await asUser(db, ids.student, async (tx) =>
      (
        await tx.query<{ title: string }>(
          "select title from public.results where title like 'Vis %'",
        )
      ).rows.map((r) => r.title),
    );
    expect(seen).toEqual(["Vis pub"]);
  });
});

describe("revision trail for published marks", () => {
  it("records nothing while a result is a draft", async () => {
    await insert(ids.staff, { title: "Draft edit", marks: 20 });
    await asUser(db, ids.staff, (tx) =>
      tx.query("update public.results set marks = 25 where title = 'Draft edit'"),
    );
    expect(await revisions("Draft edit")).toHaveLength(0);
  });

  it("records old and new mark, status and the editing user once published", async () => {
    await insert(ids.staff, { title: "Rev", marks: 20, published: true });
    await asUser(db, ids.staff2, (tx) =>
      tx.query("update public.results set marks = 35 where title = 'Rev'"),
    );
    await asUser(db, ids.staff, (tx) =>
      tx.query(
        "update public.results set marks = null, mark_status = 'absent' where title = 'Rev'",
      ),
    );
    const rows = await revisions("Rev");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      old_marks: "20.00",
      new_marks: "35.00",
      changed_by: ids.staff2,
    });
    expect(rows[1]).toMatchObject({
      old_marks: "35.00",
      new_marks: null,
      old_status: "graded",
      new_status: "absent",
      changed_by: ids.staff,
    });
  });

  it("ignores edits that do not change marks, and records deletes of published rows", async () => {
    await insert(ids.staff, { title: "Rev2", marks: 20, published: true, topic: "A" });
    await asUser(db, ids.staff, (tx) =>
      tx.query("update public.results set topic = 'B' where title = 'Rev2'"),
    );
    expect(await revisions("Rev2")).toHaveLength(0);
    await asUser(db, ids.staff, (tx) =>
      tx.query("delete from public.results where title = 'Rev2'"),
    );
    const rows = await db.query<{ action: string; old_marks: string }>(
      "select action, old_marks from public.result_revisions where title = 'Rev2'",
    );
    expect(rows.rows).toEqual([{ action: "DELETE", old_marks: "20.00" }]);
  });

  it("is readable by staff, hidden from students, and not writable by anyone", async () => {
    const staffRows = await asUser(
      db,
      ids.staff,
      async (tx) => (await tx.query("select 1 from public.result_revisions")).rows.length,
    );
    expect(staffRows).toBeGreaterThan(0);
    const studentRows = await asUser(
      db,
      ids.student,
      async (tx) => (await tx.query("select 1 from public.result_revisions")).rows.length,
    ).catch(() => 0);
    expect(studentRows).toBe(0);
    expect(
      await errorOf(
        asUser(db, ids.staff, (tx) =>
          tx.query(
            `insert into public.result_revisions (result_id, student_id, class_id, title, exam_date, action, old_status, old_max_marks)
             values (gen_random_uuid(), $1, $2, 'x', '2026-11-20', 'UPDATE', 'graded', 10)`,
            [ids.student, ids.classId],
          ),
        ),
      ),
    ).toMatch(/permission denied|row-level security/i);
    expect(
      await errorOf(
        asUser(db, ids.staff, (tx) => tx.query("update public.result_revisions set title = 'y'")),
      ),
    ).toMatch(/permission denied/i);
  });
});

describe("teacher feedback", () => {
  it("is stored, limited to 500 characters, and a student sees it only once published", async () => {
    const make = (title: string, feedback: string | null, published: boolean) =>
      asUser(db, ids.staff, (tx) =>
        tx.query(
          `insert into public.results (class_id, student_id, title, exam_date, exam_kind, marks, max_marks, teacher_feedback, is_published)
           values ($1, $2, $3, '2026-11-21', 'monthly_paper', 12, 20, $4, $5)`,
          [ids.classId, ids.student, title, feedback, published],
        ),
      );
    await make("fb-draft", "Careful work", false);
    await make("fb-published", "Well done", true);
    expect(await errorOf(make("fb-long", "x".repeat(501), false))).toMatch(/check constraint/);
    const seen = await asUser(db, ids.student, (tx) =>
      tx.query<{ title: string; teacher_feedback: string }>(
        "select title, teacher_feedback from public.results where title like 'fb-%'",
      ),
    );
    expect(seen.rows).toEqual([{ title: "fb-published", teacher_feedback: "Well done" }]);
    const other = await asUser(db, ids.other, (tx) =>
      tx.query("select 1 from public.results where title like 'fb-%'"),
    );
    expect(other.rows).toHaveLength(0);
  });
});
