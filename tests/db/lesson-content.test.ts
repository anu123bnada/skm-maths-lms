import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/**
 * Authorization tests for lesson content: who can read lessons, resources and the files in the
 * private `lesson-files` bucket, and how progress is recorded. These run the real migrations
 * (including the Agent 05 one) and the real policies; the Storage HTTP API itself is not here,
 * but the storage.objects policy it relies on is.
 */

const PAID = "2027-01-01";
const UNPAID = "2027-02-01";

let db: PGlite;
const ids = {
  staff: "",
  alice: "", // enrolled, January paid
  bob: "", // enrolled, nothing paid
  carol: "", // registered, not enrolled
  dave: "", // enrolled and paid, but access expired
  classA: "",
  classB: "",
  paid: "", // published, January, class A
  unpaid: "", // published, February, class A
  draft: "", // draft, January, class A
  free: "", // published free preview, class B
};

async function one<T extends Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows[0]!;
}

async function lesson(classId: string, month: string, status: string, free = false) {
  return (
    await one<{ id: string }>(
      `insert into public.lessons (class_id, title_en, title_si, billing_month, status, is_free_preview)
       values ($1, 'L', 'L', $2, $3, $4) returning id`,
      [classId, month, status, free],
    )
  ).id;
}

async function file(lessonId: string, name = "notes.pdf") {
  const path = `${lessonId}/${name}`;
  await db.query(
    "insert into public.lesson_resources (lesson_id, kind, title, storage_path) values ($1, 'pdf', 'Notes', $2)",
    [lessonId, path],
  );
  await db.query("insert into storage.objects (bucket_id, name) values ('lesson-files', $1)", [
    path,
  ]);
  return path;
}

beforeAll(async () => {
  db = await createDatabase();
  ids.staff = await createUser(db, "staff", "staff");
  for (const name of ["alice", "bob", "carol", "dave"] as const)
    ids[name] = await createUser(db, name);

  const grade = await one<{ id: string }>("select id from public.grades where level = 10");
  const year = await one<{ id: string }>("select id from public.academic_years limit 1");
  for (const s of [ids.alice, ids.bob, ids.carol, ids.dave]) {
    await db.query("insert into public.students (id, grade_id, status) values ($1, $2, 'active')", [
      s,
      grade.id,
    ]);
  }

  const classSql = `insert into public.classes (academic_year_id, grade_id, slug, title_en, title_si, mode, status)
    values ($1, $2, $3, 'C', 'C', 'online', 'published') returning id`;
  ids.classA = (await one<{ id: string }>(classSql, [year.id, grade.id, "content-a"])).id;
  ids.classB = (await one<{ id: string }>(classSql, [year.id, grade.id, "content-b"])).id;

  const enrol = async (student: string, expires: string | null = null) =>
    (
      await one<{ id: string }>(
        `insert into public.enrollments (student_id, class_id, status, access_expires_on, enrolled_on)
         values ($1, $2, 'active', $3, '2019-01-01') returning id`,
        [student, ids.classA, expires],
      )
    ).id;
  const pay = (enrollment: string, student: string) =>
    db.query(
      `insert into public.invoices (enrollment_id, student_id, class_id, billing_month, amount_lkr, status, paid_at)
       values ($1, $2, $3, $4, 2500, 'paid', now())`,
      [enrollment, student, ids.classA, PAID],
    );

  await pay(await enrol(ids.alice), ids.alice);
  await enrol(ids.bob);
  await pay(await enrol(ids.dave, "2020-01-01"), ids.dave);

  ids.paid = await lesson(ids.classA, PAID, "published");
  ids.unpaid = await lesson(ids.classA, UNPAID, "published");
  ids.draft = await lesson(ids.classA, PAID, "draft");
  ids.free = await lesson(ids.classB, UNPAID, "published", true);
  for (const id of [ids.paid, ids.unpaid, ids.draft, ids.free]) await file(id);
});

const resourcesSeenBy = (uid: string | null) =>
  asUser(db, uid, async (tx) =>
    (
      await tx.query<{ lesson_id: string }>("select lesson_id from public.lesson_resources")
    ).rows.map((r) => r.lesson_id),
  );

const filesSeenBy = (uid: string | null) =>
  asUser(db, uid, async (tx) => {
    const { rows } = await tx.query<{ name: string }>(
      "select name from storage.objects where bucket_id = 'lesson-files'",
    );
    return rows.map((r) => r.name.split("/")[0]);
  });

