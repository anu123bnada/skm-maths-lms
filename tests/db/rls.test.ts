import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

const MONTH = "2027-01-01";

let db: PGlite;
const ids = {
  admin: "",
  staff: "",
  alice: "", // enrolled student
  bob: "", // registered student, not enrolled
  publishedClass: "",
  draftClass: "",
  invoice: "",
  lesson: "",
  assessment: "",
  q1: "",
  q2: "",
  q1Correct: "",
  q2Wrong: "",
};

async function one<T extends Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const { rows } = await db.query<T>(sql, params);
  return rows[0]!;
}

beforeAll(async () => {
  db = await createDatabase();

  ids.admin = await createUser(db, "admin", "admin");
  ids.staff = await createUser(db, "staff", "staff");
  ids.alice = await createUser(db, "alice");
  ids.bob = await createUser(db, "bob");

  const grade = await one<{ id: string }>("select id from public.grades where level = 10");
  const year = await one<{ id: string }>("select id from public.academic_years limit 1");

  for (const student of [ids.alice, ids.bob]) {
    await db.query("insert into public.students (id, grade_id, status) values ($1, $2, 'active')", [
      student,
      grade.id,
    ]);
  }

  const classSql = `insert into public.classes
      (academic_year_id, grade_id, slug, title_en, title_si, mode, status)
    values ($1, $2, $3, $4, $4, 'online', $5) returning id`;
  ids.publishedClass = (
    await one<{ id: string }>(classSql, [
      year.id,
      grade.id,
      "g10-online",
      "G10 Online",
      "published",
    ])
  ).id;
  ids.draftClass = (
    await one<{ id: string }>(classSql, [year.id, grade.id, "g10-draft", "G10 Draft", "draft"])
  ).id;

  const enrollment = await one<{ id: string }>(
    `insert into public.enrollments (student_id, class_id, status)
     values ($1, $2, 'active') returning id`,
    [ids.alice, ids.publishedClass],
  );
  ids.invoice = (
    await one<{ id: string }>(
      `insert into public.invoices (enrollment_id, student_id, class_id, billing_month, amount_lkr)
       values ($1, $2, $3, $4, 2500) returning id`,
      [enrollment.id, ids.alice, ids.publishedClass, MONTH],
    )
  ).id;

  ids.lesson = (
    await one<{ id: string }>(
      `insert into public.lessons (class_id, title_en, title_si, billing_month, status)
       values ($1, 'Algebra 1', 'Algebra 1', $2, 'published') returning id`,
      [ids.publishedClass, MONTH],
    )
  ).id;
  await db.query(
    `insert into public.lesson_resources (lesson_id, kind, title, external_url)
     values ($1, 'video', 'Recording', 'https://video.example.test/1')`,
    [ids.lesson],
  );

  ids.assessment = (
    await one<{ id: string }>(
      `insert into public.assessments (class_id, title_en, title_si, billing_month, status)
       values ($1, 'Quiz 1', 'Quiz 1', $2, 'published') returning id`,
      [ids.publishedClass, MONTH],
    )
  ).id;

  for (const key of ["q1", "q2"] as const) {
    const q = await one<{ id: string }>(
      "insert into public.questions (assessment_id, body_en, marks) values ($1, $2, 1) returning id",
      [ids.assessment, key],
    );
    ids[key] = q.id;
    const right = await one<{ id: string }>(
      "insert into public.question_options (question_id, label, body_en) values ($1, 'A', 'right') returning id",
      [q.id],
    );
    const wrong = await one<{ id: string }>(
      "insert into public.question_options (question_id, label, body_en) values ($1, 'B', 'wrong') returning id",
      [q.id],
    );
    await db.query(
      "insert into public.question_answer_keys (question_id, correct_option_id) values ($1, $2)",
      [q.id, right.id],
    );
    if (key === "q1") ids.q1Correct = right.id;
    else ids.q2Wrong = wrong.id;
  }
});

