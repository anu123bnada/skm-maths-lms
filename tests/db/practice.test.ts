import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/**
 * Practice Hub: access rules, answer-key secrecy, scoring, time limits, manual marking
 * and attempt authorization, all exercised as the real database roles.
 */

let db: PGlite;
const ids = {
  admin: "",
  staff: "",
  amara: "", // active, grade 10
  kasun: "", // active, grade 10 (second student, for isolation)
  nimali: "", // active, grade 9
  pending: "", // grade 10 but not approved yet
  grade9: "",
  grade10: "",
  topic: "",
  topicDraft: "",
  topicEmpty: "",
  paper: "",
  q1: "", // mcq, 2 marks
  q2: "", // mcq, 1 mark
  q3: "", // written, 4 marks
  q1Correct: "",
  q1Wrong: "",
  q2Correct: "",
  q2Wrong: "",
};

const one = async <T>(tx: Transaction | PGlite, sql: string, params: unknown[] = []) =>
  (await tx.query<T>(sql, params)).rows[0]!;

async function addMcq(
  topic: string,
  marks: number,
  publish = true,
  paperId: string | null = null,
  no: number | null = null,
) {
  const q = await one<{ id: string }>(
    db,
    `insert into public.practice_questions (grade_id, topic_id, paper_id, paper_question_no, kind, marks, body_en)
     values ($1, $2, $3, $4, 'mcq', $5, 'TEST question') returning id`,
    [ids.grade10, topic, paperId, no, marks],
  );
  const right = await one<{ id: string }>(
    db,
    `insert into public.practice_options (question_id, label, body_en) values ($1, 'A', 'right') returning id`,
    [q.id],
  );
  const wrong = await one<{ id: string }>(
    db,
    `insert into public.practice_options (question_id, label, body_en) values ($1, 'B', 'wrong') returning id`,
    [q.id],
  );
  await db.query(
    `insert into public.practice_answer_keys (question_id, correct_option_id, explanation_en) values ($1, $2, 'because')`,
    [q.id, right.id],
  );
  if (publish) {
    await db.query("update public.practice_questions set status = 'published' where id = $1", [
      q.id,
    ]);
  }
  return { id: q.id, right: right.id, wrong: wrong.id };
}

async function addStudent(name: string, gradeId: string, status = "active") {
  const id = await createUser(db, name);
  await db.query("insert into public.students (id, grade_id, status) values ($1, $2, $3)", [
    id,
    gradeId,
    status,
  ]);
  return id;
}

const start = (
  uid: string,
  topic: string,
  extra: { count?: number; minutes?: number | null; difficulty?: string | null } = {},
) =>
  asUser(db, uid, (tx) =>
    one<{ id: string; expires_at: string | null }>(
      tx,
      "select * from public.practice_start_attempt('topic', $1, null, $2, $3, $4)",
      [topic, extra.count ?? 10, extra.difficulty ?? null, extra.minutes ?? null],
    ),
  );

const save = (
  uid: string,
  attempt: string,
  question: string,
  option: string | null,
  text: string | null = null,
) =>
  asUser(db, uid, (tx) =>
    tx.query("select public.practice_save_answer($1, $2, $3, $4)", [
      attempt,
      question,
      option,
      text,
    ]),
  );

const submit = (uid: string, attempt: string) =>
  asUser(db, uid, (tx) =>
    one<Record<string, unknown>>(tx, "select * from public.practice_submit_attempt($1)", [attempt]),
  );

/** Lets the clock run out: moves the attempt's window into the past. */
const expire = (attempt: string) =>
  db.query(
    `update public.practice_attempts
     set started_at = now() - interval '2 hours', expires_at = now() - interval '1 hour' where id = $1`,
    [attempt],
  );