describe("lesson resources", () => {
  it("a paid, enrolled student sees only the resources of lessons they can open", async () => {
    expect((await resourcesSeenBy(ids.alice)).sort()).toEqual([ids.paid, ids.free].sort());
  });

  it("an enrolled student with an unpaid month does not see that month's resources", async () => {
    const seen = await resourcesSeenBy(ids.bob);
    expect(seen).not.toContain(ids.paid);
    expect(seen).not.toContain(ids.unpaid);
  });

  it("a student whose access has expired sees nothing paid", async () => {
    const seen = await resourcesSeenBy(ids.dave);
    expect(seen).not.toContain(ids.paid);
  });

  it("a draft lesson is invisible to every student, even a paid one", async () => {
    for (const uid of [ids.alice, ids.bob, ids.carol, ids.dave]) {
      expect(await resourcesSeenBy(uid)).not.toContain(ids.draft);
      const lessons = await asUser(db, uid, async (tx) =>
        (await tx.query<{ id: string }>("select id from public.lessons")).rows.map((r) => r.id),
      );
      expect(lessons).not.toContain(ids.draft);
    }
  });

  it("a published free preview is open to any signed-in student, but not to visitors", async () => {
    expect(await resourcesSeenBy(ids.carol)).toEqual([ids.free]);
    expect(await errorOf(resourcesSeenBy(null))).toMatch(/permission denied/i);
  });

  it("staff see everything, drafts included", async () => {
    expect((await resourcesSeenBy(ids.staff)).sort()).toEqual(
      [ids.paid, ids.unpaid, ids.draft, ids.free].sort(),
    );
  });
});

describe("the private lesson-files bucket", () => {
  it("is private", async () => {
    const bucket = await one<{ public: boolean }>(
      "select public from storage.buckets where id = 'lesson-files'",
    );
    expect(bucket.public).toBe(false);
  });

  it("a signed link can only be made for a file the student may open", async () => {
    // createSignedUrl needs SELECT on storage.objects: these are the rows that policy allows.
    expect((await filesSeenBy(ids.alice)).sort()).toEqual([ids.paid, ids.free].sort());
    expect(await filesSeenBy(ids.bob)).toEqual([ids.free]); // only the free preview
    expect(await filesSeenBy(ids.dave)).toEqual([ids.free]);
    expect(await filesSeenBy(ids.carol)).toEqual([ids.free]);
  });

  it("drafts and visitors get no files", async () => {
    expect(await errorOf(filesSeenBy(null))).toMatch(/permission denied/i);
    expect(await filesSeenBy(ids.alice)).not.toContain(ids.draft);
  });

  it("staff see all files", async () => {
    expect((await filesSeenBy(ids.staff)).sort()).toEqual(
      [ids.paid, ids.unpaid, ids.draft, ids.free].sort(),
    );
  });

  it("a student cannot upload or delete lesson files", async () => {
    const insert = await errorOf(
      asUser(db, ids.alice, (tx) =>
        tx.query("insert into storage.objects (bucket_id, name) values ('lesson-files', $1)", [
          `${ids.paid}/evil.pdf`,
        ]),
      ),
    );
    expect(insert).toMatch(/row-level security/i);
    const removed = await asUser(
      db,
      ids.alice,
      async (tx) =>
        (
          await tx.query(
            "delete from storage.objects where bucket_id = 'lesson-files' returning id",
          )
        ).rows,
    );
    expect(removed).toEqual([]);
  });

  it("staff can upload", async () => {
    await asUser(db, ids.staff, (tx) =>
      tx.query("insert into storage.objects (bucket_id, name) values ('lesson-files', $1)", [
        `${ids.paid}/staff.pdf`,
      ]),
    );
  });
});

