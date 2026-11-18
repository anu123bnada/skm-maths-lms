import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/**
 * The teaching screens (attendance, results, announcements, live sessions,
 * audit log) write through the signed-in user's session, so these tests run the
 * same statements the server actions send, as each role.
 */

let db: PGlite;
const ids = { admin: "", staff: "", student: "", other: "", classId: "" };

beforeAll(async () => {
  db = await createDatabase();
  ids.admin = await createUser(db, "t-admin", "admin");
  ids.staff = await createUser(db, "t-staff", "staff");
  ids.student = await createUser(db, "t-student");
  ids.other = await createUser(db, "t-other");
  for (const id of [ids.student, ids.other]) {
    await db.query("insert into public.students (id) values ($1) on conflict do nothing", [id]);
    await db.query("update public.students set status = 'active' where id = $1", [id]);
  }
  const year = (await db.query<{ id: string }>("select id from public.academic_years limit 1"))
    .rows[0]!.id;
  const grade = (await db.query<{ id: string }>("select id from public.grades where level = 10"))
    .rows[0]!.id;
  ids.classId = (
    await db.query<{ id: string }>(
      `insert into public.classes (academic_year_id, grade_id, slug, title_en, title_si, mode, status)
       values ($1, $2, 'teaching-test', 'Teaching test', 'පරීක්ෂණ', 'online', 'published') returning id`,
      [year, grade],
    )
  ).rows[0]!.id;
  await db.query(
    "insert into public.enrollments (student_id, class_id, status) values ($1, $2, 'active'), ($3, $2, 'active')",
    [ids.student, ids.classId, ids.other],
  );
});

describe("attendance", () => {
  it("staff can mark and re-mark a sheet (upsert on class, student, date)", async () => {
    const upsert = (status: string) =>
      asUser(db, ids.staff, (tx) =>
        tx.query(
          `insert into public.attendance (class_id, student_id, session_date, status, marked_by)
           values ($1, $2, '2026-11-20', $3, $4)
           on conflict (class_id, student_id, session_date) do update set status = excluded.status`,
          [ids.classId, ids.student, status, ids.staff],
        ),
      );
    expect(await errorOf(upsert("absent"))).toBeNull();
    expect(await errorOf(upsert("late"))).toBeNull();
    const rows = await db.query<{ status: string }>(
      "select status from public.attendance where student_id = $1",
      [ids.student],
    );
    expect(rows.rows).toEqual([{ status: "late" }]);
  });

  it("a student cannot write attendance, and sees only their own rows", async () => {
    const err = await errorOf(
      asUser(db, ids.student, (tx) =>
        tx.query(
          "insert into public.attendance (class_id, student_id, session_date, status) values ($1, $2, '2026-11-21', 'present')",
          [ids.classId, ids.student],
        ),
      ),
    );
    expect(err).toMatch(/row-level security|permission denied/i);

    await asUser(db, ids.staff, (tx) =>
      tx.query(
        "insert into public.attendance (class_id, student_id, session_date, status) values ($1, $2, '2026-11-22', 'present')",
        [ids.classId, ids.other],
      ),
    );
    const seen = await asUser(
      db,
      ids.student,
      async (tx) =>
        (await tx.query<{ student_id: string }>("select student_id from public.attendance")).rows,
    );
    expect(seen.every((r) => r.student_id === ids.student)).toBe(true);
    expect(seen.length).toBeGreaterThan(0);
  });
});

describe("results", () => {
  const insert = (who: string, marks: number, max: number, published = false) =>
    asUser(db, who, (tx) =>
      tx.query(
        `insert into public.results (class_id, student_id, title, exam_date, exam_kind, marks, max_marks, is_published, entered_by)
         values ($1, $2, $3, '2026-11-15', 'monthly_paper', $4, $5, $6, $7)
         on conflict (student_id, class_id, title, exam_date) do update set marks = excluded.marks`,
        [
          ids.classId,
          ids.student,
          `Paper ${marks}-${max}-${published}`,
          marks,
          max,
          published,
          who,
        ],
      ),
    );

  it("rejects marks above the maximum at the database level", async () => {
    expect(await errorOf(insert(ids.staff, 120, 100))).toMatch(/check/i);
  });

  it("students never see unpublished results, then see them once published", async () => {
    await insert(ids.staff, 64, 100, false);
    const count = () =>
      asUser(
        db,
        ids.student,
        async (tx) =>
          (await tx.query("select 1 from public.results where title like 'Paper 64-%'")).rows
            .length,
      );
    expect(await count()).toBe(0);
    await asUser(db, ids.staff, (tx) =>
      tx.query("update public.results set is_published = true where title like 'Paper 64-%'"),
    );
    expect(await count()).toBe(1);
  });

  it("a student cannot enter or change results", async () => {
    const err = await errorOf(insert(ids.student, 90, 100, true));
    expect(err).toMatch(/row-level security|permission denied/i);
  });
});