beforeAll(async () => {
  db = await createDatabase();
  ids.admin = await createUser(db, "admin", "admin");
  ids.staff = await createUser(db, "staff", "staff");
  ids.grade9 = (await one<{ id: string }>(db, "select id from public.grades where level = 9")).id;
  ids.grade10 = (await one<{ id: string }>(db, "select id from public.grades where level = 10")).id;
  ids.amara = await addStudent("amara", ids.grade10);
  ids.kasun = await addStudent("kasun", ids.grade10);
  ids.nimali = await addStudent("nimali", ids.grade9);
  ids.pending = await addStudent("pending", ids.grade10, "pending");

  const topic = (name: string, status: string) =>
    one<{ id: string }>(
      db,
      `insert into public.practice_topics (grade_id, name_en, name_si, status) values ($1, $2, $2, $3) returning id`,
      [ids.grade10, name, status],
    ).then((r) => r.id);
  ids.topic = await topic("TEST Algebra", "published");
  ids.topicDraft = await topic("TEST Draft topic", "draft");
  ids.topicEmpty = await topic("TEST Empty topic", "published");

  ids.paper = (
    await one<{ id: string }>(
      db,
      `insert into public.practice_papers (grade_id, kind, exam_year, title_en, title_si, duration_minutes, status)
       values ($1, 'past_paper', 2019, 'TEST paper', 'TEST paper', 30, 'published') returning id`,
      [ids.grade10],
    )
  ).id;

  const q1 = await addMcq(ids.topic, 2, true, ids.paper, 1);
  const q2 = await addMcq(ids.topic, 1, true, ids.paper, 2);
  ids.q1 = q1.id;
  ids.q1Correct = q1.right;
  ids.q1Wrong = q1.wrong;
  ids.q2 = q2.id;
  ids.q2Correct = q2.right;
  ids.q2Wrong = q2.wrong;
  ids.q3 = (
    await one<{ id: string }>(
      db,
      `insert into public.practice_questions (grade_id, topic_id, kind, marks, body_en, status)
       values ($1, $2, 'written', 4, 'TEST written', 'published') returning id`,
      [ids.grade10, ids.topic],
    )
  ).id;
  await db.query(
    "insert into public.practice_answer_keys (question_id, model_answer_en) values ($1, 'model answer')",
    [ids.q3],
  );
});

describe("practice access rule (one function)", () => {
  it("lets an active student see published topics of their own grade only", async () => {
    const own = await asUser(db, ids.amara, (tx) =>
      tx.query("select id from public.practice_topics"),
    );
    expect(own.rows).toHaveLength(2); // the draft one is hidden
    const other = await asUser(db, ids.nimali, (tx) =>
      tx.query("select id from public.practice_topics"),
    );
    expect(other.rows).toHaveLength(0);
    const pending = await asUser(db, ids.pending, (tx) =>
      tx.query("select id from public.practice_topics"),
    );
    expect(pending.rows).toHaveLength(0);
  });

  it("gives anonymous visitors nothing", async () => {
    expect(
      await errorOf(asUser(db, null, (tx) => tx.query("select * from public.practice_topics"))),
    ).toMatch(/permission denied/);
  });

  it("refuses to start an attempt for another grade, an unapproved student or an unpublished topic", async () => {
    expect(await errorOf(start(ids.nimali, ids.topic))).toMatch(/practice_no_access/);
    expect(await errorOf(start(ids.pending, ids.topic))).toMatch(/practice_no_access/);
    expect(await errorOf(start(ids.amara, ids.topicDraft))).toMatch(/practice_not_available/);
    expect(await errorOf(start(ids.amara, ids.topicEmpty))).toMatch(/practice_no_questions/);
    const left = await one<{ n: string }>(db, "select count(*) as n from public.practice_attempts");
    expect(Number(left.n)).toBe(0); // the failed start left nothing behind
  });

  it("does not let staff or admin impersonate a student", async () => {
    expect(await errorOf(start(ids.staff, ids.topic))).toMatch(/practice_no_access/);
  });
});