describe("anonymous visitors", () => {
  it("see published classes only", async () => {
    const rows = await asUser(
      db,
      null,
      async (tx) => (await tx.query("select slug from public.classes")).rows,
    );
    expect(rows).toEqual([{ slug: "g10-online" }]);
  });

  it("cannot read profiles, invoices or lessons", async () => {
    for (const table of ["profiles", "invoices", "lessons", "payments", "audit_logs"]) {
      const error = await errorOf(
        asUser(db, null, (tx) => tx.query(`select 1 from public.${table}`)),
      );
      expect(error, table).toMatch(/permission denied/);
    }
  });

  it("cannot write contact messages directly", async () => {
    const error = await errorOf(
      asUser(db, null, (tx) =>
        tx.query(
          "insert into public.contact_messages (full_name, email, message) values ('x', 'x@example.test', 'hi')",
        ),
      ),
    );
    expect(error).toMatch(/permission denied/);
  });
});

describe("roles", () => {
  it("a student reads only their own profile; staff read all", async () => {
    const count = (uid: string) =>
      asUser(db, uid, async (tx) =>
        Number(
          (await tx.query<{ n: number }>("select count(*)::int as n from public.profiles")).rows[0]!
            .n,
        ),
      );
    expect(await count(ids.alice)).toBe(1);
    expect(await count(ids.staff)).toBe(4);
  });

  it("a student cannot promote themselves", async () => {
    const error = await errorOf(
      asUser(db, ids.alice, (tx) =>
        tx.query("update public.profiles set role = 'admin' where id = $1", [ids.alice]),
      ),
    );
    expect(error).toMatch(/cannot be changed/);
  });

  it("staff cannot change roles, admins can", async () => {
    const staffError = await errorOf(
      asUser(db, ids.staff, (tx) =>
        tx.query("update public.profiles set role = 'staff' where id = $1", [ids.bob]),
      ),
    );
    expect(staffError).toMatch(/cannot be changed/);

    const rows = await asUser(db, ids.admin, async (tx) => {
      await tx.query("update public.profiles set role = 'staff' where id = $1", [ids.bob]);
      const result = await tx.query("select role from public.profiles where id = $1", [ids.bob]);
      await tx.query("update public.profiles set role = 'student' where id = $1", [ids.bob]);
      return result.rows;
    });
    expect(rows).toEqual([{ role: "staff" }]);
  });

  it("a student can edit their own name", async () => {
    const rows = await asUser(
      db,
      ids.alice,
      async (tx) =>
        (
          await tx.query(
            "update public.profiles set full_name = 'Alice P' where id = $1 returning full_name",
            [ids.alice],
          )
        ).rows,
    );
    expect(rows).toEqual([{ full_name: "Alice P" }]);
  });

  it("only admins read the audit log, and nobody writes to it through the API", async () => {
    const count = (uid: string) =>
      asUser(db, uid, async (tx) =>
        Number(
          (await tx.query<{ n: number }>("select count(*)::int as n from public.audit_logs"))
            .rows[0]!.n,
        ),
      );
    expect(await count(ids.staff)).toBe(0);
    expect(await count(ids.admin)).toBeGreaterThan(0);

    const error = await errorOf(
      asUser(db, ids.admin, (tx) =>
        tx.query("insert into public.audit_logs (action, table_name) values ('X', 'x')"),
      ),
    );
    expect(error).toMatch(/permission denied/);
  });
});

describe("student self-registration", () => {
  it("must start pending and cannot self-activate", async () => {
    const carol = await createUser(db, "carol");

    const activeError = await errorOf(
      asUser(db, carol, (tx) =>
        tx.query("insert into public.students (id, status) values ($1, 'active')", [carol]),
      ),
    );
    expect(activeError).toMatch(/row-level security/);

    // Since the onboarding migration, a student row must carry grade, batch and the
    // consent record; a bare insert is refused (see onboarding.test.ts for the full flow).
    const bareError = await errorOf(
      asUser(db, carol, (tx) => tx.query("insert into public.students (id) values ($1)", [carol])),
    );
    expect(bareError).toMatch(/row-level security/);

    await asUser(db, carol, (tx) =>
      tx.query(
        `insert into public.students
           (id, grade_id, academic_year_id, privacy_version, privacy_accepted_at, guardian_consent_at)
         values ($1, (select id from public.grades where level = 7),
                 (select id from public.academic_years limit 1), 'test', now(), now())`,
        [carol],
      ),
    );

    const updateError = await errorOf(
      asUser(db, carol, (tx) =>
        tx.query("update public.students set status = 'active' where id = $1", [carol]),
      ),
    );
    expect(updateError).toMatch(/cannot be changed/);
  });

  it("cannot create a student row for someone else", async () => {
    const dave = await createUser(db, "dave");
    const error = await errorOf(
      asUser(db, ids.bob, (tx) => tx.query("insert into public.students (id) values ($1)", [dave])),
    );
    expect(error).toMatch(/row-level security/);
  });
});