describe("announcements", () => {
  it("staff can create them; a scheduled one stays hidden from students until its time", async () => {
    await asUser(db, ids.staff, (tx) =>
      tx.query(
        `insert into public.announcements (audience, title_en, title_si, status, publish_at, created_by)
         values ('students', 'Later', 'පසුව', 'published', now() + interval '1 day', $1),
                ('students', 'Now', 'දැන්', 'published', null, $1),
                ('students', 'Draft', 'කෙටුම්පත', 'draft', null, $1)`,
        [ids.staff],
      ),
    );
    const titles = await asUser(db, ids.student, async (tx) =>
      (await tx.query<{ title_en: string }>("select title_en from public.announcements")).rows.map(
        (r) => r.title_en,
      ),
    );
    expect(titles).toContain("Now");
    expect(titles).not.toContain("Later");
    expect(titles).not.toContain("Draft");
  });

  it("a student cannot create or delete announcements", async () => {
    const create = await errorOf(
      asUser(db, ids.student, (tx) =>
        tx.query(
          "insert into public.announcements (audience, title_en, title_si, status) values ('students', 'x', 'x', 'published')",
        ),
      ),
    );
    expect(create).toMatch(/row-level security|permission denied/i);
    const deleted = await asUser(db, ids.student, (tx) =>
      tx.query("delete from public.announcements returning id"),
    );
    expect(deleted.rows).toHaveLength(0);
  });

  it("a class announcement needs a class", async () => {
    const err = await errorOf(
      asUser(db, ids.staff, (tx) =>
        tx.query(
          "insert into public.announcements (audience, title_en, title_si) values ('class', 'x', 'x')",
        ),
      ),
    );
    expect(err).toMatch(/check/i);
  });
});

describe("live sessions", () => {
  const insert = (url: string | null, end = "2026-12-01 11:00+00") =>
    asUser(db, ids.staff, (tx) =>
      tx.query(
        "insert into public.live_sessions (class_id, title, starts_at, ends_at, join_url) values ($1, 'L', '2026-12-01 10:00+00', $2, $3)",
        [ids.classId, end, url],
      ),
    );

  it("accepts https links and rejects http, javascript: and reversed times", async () => {
    expect(await errorOf(insert("https://meet.example.test/abc"))).toBeNull();
    expect(await errorOf(insert("http://meet.example.test/abc"))).toMatch(/check/i);
    expect(await errorOf(insert("javascript:alert(1)"))).toMatch(/check/i);
    expect(await errorOf(insert(null, "2026-12-01 09:00+00"))).toMatch(/check/i);
  });

  it("a student cannot schedule sessions", async () => {
    const err = await errorOf(
      asUser(db, ids.student, (tx) =>
        tx.query(
          "insert into public.live_sessions (class_id, title, starts_at, ends_at) values ($1, 'x', now(), now() + interval '1 hour')",
          [ids.classId],
        ),
      ),
    );
    expect(err).toMatch(/row-level security|permission denied/i);
  });
});

describe("audit log", () => {
  it("records result changes, and only admins can read or the log", async () => {
    const asAdmin = await asUser(
      db,
      ids.admin,
      async (tx) =>
        (await tx.query("select 1 from public.audit_logs where table_name = 'results'")).rows
          .length,
    );
    expect(asAdmin).toBeGreaterThan(0);

    for (const who of [ids.staff, ids.student]) {
      const rows = await asUser(
        db,
        who,
        async (tx) => (await tx.query("select 1 from public.audit_logs")).rows.length,
      );
      expect(rows).toBe(0);
    }
  });

  it("nobody can write to the log through the API", async () => {
    for (const who of [ids.admin, ids.staff]) {
      const err = await errorOf(
        asUser(db, who, (tx) =>
          tx.query("insert into public.audit_logs (action, table_name) values ('INSERT', 'x')"),
        ),
      );
      expect(err).toMatch(/permission denied|row-level security/i);
    }
  });
});