describe("answer key secrecy", () => {
  it("hides questions until an attempt contains them, and never exposes the key table", async () => {
    const before = await asUser(db, ids.kasun, (tx) =>
      tx.query("select id from public.practice_questions"),
    );
    expect(before.rows).toHaveLength(0);

    const attempt = await start(ids.kasun, ids.topic, { count: 5 });
    const after = await asUser(db, ids.kasun, (tx) =>
      tx.query<{ id: string }>("select id from public.practice_questions"),
    );
    expect(after.rows.map((r) => r.id).sort()).toEqual([ids.q1, ids.q2, ids.q3].sort());
    const options = await asUser(db, ids.kasun, (tx) =>
      tx.query("select * from public.practice_options"),
    );
    expect(options.rows.length).toBe(4);
    expect(Object.keys(options.rows[0]!)).not.toContain("is_correct");

    const keys = await asUser(db, ids.kasun, (tx) =>
      tx.query("select * from public.practice_answer_keys"),
    );
    expect(keys.rows).toHaveLength(0);

    // Another student with no attempt still sees nothing, and cannot read the review.
    const spy = await asUser(db, ids.amara, (tx) =>
      tx.query("select id from public.practice_questions"),
    );
    expect(spy.rows).toHaveLength(0);
    expect(
      await errorOf(
        asUser(db, ids.kasun, (tx) =>
          tx.query("select * from public.practice_attempt_review($1)", [attempt.id]),
        ),
      ),
    ).toMatch(/practice_attempt_open/);

    await submit(ids.kasun, attempt.id);
  });
});

describe("scoring", () => {
  it("auto-scores MCQs, leaves written answers for a teacher, and reports them separately", async () => {
    const attempt = await start(ids.amara, ids.topic, { count: 10 });
    await save(ids.amara, attempt.id, ids.q1, ids.q1Correct);
    await save(ids.amara, attempt.id, ids.q2, ids.q2Wrong);
    await save(ids.amara, attempt.id, ids.q3, null, "x = 4 because ...");

    const done = await submit(ids.amara, attempt.id);
    expect(done.status).toBe("submitted"); // not "graded": a written answer is waiting
    expect(Number(done.auto_score)).toBe(2);
    expect(Number(done.auto_max)).toBe(3);
    expect(Number(done.manual_max)).toBe(4);
    expect(Number(done.manual_score)).toBe(0);
    expect(done.manual_pending).toBe(1);
    expect(done.timed_out).toBe(false);

    const answers = await db.query<{
      question_id: string;
      is_correct: boolean | null;
      marks_awarded: string | null;
    }>(
      "select question_id, is_correct, marks_awarded from public.practice_attempt_answers where attempt_id = $1",
      [attempt.id],
    );
    const byQ = Object.fromEntries(answers.rows.map((r) => [r.question_id, r]));
    expect(byQ[ids.q1]!.is_correct).toBe(true);
    expect(byQ[ids.q2]!.is_correct).toBe(false);
    expect(byQ[ids.q3]!.marks_awarded).toBeNull(); // NOT auto-graded

    // Teacher marking.
    const written = await one<{ id: string }>(
      db,
      "select id from public.practice_attempt_answers where attempt_id = $1 and question_id = $2",
      [attempt.id, ids.q3],
    );
    const mark = (uid: string, marks: number, answerId = written.id) =>
      asUser(db, uid, (tx) =>
        one<Record<string, unknown>>(tx, "select * from public.practice_mark_answer($1, $2)", [
          answerId,
          marks,
        ]),
      );
    expect(await errorOf(mark(ids.amara, 4))).toMatch(/practice_no_access/);
    expect(await errorOf(mark(ids.staff, 5))).toMatch(/practice_bad_marks/);
    expect(await errorOf(mark(ids.staff, -1))).toMatch(/practice_bad_marks/);
    const mcq = await one<{ id: string }>(
      db,
      "select id from public.practice_attempt_answers where attempt_id = $1 and question_id = $2",
      [attempt.id, ids.q1],
    );
    expect(await errorOf(mark(ids.staff, 1, mcq.id))).toMatch(/practice_not_manual/);

    const marked = await mark(ids.staff, 3);
    expect(marked.status).toBe("graded");
    expect(Number(marked.manual_score)).toBe(3);
    expect(marked.manual_pending).toBe(0);
    expect(Number(marked.auto_score)).toBe(2); // unchanged by manual marking
  });

  it("scores an unanswered MCQ as zero and a blank written answer as nothing to mark", async () => {
    const attempt = await start(ids.kasun, ids.topic);
    await save(ids.kasun, attempt.id, ids.q3, null, "   ");
    const done = await submit(ids.kasun, attempt.id);
    expect(done.status).toBe("graded");
    expect(Number(done.auto_score)).toBe(0);
    expect(Number(done.auto_max)).toBe(3);
    expect(done.manual_pending).toBe(0);
  });

  it("is idempotent: submitting twice returns the same result and cannot be re-answered", async () => {
    const attempt = await start(ids.amara, ids.topic);
    await save(ids.amara, attempt.id, ids.q1, ids.q1Correct);
    const first = await submit(ids.amara, attempt.id);
    expect(await errorOf(save(ids.amara, attempt.id, ids.q2, ids.q2Correct))).toMatch(
      /practice_attempt_closed/,
    );
    const second = await submit(ids.amara, attempt.id);
    expect(second.submitted_at).toEqual(first.submitted_at);
    expect(Number(second.auto_score)).toBe(2);
  });

  it("freezes marks at the start of the attempt", async () => {
    const attempt = await start(ids.kasun, ids.topic);
    await db.query("update public.practice_questions set marks = 50 where id = $1", [ids.q1]);
    await save(ids.kasun, attempt.id, ids.q1, ids.q1Correct);
    const done = await submit(ids.kasun, attempt.id);
    await db.query("update public.practice_questions set marks = 2 where id = $1", [ids.q1]);
    expect(Number(done.auto_score)).toBe(2);
  });
});

