/**
 * Agent 09: cross-student isolation, role authorization and paid-content gating.
 * Runs the real migrations in PGlite and talks to them as each role would through
 * PostgREST (authenticated / anon with a JWT subject).
 */
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, errorOf } from "../db/harness";

import { buildWorld, one, type World } from "./fixtures";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
});

const rows = (
  uid: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<Record<string, unknown>[]> =>
  asUser(w.db, uid, async (tx) => (await tx.query<Record<string, unknown>>(sql, params)).rows);

describe("student authentication state", () => {
  it("an anonymous caller has no identity and reads no private table", async () => {
    for (const table of [
      "students",
      "guardians",
      "enrollments",
      "invoices",
      "payments",
      "lesson_resources",
      "assessment_attempts",
      "attempt_answers",
      "results",
      "notifications",
      "student_notes",
      "enrollment_events",
      "contact_messages",
      "audit_logs",
      "question_answer_keys",
    ]) {
      const error = await errorOf(rows(null, `select 1 from public.${table}`));
      expect(error, table).toMatch(/permission denied/);
    }
  });

  it("an anonymous caller cannot call the grading or enrolment RPCs", async () => {
    for (const sql of [
      `select public.start_attempt('${w.assessment}')`,
      `select public.submit_attempt('${w.assessment}')`,
      `select public.request_enrollment('${w.classId}')`,
    ]) {
      expect(await errorOf(rows(null, sql)), sql).toMatch(/permission denied/);
    }
  });

  it("an authenticated user with no student record has no role powers and no paid data", async () => {
    expect(await rows(w.ids.ghost, "select * from public.students")).toEqual([]);
    expect(await rows(w.ids.ghost, "select * from public.invoices")).toEqual([]);
    expect(
      await rows(w.ids.ghost, "select * from public.lesson_resources where lesson_id = $1", [
        w.lessons.jan,
      ]),
    ).toEqual([]);
    const error = await errorOf(
      rows(w.ids.ghost, "select public.start_attempt($1)", [w.assessment]),
    );
    expect(error).toMatch(/no access/);
  });
});

describe("admin authorization", () => {
  it("students cannot use staff-only tables in any way", async () => {
    for (const table of ["student_notes", "question_answer_keys", "contact_messages"]) {
      expect(await rows(w.ids.alice, `select * from public.${table}`), table).toEqual([]);
    }
    const insert = await errorOf(
      rows(
        w.ids.alice,
        "insert into public.student_notes (student_id, body) values ($1, 'self note')",
        [w.ids.alice],
      ),
    );
    expect(insert).toMatch(/row-level security/);
  });

  it("students cannot write to staff-managed tables", async () => {
    const attempts: [string, unknown[]][] = [
      [
        "insert into public.classes (academic_year_id, grade_id, slug, title_en, title_si, mode) select id, (select id from public.grades limit 1), 'hack', 'h', 'h', 'online' from public.academic_years limit 1",
        [],
      ],
      [
        "insert into public.announcements (title_en, title_si, body_en, body_si) values ('x','x','x','x')",
        [],
      ],
      [
        "insert into public.faqs (question_en, question_si, answer_en, answer_si) values ('x','x','x','x')",
        [],
      ],
      [
        "insert into public.fee_plans (class_id, name, monthly_fee_lkr, valid_from) values ($1, 'free', 0, '2027-01-01')",
        [w.classId],
      ],
    ];
    for (const [sql, params] of attempts) {
      const error = await errorOf(rows(w.ids.alice, sql, params));
      expect(error, sql.slice(0, 40)).toMatch(/row-level security|violates|null value/);
    }
  });

  it("a student cannot mark their own invoice paid, waive it, or change its amount", async () => {
    // Since the payments migration (a06) invoice writes are revoked from `authenticated`
    // altogether (staff may edit due_on and note only), so this is a hard refusal.
    const result = await errorOf(
      rows(
        w.ids.bob,
        "update public.invoices set status = 'paid', paid_at = now(), amount_lkr = 1 where id = $1 returning id",
        [w.invoices.bob],
      ),
    );
    expect(result).toMatch(/permission denied/);
    expect(
      (await one(w.db, "select status from public.invoices where id = $1", [w.invoices.bob]))
        .status,
    ).toBe("unpaid");
  });

  it("a student cannot enrol themselves as active, nor reactivate a cancelled enrolment", async () => {
    const direct = await errorOf(
      rows(
        w.ids.eve,
        "insert into public.enrollments (student_id, class_id, status) values ($1, $2, 'active')",
        [w.ids.eve, w.classId],
      ),
    );
    expect(direct).toMatch(/row-level security|permission denied/);

    const viaRpc = await rows(w.ids.eve, "select status from public.request_enrollment($1)", [
      w.classId,
    ]);
    expect(viaRpc).toEqual([{ status: "pending" }]);

    const activate = await errorOf(
      rows(w.ids.eve, "update public.enrollments set status = 'active' where student_id = $1", [
        w.ids.eve,
      ]),
    );
    expect(activate).toMatch(/row-level security|cannot be changed/);
    expect(
      (await one(w.db, "select status from public.enrollments where student_id = $1", [w.ids.eve]))
        .status,
    ).toBe("pending");
  });

  it("a student cannot extend their own access expiry", async () => {
    const error = await errorOf(
      rows(
        w.ids.alice,
        "update public.enrollments set access_expires_on = '2099-01-01' where id = $1",
        [w.aliceEnrolment],
      ),
    );
    // No UPDATE policy matches an active row, so nothing is changed (or the column guard fires).
    const stored = await one<{ access_expires_on: string | null }>(
      w.db,
      "select access_expires_on::text from public.enrollments where id = $1",
      [w.aliceEnrolment],
    );
    expect(stored.access_expires_on).toBeNull();
    expect(error === null || /cannot be changed|row-level/.test(error)).toBe(true);
  });

  it("staff cannot touch admin-only tables or read the audit log", async () => {
    const fee = await errorOf(
      rows(
        w.ids.staff,
        "insert into public.fee_plans (class_id, name, monthly_fee_lkr, valid_from) values ($1, 'x', 100, '2027-01-01')",
        [w.classId],
      ),
    );
    expect(fee).toMatch(/row-level security/);
    const setting = await rows(
      w.ids.staff,
      "update public.site_settings set value = '\"x\"'::jsonb returning key",
    );
    expect(setting).toEqual([]);
    expect(await rows(w.ids.staff, "select * from public.audit_logs")).toEqual([]);
  });

  it("staff cannot promote anyone, deactivate anyone, or edit another staff/admin profile", async () => {
    for (const sql of [
      "update public.profiles set role = 'admin' where id = $1",
      "update public.profiles set is_active = false where id = $1",
    ]) {
      expect(await errorOf(rows(w.ids.staff, sql, [w.ids.alice])), sql).toMatch(
        /cannot be changed/,
      );
    }
    const adminEdit = await rows(
      w.ids.staff,
      "update public.profiles set full_name = 'pwned' where id = $1 returning id",
      [w.ids.admin],
    );
    expect(adminEdit).toEqual([]);
  });

  it("a student cannot change their own email on the profile", async () => {
    const error = await errorOf(
      rows(
        w.ids.alice,
        "update public.profiles set email = 'attacker@example.test' where id = $1",
        [w.ids.alice],
      ),
    );
    expect(error).toMatch(/cannot be changed/);
  });

  it("a student cannot delete their own profile, enrolment or invoice", async () => {
    for (const sql of [
      "delete from public.profiles where id = $1",
      "delete from public.enrollments where student_id = $1",
      "delete from public.invoices where student_id = $1",
      "delete from public.payments where student_id = $1",
    ]) {
      const error = await errorOf(rows(w.ids.alice, sql, [w.ids.alice]));
      const left = await errorOf(
        rows(w.ids.alice, sql.replace("delete from", "select * from"), [w.ids.alice]),
      );
      expect(left).toBeNull();
      expect(error === null || /permission denied|row-level/.test(error)).toBe(true);
    }
    expect(
      (
        await one(w.db, "select count(*)::int as n from public.invoices where student_id = $1", [
          w.ids.alice,
        ])
      ).n,
    ).toBe(2);
  });
});

describe("cross-student data isolation", () => {
  const tables = [
    ["invoices", "student_id"],
    ["students", "id"],
    ["enrollments", "student_id"],
    ["guardians", "student_id"],
  ] as const;

  it("bob sees none of alice's rows in any student-keyed table", async () => {
    for (const [table, column] of tables) {
      const seen = await rows(w.ids.bob, `select 1 from public.${table} where ${column} = $1`, [
        w.ids.alice,
      ]);
      expect(seen, table).toEqual([]);
    }
  });

  it("bob cannot read alice's profile, email or phone", async () => {
    expect(
      await rows(w.ids.bob, "select * from public.profiles where id = $1", [w.ids.alice]),
    ).toEqual([]);
  });

  it("search_students returns only the caller for a student, everyone for staff", async () => {
    const asBob = await rows(w.ids.bob, "select id from public.search_students()");
    expect(asBob).toEqual([{ id: w.ids.bob }]);
    const asStaff = await rows(
      w.ids.staff,
      "select id from public.search_students(null, null, null, null, 100)",
    );
    expect(asStaff.length).toBe(3);
    // LIKE wildcards in the query are escaped, so '%' is a literal and matches nobody.
    const wildcard = await rows(
      w.ids.staff,
      "select id from public.search_students('%', null, null, null, 100)",
    );
    expect(wildcard).toEqual([]);
  });

  it("a student cannot start, answer or submit another student's attempt", async () => {
    const attempt = await asUser(
      w.db,
      w.ids.alice,
      async (tx) =>
        (await tx.query<{ id: string }>("select id from public.start_attempt($1)", [w.assessment]))
          .rows[0]!.id,
    );
    await asUser(w.db, w.ids.alice, (tx) =>
      tx.query(
        "insert into public.attempt_answers (attempt_id, question_id, selected_option_id) values ($1,$2,$3)",
        [attempt, w.q1.id, w.q1.right],
      ),
    );

    expect(await rows(w.ids.bob, "select * from public.assessment_attempts")).toEqual([]);
    expect(await rows(w.ids.bob, "select * from public.attempt_answers")).toEqual([]);
    expect(await errorOf(rows(w.ids.bob, "select public.submit_attempt($1)", [attempt]))).toMatch(
      /attempt not found/,
    );

    const inject = await errorOf(
      rows(
        w.ids.bob,
        "insert into public.attempt_answers (attempt_id, question_id, selected_option_id) values ($1,$2,$3)",
        [attempt, w.q2.id, w.q2.right],
      ),
    );
    expect(inject).toMatch(/row-level security/);
  });

  it("notifications are private; users cannot create or retarget them", async () => {
    await w.db.query("insert into public.notifications (user_id, title) values ($1, 'for alice')", [
      w.ids.alice,
    ]);
    expect(await rows(w.ids.bob, "select * from public.notifications")).toEqual([]);
    const forge = await errorOf(
      rows(w.ids.bob, "insert into public.notifications (user_id, title) values ($1, 'phish')", [
        w.ids.alice,
      ]),
    );
    expect(forge).toMatch(/permission denied|row-level security/);
    const hijack = await rows(
      w.ids.bob,
      "update public.notifications set read_at = now() returning id",
    );
    expect(hijack).toEqual([]);
  });

  it("results are visible only to their student and only once published", async () => {
    await w.db.query(
      `insert into public.results (student_id, class_id, exam_kind, title, exam_date, marks, is_published)
       values ($1, $2, 'term_test', 'T1', '2027-01-20', 80, false), ($1, $2, 'term_test', 'T2', '2027-01-21', 90, true)`,
      [w.ids.alice, w.classId],
    );
    expect(await rows(w.ids.alice, "select title from public.results")).toEqual([{ title: "T2" }]);
    expect(await rows(w.ids.bob, "select title from public.results")).toEqual([]);
  });

  it("a student cannot edit marks, even their own published result", async () => {
    const changed = await rows(w.ids.alice, "update public.results set marks = 100 returning id");
    expect(changed).toEqual([]);
  });
});

describe("paid content gating", () => {
  const titles = (uid: string | null) =>
    rows(
      uid,
      "select l.title_en from public.lesson_resources r join public.lessons l on l.id = r.lesson_id order by 1",
    );

  it("a paid student sees the paid month and free previews only", async () => {
    expect(await titles(w.ids.alice)).toEqual([
      { title_en: "Jan lesson" },
      { title_en: "Preview" },
    ]);
  });

  it("an unpaid student gets free previews only", async () => {
    expect(await titles(w.ids.bob)).toEqual([{ title_en: "Preview" }]);
  });

  it("a non-enrolled student gets only free previews even if registered", async () => {
    expect(await titles(w.ids.eve)).toEqual([{ title_en: "Preview" }]);
  });

  it("an unpaid month stays locked even though the lesson title is listed", async () => {
    const lessons = await rows(w.ids.alice, "select title_en from public.lessons order by 1");
    expect(lessons.map((r) => r.title_en)).toEqual(["Feb lesson", "Jan lesson", "Preview"]);
    expect((await titles(w.ids.alice)).some((r) => r.title_en === "Feb lesson")).toBe(false);
  });

  it("draft lessons are invisible to students", async () => {
    const all = await rows(w.ids.alice, "select title_en from public.lessons");
    expect(all.some((r) => r.title_en === "Draft lesson")).toBe(false);
  });

  it("a verified-then-refunded payment re-locks the content", async () => {
    // Fresh payment path on bob's January invoice. Since a06, a verified payment can only
    // leave 'verified' by an admin refund with a note (verified -> rejected is refused).
    await asUser(w.db, w.ids.bob, (tx) =>
      tx.query(
        "insert into public.payments (invoice_id, student_id, amount_lkr, method, slip_path) values ($1, $2, 2500, 'bank_transfer', $3)",
        [w.invoices.bob, w.ids.bob, `${w.ids.bob}/s.jpg`],
      ),
    );
    await asUser(w.db, w.ids.staff, (tx) =>
      tx.query("update public.payments set status = 'verified' where student_id = $1", [w.ids.bob]),
    );
    expect((await titles(w.ids.bob)).length).toBe(2);
    expect(
      await errorOf(
        asUser(w.db, w.ids.staff, (tx) =>
          tx.query(
            "update public.payments set status = 'rejected', review_note = 'x' where student_id = $1",
            [w.ids.bob],
          ),
        ),
      ),
    ).toMatch(/invalid_transition/);
    await asUser(w.db, w.ids.admin, (tx) =>
      tx.query(
        "update public.payments set status = 'refunded', review_note = 'bank reversed' where student_id = $1",
        [w.ids.bob],
      ),
    );
    expect((await titles(w.ids.bob)).length).toBe(1);
  });

  it("suspending a student revokes access", async () => {
    await w.db.query("update public.students set status = 'suspended' where id = $1", [
      w.ids.alice,
    ]);
    expect(await titles(w.ids.alice)).toEqual([{ title_en: "Preview" }]);
    await w.db.query("update public.students set status = 'active' where id = $1", [w.ids.alice]);
  });

  it("an expired enrolment revokes access; the last day still works", async () => {
    await w.db.query(
      "update public.enrollments set enrolled_on = current_date - 30 where id = $1",
      [w.aliceEnrolment],
    );
    await w.db.query(
      "update public.enrollments set access_expires_on = (now() at time zone 'Asia/Colombo')::date - 1 where id = $1",
      [w.aliceEnrolment],
    );
    expect(await titles(w.ids.alice)).toEqual([{ title_en: "Preview" }]);
    await w.db.query(
      "update public.enrollments set access_expires_on = (now() at time zone 'Asia/Colombo')::date where id = $1",
      [w.aliceEnrolment],
    );
    expect((await titles(w.ids.alice)).length).toBe(2);
    await w.db.query("update public.enrollments set access_expires_on = null where id = $1", [
      w.aliceEnrolment,
    ]);
  });

  it("a paused or cancelled enrolment revokes access", async () => {
    for (const status of ["paused", "cancelled", "completed", "pending"]) {
      await w.db.query("update public.enrollments set status = $1 where id = $2", [
        status,
        w.aliceEnrolment,
      ]);
      expect(await titles(w.ids.alice), status).toEqual([{ title_en: "Preview" }]);
    }
    await w.db.query("update public.enrollments set status = 'active' where id = $1", [
      w.aliceEnrolment,
    ]);
  });

  it("a waived invoice grants access; a void invoice does not", async () => {
    await w.db.query("update public.invoices set status = 'waived' where id = $1", [
      w.invoices.aliceFeb,
    ]);
    expect((await titles(w.ids.alice)).some((r) => r.title_en === "Feb lesson")).toBe(true);
    await w.db.query("update public.invoices set status = 'void' where id = $1", [
      w.invoices.aliceFeb,
    ]);
    expect((await titles(w.ids.alice)).some((r) => r.title_en === "Feb lesson")).toBe(false);
    await w.db.query("update public.invoices set status = 'unpaid' where id = $1", [
      w.invoices.aliceFeb,
    ]);
  });

  it("an invoice paid for class A does not unlock class B", async () => {
    await w.db.query(
      "insert into public.lessons (class_id, title_en, title_si, billing_month, status) values ($1, 'B lesson', 'B', $2, 'published')",
      [w.otherClassId, "2027-01-01"],
    );
    const lessonB = await one<{ id: string }>(
      w.db,
      "select id from public.lessons where title_en = 'B lesson'",
    );
    await w.db.query(
      "insert into public.lesson_resources (lesson_id, kind, title, external_url) values ($1, 'video', 'b', 'https://x.example.test/b')",
      [lessonB.id],
    );
    expect((await titles(w.ids.alice)).some((r) => r.title_en === "B lesson")).toBe(false);
  });

  it("live-session join links follow the same rule", async () => {
    await w.db.query(
      "insert into public.live_sessions (class_id, title, starts_at, ends_at, join_url) values ($1, 'Live', '2027-01-10T10:00:00+05:30', '2027-01-10T12:00:00+05:30', 'https://meet.example.test/x')",
      [w.classId],
    );
    expect(await rows(w.ids.alice, "select join_url from public.live_sessions")).toHaveLength(1);
    expect(await rows(w.ids.eve, "select join_url from public.live_sessions")).toEqual([]);
  });

  it("DEFECT-001 fixed: a deactivated account loses database-level paid access at once", async () => {
    // Fixed in 20261119131536_a01_security_hardening.sql: student_is_enrolled() requires an active profile.
    expect((await titles(w.ids.alice)).length).toBe(2);
    await w.db.query("update public.profiles set is_active = false where id = $1", [w.ids.alice]);
    const whileDeactivated = await titles(w.ids.alice);
    const enrolled = await rows(w.ids.alice, "select private.is_enrolled($1) as ok", [w.classId]);
    const lessons = await rows(w.ids.alice, "select title_en from public.lessons order by 1");
    const live = await rows(w.ids.alice, "select join_url from public.live_sessions");
    const quiz = await errorOf(
      rows(w.ids.alice, "select public.start_attempt($1)", [w.assessment]),
    );
    await w.db.query("update public.profiles set is_active = true where id = $1", [w.ids.alice]);
    // Only the free preview (open to any signed-in account by design) remains.
    expect(whileDeactivated).toEqual([{ title_en: "Preview" }]);
    expect(enrolled).toEqual([{ ok: false }]);
    expect(lessons.map((r) => r.title_en)).toEqual(["Preview"]);
    expect(live).toEqual([]);
    expect(quiz).toMatch(/no access/);
    // Reactivation restores access (the change is reversible and has no side effects).
    expect((await titles(w.ids.alice)).length).toBe(2);
  });
});