describe("billing and lesson access", () => {
  const resources = (uid: string) =>
    asUser(
      db,
      uid,
      async (tx) => (await tx.query("select title from public.lesson_resources")).rows.length,
    );

  it("students never see each other's invoices", async () => {
    const bobSees = await asUser(
      db,
      ids.bob,
      async (tx) => (await tx.query("select id from public.invoices")).rows,
    );
    expect(bobSees).toEqual([]);
  });

  it("an enrolled but unpaid student sees the lesson title, not its resources", async () => {
    const lessons = await asUser(
      db,
      ids.alice,
      async (tx) => (await tx.query("select id from public.lessons")).rows,
    );
    expect(lessons).toHaveLength(1);
    expect(await resources(ids.alice)).toBe(0);
  });

  it("a student who is not enrolled sees neither", async () => {
    const lessons = await asUser(
      db,
      ids.bob,
      async (tx) => (await tx.query("select id from public.lessons")).rows,
    );
    expect(lessons).toEqual([]);
    expect(await resources(ids.bob)).toBe(0);
  });

  it("a student cannot record a payment as already verified", async () => {
    const error = await errorOf(
      asUser(db, ids.alice, (tx) =>
        tx.query(
          `insert into public.payments (invoice_id, student_id, amount_lkr, method, status, reviewed_at)
           values ($1, $2, 2500, 'bank_transfer', 'verified', now())`,
          [ids.invoice, ids.alice],
        ),
      ),
    );
    expect(error).toMatch(/row-level security/);
  });

  it("a student cannot pay against another student's invoice", async () => {
    const error = await errorOf(
      asUser(db, ids.bob, (tx) =>
        tx.query(
          `insert into public.payments (invoice_id, student_id, amount_lkr, method)
           values ($1, $2, 2500, 'bank_transfer')`,
          [ids.invoice, ids.bob],
        ),
      ),
    );
    expect(error).toMatch(/row-level security/);
  });

  it("slip submitted -> pending review -> staff verify -> resources unlock", async () => {
    await asUser(db, ids.alice, (tx) =>
      tx.query(
        `insert into public.payments (invoice_id, student_id, amount_lkr, method, slip_path)
         values ($1, $2, 2500, 'bank_transfer', $3)`,
        [ids.invoice, ids.alice, `${ids.alice}/slip.jpg`],
      ),
    );
    expect(await one("select status from public.invoices where id = $1", [ids.invoice])).toEqual({
      status: "pending_review",
    });
    expect(await resources(ids.alice)).toBe(0);

    // The student has no UPDATE policy on payments, so this silently matches no rows.
    const selfVerify = await asUser(
      db,
      ids.alice,
      async (tx) =>
        (
          await tx.query(
            "update public.payments set status = 'verified', reviewed_at = now() returning id",
          )
        ).rows,
    );
    expect(selfVerify).toEqual([]);

    await asUser(db, ids.staff, (tx) =>
      tx.query(
        `update public.payments set status = 'verified', reviewed_at = now(), reviewed_by = $1
         where invoice_id = $2`,
        [ids.staff, ids.invoice],
      ),
    );
    expect(await one("select status from public.invoices where id = $1", [ids.invoice])).toEqual({
      status: "paid",
    });
    expect(await resources(ids.alice)).toBe(1);
    expect(await resources(ids.bob)).toBe(0);
  });
});