describe("time limits", () => {
  it("sets the deadline from the minutes asked for, and untimed quizzes have none", async () => {
    const timed = await start(ids.amara, ids.topic, { minutes: 15 });
    const minutes = await one<{ m: string }>(
      db,
      "select extract(epoch from (expires_at - started_at)) / 60 as m from public.practice_attempts where id = $1",
      [timed.id],
    );
    expect(Number(minutes.m)).toBe(15);
    await submit(ids.amara, timed.id);

    const untimed = await start(ids.amara, ids.topic);
    expect(untimed.expires_at).toBeNull();
    await submit(ids.amara, untimed.id);

    expect(await errorOf(start(ids.amara, ids.topic, { minutes: 0 }))).toMatch(
      /practice_bad_request/,
    );
    expect(await errorOf(start(ids.amara, ids.topic, { minutes: 301 }))).toMatch(
      /practice_bad_request/,
    );
  });

  it("uses the paper's own duration for a past paper", async () => {
    const attempt = await asUser(db, ids.amara, (tx) =>
      one<{ id: string }>(
        tx,
        "select * from public.practice_start_attempt('paper', null, $1, 99, null, 5)",
        [ids.paper],
      ),
    );
    const minutes = await one<{ m: string; n: string }>(
      db,
      `select extract(epoch from (a.expires_at - a.started_at)) / 60 as m,
              (select count(*) from public.practice_attempt_questions where attempt_id = a.id) as n
       from public.practice_attempts a where a.id = $1`,
      [attempt.id],
    );
    expect(Number(minutes.m)).toBe(30); // not the 5 the caller asked for
    expect(Number(minutes.n)).toBe(2); // only the paper's own questions, in order
    await submit(ids.amara, attempt.id);
  });

  it("rejects answers after time is up, scores what was saved, and flags the timeout", async () => {
    const attempt = await start(ids.amara, ids.topic, { minutes: 10 });
    await save(ids.amara, attempt.id, ids.q1, ids.q1Correct); // in time
    await expire(attempt.id);
    expect(await errorOf(save(ids.amara, attempt.id, ids.q2, ids.q2Correct))).toMatch(
      /practice_time_up/,
    );
    const done = await submit(ids.amara, attempt.id);
    expect(done.timed_out).toBe(true);
    expect(Number(done.auto_score)).toBe(2); // the in-time answer counts, the late one never saved
    expect(Number(done.auto_max)).toBe(3);
  });

  it("closes a timed-out attempt when the student starts something else", async () => {
    const stale = await start(ids.kasun, ids.topic, { minutes: 10 });
    await expire(stale.id);
    const fresh = await start(ids.kasun, ids.topic);
    expect(fresh.id).not.toBe(stale.id);
    const closed = await one<{ status: string; timed_out: boolean }>(
      db,
      "select status, timed_out from public.practice_attempts where id = $1",
      [stale.id],
    );
    expect(closed.status).not.toBe("in_progress");
    expect(closed.timed_out).toBe(true);
    await submit(ids.kasun, fresh.id);
  });

  it("allows one open attempt: the same quiz resumes, a different one is refused", async () => {
    const first = await start(ids.amara, ids.topic);
    const again = await start(ids.amara, ids.topic);
    expect(again.id).toBe(first.id);
    const clash = asUser(db, ids.amara, (tx) =>
      tx.query("select * from public.practice_start_attempt('paper', null, $1, 10, null, null)", [
        ids.paper,
      ]),
    );
    expect(await errorOf(clash)).toMatch(/practice_attempt_open/);
    await submit(ids.amara, first.id);
  });
});