describe("authoring is staff only", () => {
  it("students cannot create, change or publish lessons or resources", async () => {
    const create = await errorOf(
      asUser(db, ids.alice, (tx) =>
        tx.query(
          "insert into public.lessons (class_id, title_en, title_si, billing_month) values ($1, 'x', 'x', $2)",
          [ids.classA, PAID],
        ),
      ),
    );
    expect(create).toMatch(/row-level security/i);

    const changed = await asUser(
      db,
      ids.alice,
      async (tx) =>
        (
          await tx.query("update public.lessons set status = 'draft' where id = $1 returning id", [
            ids.paid,
          ])
        ).rows,
    );
    expect(changed).toEqual([]);

    const resource = await errorOf(
      asUser(db, ids.alice, (tx) =>
        tx.query(
          "insert into public.lesson_resources (lesson_id, kind, title, external_url) values ($1, 'link', 'x', 'https://example.test')",
          [ids.paid],
        ),
      ),
    );
    expect(resource).toMatch(/row-level security/i);
  });

  it("published_at is set on first publish and survives unpublishing", async () => {
    const id = await lesson(ids.classA, PAID, "draft");
    const draft = await one<{ published_at: string | null }>(
      "select published_at from public.lessons where id = $1",
      [id],
    );
    expect(draft.published_at).toBeNull();

    await asUser(db, ids.staff, (tx) =>
      tx.query("update public.lessons set status = 'published' where id = $1", [id]),
    );
    const first = (
      await one<{ published_at: string }>("select published_at from public.lessons where id = $1", [
        id,
      ])
    ).published_at;
    expect(first).not.toBeNull();

    await asUser(db, ids.staff, (tx) =>
      tx.query("update public.lessons set status = 'draft', published_at = null where id = $1", [
        id,
      ]),
    );
    await asUser(db, ids.staff, (tx) =>
      tx.query("update public.lessons set status = 'published' where id = $1", [id]),
    );
    const again = (
      await one<{ published_at: string }>("select published_at from public.lessons where id = $1", [
        id,
      ])
    ).published_at;
    expect(again).toEqual(first);
  });
});

describe("resource constraints", () => {
  const insert = (sql: string, params: unknown[]) =>
    errorOf(
      asUser(db, ids.staff, (tx) => tx.query(`insert into public.lesson_resources ${sql}`, params)),
    );

  it("a file must be in its own lesson's folder", async () => {
    expect(
      await insert("(lesson_id, kind, title, storage_path) values ($1, 'pdf', 'x', $2)", [
        ids.paid,
        `${ids.unpaid}/a.pdf`,
      ]),
    ).toMatch(/lesson_resources_path_in_lesson_folder/);
  });

  it("a file path cannot climb out of the folder", async () => {
    expect(
      await insert("(lesson_id, kind, title, storage_path) values ($1, 'pdf', 'x', $2)", [
        ids.paid,
        `${ids.paid}/../${ids.unpaid}/a.pdf`,
      ]),
    ).toMatch(/lesson_resources_path_in_lesson_folder/);
  });

  it("a video must be an external link from an allowed provider", async () => {
    expect(
      await insert("(lesson_id, kind, title, storage_path) values ($1, 'video', 'x', $2)", [
        ids.paid,
        `${ids.paid}/v.mp4`,
      ]),
    ).toMatch(/lesson_resources_video_is_external/);
    expect(
      await insert(
        "(lesson_id, kind, title, external_url, video_provider) values ($1, 'video', 'x', 'https://example.test/v', 'bunny')",
        [ids.paid],
      ),
    ).toMatch(/lesson_resources_video_provider_allowed/);
    expect(
      await insert(
        "(lesson_id, kind, title, external_url, video_provider) values ($1, 'video', 'x', 'https://vimeo.com/123456789', 'vimeo')",
        [ids.paid],
      ),
    ).toBeNull();
  });
});

