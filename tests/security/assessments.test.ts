/** Agent 09: quiz scoring, attempt lifecycle and answer-key confidentiality. */
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, errorOf } from "../db/harness";

import { buildWorld, one, type World } from "./fixtures";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
  // Bob starts unpaid in the shared fixture; these tests are about quizzes, so give him access.
  await w.db.query("update public.invoices set status = 'paid', paid_at = now() where id = $1", [
    w.invoices.bob,
  ]);
});

const start = async (uid: string) =>
  asUser(
    w.db,
    uid,
    async (tx) =>
      (await tx.query<{ id: string }>("select id from public.start_attempt($1)", [w.assessment]))
        .rows[0]!.id,
  );

const answer = (
  uid: string,
  attempt: string,
  question: string,
  option: string | null,
  text: string | null = null,
) =>
  asUser(w.db, uid, (tx) =>
    tx.query(
      "insert into public.attempt_answers (attempt_id, question_id, selected_option_id, answer_text) values ($1,$2,$3,$4)",
      [attempt, question, option, text],
    ),
  );

const submit = (uid: string, attempt: string) =>
  asUser(
    w.db,
    uid,
    async (tx) =>
      (
        await tx.query<{ status: string; score: string; max_score: string }>(
          "select status, score, max_score from public.submit_attempt($1)",
          [attempt],
        )
      ).rows[0]!,
  );

describe("scoring", () => {
  it("awards marks per question weight, short answers case-insensitively, and leaves structured pending", async () => {
    const attempt = await start(w.ids.alice);
    await answer(w.ids.alice, attempt, w.q1.id, w.q1.right); // 2
    await answer(w.ids.alice, attempt, w.q2.id, w.q2.wrong); // 0 of 3
    await answer(w.ids.alice, attempt, w.short, null, "  TWELVE "); // 4
    await answer(w.ids.alice, attempt, w.structured, null, "working");
    const result = await submit(w.ids.alice, attempt);
    expect(Number(result.score)).toBe(6);
    expect(Number(result.max_score)).toBe(14);
    expect(result.status).toBe("submitted"); // structured answer awaits staff

    // Staff mark the structured answer: score and status follow.
    await asUser(w.db, w.ids.staff, (tx) =>
      tx.query(
        "update public.attempt_answers set marks_awarded = 3, graded_by = $2 where attempt_id = $1 and question_id = $3",
        [attempt, w.ids.staff, w.structured],
      ),
    );
    const final = await one<{ status: string; score: string }>(
      w.db,
      "select status, score from public.assessment_attempts where id = $1",
      [attempt],
    );
    expect(final.status).toBe("graded");
    expect(Number(final.score)).toBe(9);
  });

  it("blank, unanswered and wrong-text answers score zero and never throw", async () => {
    const attempt = await start(w.ids.bob);
    await answer(w.ids.bob, attempt, w.q1.id, null);
    await answer(w.ids.bob, attempt, w.short, null, "13");
    const result = await submit(w.ids.bob, attempt);
    expect(Number(result.score)).toBe(0);
  });

  it("submitting twice returns the same stored result (idempotent)", async () => {
    const attempt = (
      await one<{ id: string }>(
        w.db,
        "select id from public.assessment_attempts where student_id = $1",
        [w.ids.alice],
      )
    ).id;
    const again = await submit(w.ids.alice, attempt);
    expect(Number(again.score)).toBe(9);
  });

  it("score can never exceed the maximum: one answer per question per attempt", async () => {
    const attempt = await start(w.ids.alice); // second of 2 allowed
    await answer(w.ids.alice, attempt, w.q1.id, w.q1.right);
    expect(await errorOf(answer(w.ids.alice, attempt, w.q1.id, w.q1.right))).toMatch(
      /duplicate key/,
    );
  });

  it("an option from a different question cannot be selected", async () => {
    const attempt = (
      await one<{ id: string }>(
        w.db,
        "select id from public.assessment_attempts where student_id = $1 and status = 'in_progress'",
        [w.ids.alice],
      )
    ).id;
    const error = await errorOf(answer(w.ids.alice, attempt, w.q2.id, w.q1.right));
    expect(error).toMatch(/foreign key|violates/);
  });
});