describe("attempt authorization", () => {
  it("keeps one student out of another's attempt", async () => {
    const attempt = await start(ids.amara, ids.topic);
    await save(ids.amara, attempt.id, ids.q1, ids.q1Correct);

    expect(await errorOf(save(ids.kasun, attempt.id, ids.q1, ids.q1Wrong))).toMatch(
      /practice_attempt_not_found/,
    );
    expect(await errorOf(submit(ids.kasun, attempt.id))).toMatch(/practice_attempt_not_found/);

    const seen = await asUser(db, ids.kasun, (tx) =>
      tx.query("select * from public.practice_attempts"),
    );
    expect(seen.rows.every((r) => (r as { student_id: string }).student_id === ids.kasun)).toBe(
      true,
    );
    const answers = await asUser(db, ids.kasun, (tx) =>
      tx.query("select * from public.practice_attempt_answers where attempt_id = $1", [attempt.id]),
    );
    expect(answers.rows).toHaveLength(0);

    await submit(ids.amara, attempt.id);
    expect(
      await errorOf(
        asUser(db, ids.kasun, (tx) =>
          tx.query("select * from public.practice_attempt_review($1)", [attempt.id]),
        ),
      ),
    ).toMatch(/practice_attempt_not_found/);
  });

  it("cannot be bypassed by writing the attempt tables directly", async () => {
    const attempt = await start(ids.amara, ids.topic);
    const forge = (sql: string, params: unknown[] = []) =>
      errorOf(asUser(db, ids.amara, (tx) => tx.query(sql, params)));
    expect(await forge("update public.practice_attempts set auto_score = 99")).toMatch(
      /permission denied/,
    );
    expect(await forge("delete from public.practice_attempts")).toMatch(/permission denied/);
    expect(
      await forge(
        "insert into public.practice_attempt_answers (attempt_id, question_id, is_correct, marks_awarded) values ($1, $2, true, 2)",
        [attempt.id, ids.q1],
      ),
    ).toMatch(/permission denied/);
    expect(await forge("update public.practice_attempt_answers set marks_awarded = 9")).toMatch(
      /permission denied/,
    );
    // Content tables: the grant exists (staff need it), so RLS blocks a student's change.
    const draft = await asUser(db, ids.amara, (tx) =>
      tx.query("update public.practice_questions set status = 'draft' returning id"),
    );
    expect(draft.rows).toHaveLength(0);
    const key = await asUser(db, ids.amara, (tx) =>
      tx.query("update public.practice_answer_keys set explanation_en = 'x' returning question_id"),
    );
    expect(key.rows).toHaveLength(0);
    await submit(ids.amara, attempt.id);
  });

  it("rejects an option from another question and a question outside the attempt", async () => {
    const attempt = await start(ids.amara, ids.topic);
    expect(await errorOf(save(ids.amara, attempt.id, ids.q1, ids.q2Correct))).toMatch(
      /foreign key/,
    );
    expect(await errorOf(save(ids.amara, attempt.id, ids.q1, ids.q1Correct, "text"))).toMatch(
      /practice_bad_request/,
    );
    expect(await errorOf(save(ids.amara, attempt.id, ids.q3, ids.q1Correct))).toMatch(
      /practice_bad_request/,
    );
    expect(
      await errorOf(save(ids.amara, attempt.id, "00000000-0000-4000-8000-000000000000", null)),
    ).toMatch(/practice_question_not_in_attempt/);
    await submit(ids.amara, attempt.id);
  });

  it("stops a student whose access is withdrawn from starting new work, and keeps their history", async () => {
    const id = await addStudent("suspended-later", ids.grade10);
    const attempt = await start(id, ids.topic);
    await submit(id, attempt.id);
    await db.query("update public.students set status = 'suspended' where id = $1", [id]);
    expect(await errorOf(start(id, ids.topic))).toMatch(/practice_no_access/);
    const history = await asUser(db, id, (tx) =>
      tx.query("select * from public.practice_attempts"),
    );
    expect(history.rows).toHaveLength(1);
  });
});