describe("assessments", () => {
  let attemptId = "";

  it("questions are hidden until an attempt is started", async () => {
    const rows = await asUser(
      db,
      ids.alice,
      async (tx) => (await tx.query("select id from public.questions")).rows,
    );
    expect(rows).toEqual([]);
  });

  it("a student without access cannot start an attempt", async () => {
    const error = await errorOf(
      asUser(db, ids.bob, (tx) => tx.query("select public.start_attempt($1)", [ids.assessment])),
    );
    expect(error).toMatch(/no access/);
  });

  it("attempts cannot be inserted directly", async () => {
    const error = await errorOf(
      asUser(db, ids.alice, (tx) =>
        tx.query(
          `insert into public.assessment_attempts (assessment_id, student_id, attempt_no, score)
           values ($1, $2, 1, 100)`,
          [ids.assessment, ids.alice],
        ),
      ),
    );
    expect(error).toMatch(/row-level security/);
  });

  it("starting an attempt reveals questions and options but never the answer key", async () => {
    const result = await asUser(db, ids.alice, async (tx) => {
      const attempt = await tx.query<{ id: string }>("select id from public.start_attempt($1)", [
        ids.assessment,
      ]);
      const again = await tx.query<{ id: string }>("select id from public.start_attempt($1)", [
        ids.assessment,
      ]);
      return {
        attempt: attempt.rows[0]!.id,
        resumed: again.rows[0]!.id,
        questions: (await tx.query("select id from public.questions")).rows.length,
        options: (await tx.query("select id from public.question_options")).rows.length,
        keys: (await tx.query("select question_id from public.question_answer_keys")).rows.length,
      };
    });
    attemptId = result.attempt;
    expect(result.resumed).toBe(result.attempt);
    expect(result).toMatchObject({ questions: 2, options: 4, keys: 0 });
  });

  it("a student can answer but cannot award themselves marks", async () => {
    await asUser(db, ids.alice, async (tx) => {
      await tx.query(
        "insert into public.attempt_answers (attempt_id, question_id, selected_option_id) values ($1, $2, $3)",
        [attemptId, ids.q1, ids.q1Correct],
      );
      await tx.query(
        "insert into public.attempt_answers (attempt_id, question_id, selected_option_id) values ($1, $2, $3)",
        [attemptId, ids.q2, ids.q2Wrong],
      );
    });

    const insertError = await errorOf(
      asUser(db, ids.alice, (tx) =>
        tx.query(
          "insert into public.attempt_answers (attempt_id, question_id, marks_awarded) values ($1, $2, 99)",
          [attemptId, ids.q1],
        ),
      ),
    );
    expect(insertError).toMatch(/row-level security/);

    const updateError = await errorOf(
      asUser(db, ids.alice, (tx) =>
        tx.query("update public.attempt_answers set marks_awarded = 99 where attempt_id = $1", [
          attemptId,
        ]),
      ),
    );
    expect(updateError).toMatch(/cannot be changed/);
  });

  it("submitting grades the attempt and locks the answers", async () => {
    const rows = await asUser(
      db,
      ids.alice,
      async (tx) =>
        (
          await tx.query<{ status: string; score: string; max_score: string }>(
            "select status, score, max_score from public.submit_attempt($1)",
            [attemptId],
          )
        ).rows,
    );
    expect(rows[0]!.status).toBe("graded");
    expect(Number(rows[0]!.score)).toBe(1);
    expect(Number(rows[0]!.max_score)).toBe(2);

    const changed = await asUser(
      db,
      ids.alice,
      async (tx) =>
        (
          await tx.query(
            "update public.attempt_answers set selected_option_id = null where attempt_id = $1 returning id",
            [attemptId],
          )
        ).rows,
    );
    expect(changed).toEqual([]);
  });

  it("refuses a second attempt when max_attempts is 1", async () => {
    const error = await errorOf(
      asUser(db, ids.alice, (tx) => tx.query("select public.start_attempt($1)", [ids.assessment])),
    );
    expect(error).toMatch(/no attempts remaining/);
  });

  it("another student cannot submit someone else's attempt", async () => {
    const error = await errorOf(
      asUser(db, ids.bob, (tx) => tx.query("select public.submit_attempt($1)", [attemptId])),
    );
    expect(error).toMatch(/attempt not found/);
  });
});