describe("record_lesson_progress", () => {
  const record = (
    uid: string | null,
    lesson: string,
    percent: number,
    position = 0,
    complete = false,
  ) =>
    asUser(db, uid, async (tx) => {
      const { rows } = await tx.query<{
        progress_percent: number;
        last_position_seconds: number;
        completed_at: string | null;
      }>("select * from public.record_lesson_progress($1, $2, $3, $4)", [
        lesson,
        percent,
        position,
        complete,
      ]);
      return rows[0]!;
    });

  it("saves progress for a lesson the student can open, and never moves it backwards", async () => {
    expect((await record(ids.alice, ids.paid, 40, 120)).progress_percent).toBe(40);
    const lower = await record(ids.alice, ids.paid, 10, 30);
    expect(lower.progress_percent).toBe(40);
    expect(lower.last_position_seconds).toBe(30);
  });

  it("completing is permanent and sets completed_at", async () => {
    const done = await record(ids.alice, ids.paid, 0, 0, true);
    expect(done.progress_percent).toBe(100);
    expect(done.completed_at).not.toBeNull();
    const later = await record(ids.alice, ids.paid, 5);
    expect(later.progress_percent).toBe(100);
    expect(later.completed_at).toEqual(done.completed_at);
  });

  it("clamps out-of-range values", async () => {
    expect((await record(ids.alice, ids.free, 500)).progress_percent).toBe(100);
  });

  it("is refused for an unpaid month, a draft, an expired enrolment and a non-enrolled student", async () => {
    for (const [uid, lessonId] of [
      [ids.alice, ids.unpaid],
      [ids.alice, ids.draft],
      [ids.bob, ids.paid],
      [ids.dave, ids.paid],
      [ids.carol, ids.paid],
    ] as const) {
      expect(await errorOf(record(uid, lessonId, 50))).toMatch(/row-level security/i);
    }
  });

  it("works for a free preview even when not enrolled", async () => {
    expect((await record(ids.carol, ids.free, 30)).progress_percent).toBe(30);
  });

  it("is not callable by visitors", async () => {
    expect(await errorOf(record(null, ids.paid, 50))).toMatch(/permission denied/i);
  });

  it("a student cannot read or change someone else's progress", async () => {
    const seen = await asUser(
      db,
      ids.carol,
      async (tx) => (await tx.query("select student_id from public.lesson_progress")).rows,
    );
    expect(seen).toEqual([{ student_id: ids.carol }]);
    const changed = await asUser(
      db,
      ids.carol,
      async (tx) =>
        (
          await tx.query(
            "update public.lesson_progress set progress_percent = 0 where student_id = $1 returning id",
            [ids.alice],
          )
        ).rows,
    );
    expect(changed).toEqual([]);
  });
});

describe("function privileges (regression)", () => {
  it("the published_at trigger function is not executable by PUBLIC, anon or students", async () => {
    const r = await one<{ pub: boolean; anon: boolean; auth: boolean }>(
      `select has_function_privilege('public', 'private.lessons_set_published_at()', 'execute') as pub,
              has_function_privilege('anon', 'private.lessons_set_published_at()', 'execute') as anon,
              has_function_privilege('authenticated', 'private.lessons_set_published_at()', 'execute') as auth`,
    );
    expect(r).toEqual({ pub: false, anon: false, auth: false });
  });

  it("record_lesson_progress is executable by students only", async () => {
    const r = await one<{ pub: boolean; anon: boolean; auth: boolean }>(
      `select has_function_privilege('public', 'public.record_lesson_progress(uuid,integer,integer,boolean)', 'execute') as pub,
              has_function_privilege('anon', 'public.record_lesson_progress(uuid,integer,integer,boolean)', 'execute') as anon,
              has_function_privilege('authenticated', 'public.record_lesson_progress(uuid,integer,integer,boolean)', 'execute') as auth`,
    );
    expect(r).toEqual({ pub: false, anon: false, auth: true });
  });
});

describe("progress cannot be forged for someone else or for a locked lesson (regression)", () => {
  it("direct inserts are refused for another student and for a lesson the student cannot open", async () => {
    const asOther = await errorOf(
      asUser(db, ids.carol, (tx) =>
        tx.query(
          "insert into public.lesson_progress (student_id, lesson_id, progress_percent) values ($1, $2, 100)",
          [ids.bob, ids.free],
        ),
      ),
    );
    expect(asOther).toMatch(/row-level security/i);

    const locked = await errorOf(
      asUser(db, ids.bob, (tx) =>
        tx.query(
          "insert into public.lesson_progress (student_id, lesson_id, progress_percent, completed_at) values ($1, $2, 100, now())",
          [ids.bob, ids.paid],
        ),
      ),
    );
    expect(locked).toMatch(/row-level security/i);
  });

  it("a student cannot hand their progress row to another student", async () => {
    await asUser(db, ids.alice, (tx) =>
      tx.query("select * from public.record_lesson_progress($1, 10, 0, false)", [ids.paid]),
    );
    const moved = await errorOf(
      asUser(db, ids.alice, (tx) =>
        tx.query("update public.lesson_progress set student_id = $1 where student_id = $2", [
          ids.bob,
          ids.alice,
        ]),
      ),
    );
    expect(moved).toMatch(/row-level security/i);
  });

  it("completion is self-reported by design: a student can only affect their own row", async () => {
    const rows = await asUser(
      db,
      ids.alice,
      async (tx) =>
        (await tx.query<{ student_id: string }>("select student_id from public.lesson_progress"))
          .rows,
    );
    expect(rows.every((r) => r.student_id === ids.alice)).toBe(true);
  });
});