describe("review", () => {
  it("returns keys and explanations only after the attempt is finished", async () => {
    const attempt = await start(ids.amara, ids.topic);
    const review = (uid: string) =>
      asUser(db, uid, (tx) =>
        tx.query<{
          question_id: string;
          correct_option_id: string | null;
          explanation_en: string | null;
          model_answer_en: string | null;
        }>("select * from public.practice_attempt_review($1)", [attempt.id]),
      );
    expect(await errorOf(review(ids.amara))).toMatch(/practice_attempt_open/);
    await submit(ids.amara, attempt.id);
    const { rows } = await review(ids.amara);
    expect(rows).toHaveLength(3);
    expect(rows.find((r) => r.question_id === ids.q1)!.correct_option_id).toBe(ids.q1Correct);
    expect(rows.find((r) => r.question_id === ids.q1)!.explanation_en).toBe("because");
    expect(rows.find((r) => r.question_id === ids.q3)!.model_answer_en).toBe("model answer");
    expect((await review(ids.staff)).rows).toHaveLength(3); // staff may review any attempt
  });
});

describe("content integrity", () => {
  it("does not let an unanswerable MCQ be published, or a live one be broken", async () => {
    const q = await addMcq(ids.topic, 1, false);
    const noKey = await one<{ id: string }>(
      db,
      `insert into public.practice_questions (grade_id, topic_id, kind, body_en) values ($1, $2, 'mcq', 'TEST no key') returning id`,
      [ids.grade10, ids.topic],
    );
    expect(
      await errorOf(
        db.query("update public.practice_questions set status = 'published' where id = $1", [
          noKey.id,
        ]),
      ),
    ).toMatch(/practice_question_not_ready/);

    await db.query("update public.practice_questions set status = 'published' where id = $1", [
      q.id,
    ]);
    const asStaff = (sql: string, params: unknown[]) =>
      errorOf(asUser(db, ids.staff, (tx) => tx.query(sql, params)));
    expect(
      await asStaff("delete from public.practice_answer_keys where question_id = $1", [q.id]),
    ).toMatch(/practice_question_live/);
    expect(await asStaff("delete from public.practice_options where id = $1", [q.wrong])).toMatch(
      /practice_question_live/,
    );
    expect(
      await asStaff(
        "update public.practice_answer_keys set correct_option_id = null where question_id = $1",
        [q.id],
      ),
    ).toMatch(/practice_question_live/);

    // Unpublished, staff can edit freely again.
    await db.query("update public.practice_questions set status = 'draft' where id = $1", [q.id]);
    expect(
      await asStaff("delete from public.practice_options where id = $1", [q.wrong]),
    ).toBeNull();
  });

  it("keeps a question's topic and paper in the same grade, and past papers need a year", async () => {
    const other = await one<{ id: string }>(
      db,
      `insert into public.practice_topics (grade_id, name_en, name_si) values ($1, 'TEST g9', 'TEST g9') returning id`,
      [ids.grade9],
    );
    expect(
      await errorOf(
        db.query(
          `insert into public.practice_questions (grade_id, topic_id, body_en) values ($1, $2, 'x')`,
          [ids.grade10, other.id],
        ),
      ),
    ).toMatch(/foreign key/);
    expect(
      await errorOf(
        db.query(
          `insert into public.practice_papers (grade_id, kind, title_en, title_si) values ($1, 'past_paper', 'x', 'x')`,
          [ids.grade10],
        ),
      ),
    ).toMatch(/check/);
  });

  it("will not delete a question that students have attempted", async () => {
    expect(
      await errorOf(db.query("delete from public.practice_questions where id = $1", [ids.q1])),
    ).toMatch(/foreign key/);
  });

  it("lets staff, not students, manage content, and audits the change", async () => {
    const created = await asUser(db, ids.staff, (tx) =>
      tx.query(
        `insert into public.practice_topics (grade_id, name_en, name_si) values ($1, 'TEST by staff', 'TEST by staff') returning id`,
        [ids.grade10],
      ),
    );
    expect(created.rows).toHaveLength(1);
    expect(
      await errorOf(
        asUser(db, ids.amara, (tx) =>
          tx.query(
            `insert into public.practice_topics (grade_id, name_en, name_si) values ($1, 'x', 'x')`,
            [ids.grade10],
          ),
        ),
      ),
    ).toMatch(/row-level security|permission denied/);
    const audit = await one<{ n: string }>(
      db,
      "select count(*) as n from public.audit_logs where table_name = 'practice_topics' and actor_id = $1",
      [ids.staff],
    );
    expect(Number(audit.n)).toBe(1);
  });
});