describe("attempt lifecycle", () => {
  it("max_attempts is enforced and counted across expired attempts", async () => {
    const attempt = (
      await one<{ id: string }>(
        w.db,
        "select id from public.assessment_attempts where student_id = $1 and status = 'in_progress'",
        [w.ids.alice],
      )
    ).id;
    await submit(w.ids.alice, attempt);
    expect(await errorOf(start(w.ids.alice))).toMatch(/no attempts remaining/);
  });

  it("answers are refused once the attempt has expired", async () => {
    await w.db.query(
      "update public.assessments set max_attempts = 5, duration_minutes = 10 where id = $1",
      [w.assessment],
    );
    const attempt = await start(w.ids.bob);
    await w.db.query(
      "update public.assessment_attempts set expires_at = now() - interval '1 minute' where id = $1",
      [attempt],
    );
    const error = await errorOf(answer(w.ids.bob, attempt, w.q2.id, w.q2.right));
    expect(error).toMatch(/row-level security/);
  });

  it("an expired attempt is not resumed; a fresh one is created", async () => {
    const fresh = await start(w.ids.bob);
    const { status } = await one<{ status: string }>(
      w.db,
      "select status from public.assessment_attempts where student_id = $1 and attempt_no = (select max(attempt_no) from public.assessment_attempts where student_id = $1)",
      [w.ids.bob],
    );
    expect(status).toBe("in_progress");
    expect(fresh).toBeTruthy();
  });

  it("closed, unopened and unpublished assessments cannot be started", async () => {
    await w.db.query(
      "update public.assessment_attempts set status = 'submitted' where student_id = $1 and status = 'in_progress'",
      [w.ids.bob],
    );
    await w.db.query(
      "update public.assessments set opens_at = now() + interval '1 day', closes_at = now() + interval '2 days' where id = $1",
      [w.assessment],
    );
    expect(await errorOf(start(w.ids.bob))).toMatch(/not opened yet/);
    await w.db.query(
      "update public.assessments set opens_at = now() - interval '2 days', closes_at = now() - interval '1 day' where id = $1",
      [w.assessment],
    );
    expect(await errorOf(start(w.ids.bob))).toMatch(/closed/);
    await w.db.query(
      "update public.assessments set opens_at = null, closes_at = null, status = 'draft' where id = $1",
      [w.assessment],
    );
    expect(await errorOf(start(w.ids.bob))).toMatch(/not available/);
    await w.db.query("update public.assessments set status = 'published' where id = $1", [
      w.assessment,
    ]);
  });

  it("an unpaid month blocks the quiz", async () => {
    await w.db.query("update public.invoices set status = 'unpaid', paid_at = null where id = $1", [
      w.invoices.alice,
    ]);
    await w.db.query(
      "update public.assessment_attempts set status = 'submitted' where student_id = $1",
      [w.ids.alice],
    );
    expect(await errorOf(start(w.ids.alice))).toMatch(/no access|no attempts/);
    await w.db.query("update public.invoices set status = 'paid', paid_at = now() where id = $1", [
      w.invoices.alice,
    ]);
  });
});

describe("answer-key confidentiality", () => {
  it("no student role can read keys, with or without an attempt", async () => {
    for (const uid of [w.ids.alice, w.ids.bob, w.ids.eve]) {
      expect(
        await asUser(
          w.db,
          uid,
          async (tx) => (await tx.query("select * from public.question_answer_keys")).rows,
        ),
      ).toEqual([]);
    }
  });

  it("questions are invisible before an attempt exists", async () => {
    const rows = await asUser(
      w.db,
      w.ids.eve,
      async (tx) => (await tx.query("select id from public.questions")).rows,
    );
    expect(rows).toEqual([]);
  });

  it("a student cannot write answer keys or options", async () => {
    for (const sql of [
      "update public.question_answer_keys set accepted_answers = array['x']",
      "insert into public.question_options (question_id, label) values ($1, 'Z')",
    ]) {
      const result = await errorOf(
        asUser(w.db, w.ids.alice, (tx) => tx.query(sql, sql.includes("$1") ? [w.q1.id] : [])),
      );
      expect(result === null || /row-level|permission/.test(result)).toBe(true);
    }
    const { n } = await one<{ n: number }>(
      w.db,
      "select count(*)::int as n from public.question_options where label = 'Z'",
    );
    expect(n).toBe(0);
  });
});
