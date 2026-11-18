/**
 * Shared fixture for the Agent 09 security suite: a small school with two paying
 * students, one unpaid student, one outsider, staff and an admin.
 *
 * Everything runs in PGlite against the real migrations (see tests/db/harness.ts).
 */
import type { PGlite } from "@electric-sql/pglite";

import { createDatabase, createUser } from "../db/harness";

export const MONTH = "2027-01-01";
export const OTHER_MONTH = "2027-02-01";

export type World = Awaited<ReturnType<typeof buildWorld>>;

export async function one<T extends Record<string, unknown>>(
  db: PGlite,
  sql: string,
  params: unknown[] = [],
): Promise<T> {
  const { rows } = await db.query<T>(sql, params);
  return rows[0]!;
}

export async function buildWorld() {
  const db = await createDatabase();

  const ids = {
    admin: await createUser(db, "admin", "admin"),
    staff: await createUser(db, "staff", "staff"),
    alice: await createUser(db, "alice"), // enrolled, January paid
    bob: await createUser(db, "bob"), // enrolled, January unpaid
    eve: await createUser(db, "eve"), // registered, not enrolled
    ghost: await createUser(db, "ghost"), // signed in, never completed registration
  };

  const grade = await one<{ id: string }>(db, "select id from public.grades where level = 10");
  const year = await one<{ id: string }>(db, "select id from public.academic_years limit 1");

  for (const student of [ids.alice, ids.bob, ids.eve]) {
    await db.query("insert into public.students (id, grade_id, status) values ($1, $2, 'active')", [
      student,
      grade.id,
    ]);
  }

  const classSql = `insert into public.classes
      (academic_year_id, grade_id, slug, title_en, title_si, mode, status)
    values ($1, $2, $3, $3, $3, 'online', $4) returning id`;
  const classId = (await one<{ id: string }>(db, classSql, [year.id, grade.id, "g10", "published"]))
    .id;
  const otherClassId = (
    await one<{ id: string }>(db, classSql, [year.id, grade.id, "g10-other", "published"])
  ).id;

  const enrol = async (student: string, cls: string) =>
    (
      await one<{ id: string }>(
        db,
        `insert into public.enrollments (student_id, class_id, status)
         values ($1, $2, 'active') returning id`,
        [student, cls],
      )
    ).id;
  const aliceEnrolment = await enrol(ids.alice, classId);
  const bobEnrolment = await enrol(ids.bob, classId);

  const invoice = async (enrolment: string, student: string, month: string, status: string) =>
    (
      await one<{ id: string }>(
        db,
        `insert into public.invoices (enrollment_id, student_id, class_id, billing_month, amount_lkr, status, paid_at)
         values ($1, $2, $3, $4, 2500, $5::public.invoice_status, case when $5::text = 'paid' then now() end) returning id`,
        [enrolment, student, classId, month, status],
      )
    ).id;
  const aliceInvoice = await invoice(aliceEnrolment, ids.alice, MONTH, "paid");
  const aliceFebInvoice = await invoice(aliceEnrolment, ids.alice, OTHER_MONTH, "unpaid");
  const bobInvoice = await invoice(bobEnrolment, ids.bob, MONTH, "unpaid");

  const lessonSql = `insert into public.lessons (class_id, title_en, title_si, billing_month, status, is_free_preview)
    values ($1, $2, $2, $3, $4, $5) returning id`;
  const lesson = await one<{ id: string }>(db, lessonSql, [
    classId,
    "Jan lesson",
    MONTH,
    "published",
    false,
  ]);
  const febLesson = await one<{ id: string }>(db, lessonSql, [
    classId,
    "Feb lesson",
    OTHER_MONTH,
    "published",
    false,
  ]);
  const draftLesson = await one<{ id: string }>(db, lessonSql, [
    classId,
    "Draft lesson",
    MONTH,
    "draft",
    false,
  ]);
  const previewLesson = await one<{ id: string }>(db, lessonSql, [
    classId,
    "Preview",
    MONTH,
    "published",
    true,
  ]);

  for (const l of [lesson, febLesson, draftLesson, previewLesson]) {
    await db.query(
      `insert into public.lesson_resources (lesson_id, kind, title, external_url)
       values ($1, 'video', 'secret-video', 'https://video.example.test/' || $2::text)`,
      [l.id, l.id],
    );
  }

  const assessment = await one<{ id: string }>(
    db,
    `insert into public.assessments (class_id, title_en, title_si, billing_month, status, max_attempts)
     values ($1, 'Quiz', 'Quiz', $2, 'published', 2) returning id`,
    [classId, MONTH],
  );

  async function question(body: string, marks: number) {
    const q = await one<{ id: string }>(
      db,
      "insert into public.questions (assessment_id, body_en, marks) values ($1, $2, $3) returning id",
      [assessment.id, body, marks],
    );
    const right = await one<{ id: string }>(
      db,
      "insert into public.question_options (question_id, label, body_en) values ($1, 'A', 'right') returning id",
      [q.id],
    );
    const wrong = await one<{ id: string }>(
      db,
      "insert into public.question_options (question_id, label, body_en) values ($1, 'B', 'wrong') returning id",
      [q.id],
    );
    await db.query(
      "insert into public.question_answer_keys (question_id, correct_option_id) values ($1, $2)",
      [q.id, right.id],
    );
    return { id: q.id, right: right.id, wrong: wrong.id };
  }
  const q1 = await question("one", 2);
  const q2 = await question("two", 3);

  const short = await one<{ id: string }>(
    db,
    `insert into public.questions (assessment_id, kind, body_en, marks) values ($1, 'short_answer', 'x?', 4) returning id`,
    [assessment.id],
  );
  await db.query(
    "insert into public.question_answer_keys (question_id, accepted_answers) values ($1, array['12', 'twelve'])",
    [short.id],
  );
  const structured = await one<{ id: string }>(
    db,
    `insert into public.questions (assessment_id, kind, body_en, marks) values ($1, 'structured', 'show', 5) returning id`,
    [assessment.id],
  );

  return {
    db,
    ids,
    classId,
    otherClassId,
    aliceEnrolment,
    bobEnrolment,
    invoices: { alice: aliceInvoice, aliceFeb: aliceFebInvoice, bob: bobInvoice },
    lessons: {
      jan: lesson.id,
      feb: febLesson.id,
      draft: draftLesson.id,
      preview: previewLesson.id,
    },
    assessment: assessment.id,
    q1,
    q2,
    short: short.id,
    structured: structured.id,
  };
}