describe("progress and summaries", () => {
  it("reports a student's topic progress from finished attempts only", async () => {
    const { rows } = await asUser(db, ids.amara, (tx) =>
      tx.query<{ topic_id: string; question_count: string; answered: string; correct: string }>(
        "select * from public.practice_topic_overview()",
      ),
    );
    const algebra = rows.find((r) => r.topic_id === ids.topic)!;
    expect(Number(algebra.question_count)).toBeGreaterThanOrEqual(3);
    expect(Number(algebra.answered)).toBeGreaterThanOrEqual(2);
    expect(Number(algebra.correct)).toBeGreaterThanOrEqual(1);
    // A grade-9 student sees none of the grade-10 topics.
    const none = await asUser(db, ids.nimali, (tx) =>
      tx.query("select * from public.practice_topic_overview()"),
    );
    expect(none.rows).toHaveLength(0);
  });

  it("lists papers with the student's best automatic score", async () => {
    const { rows } = await asUser(db, ids.amara, (tx) =>
      tx.query<{
        paper_id: string;
        attempts: string;
        best_auto_pct: string | null;
        question_count: string;
      }>("select * from public.practice_paper_overview()"),
    );
    const paper = rows.find((r) => r.paper_id === ids.paper)!;
    expect(Number(paper.question_count)).toBe(2);
    expect(Number(paper.attempts)).toBe(1);
    expect(paper.best_auto_pct).not.toBeNull();
  });

  it("gives staff a summary and refuses students", async () => {
    const { rows } = await asUser(db, ids.staff, (tx) =>
      tx.query<{ topic_id: string; attempts: string; answers: string }>(
        "select * from public.practice_staff_summary($1)",
        [ids.grade10],
      ),
    );
    expect(Number(rows.find((r) => r.topic_id === ids.topic)!.attempts)).toBeGreaterThan(0);
    expect(
      await errorOf(
        asUser(db, ids.amara, (tx) =>
          tx.query("select * from public.practice_staff_summary(null)"),
        ),
      ),
    ).toMatch(/practice_no_access/);
  });
});
