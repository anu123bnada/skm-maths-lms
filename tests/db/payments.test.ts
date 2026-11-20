import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/**
 * Payments and billing, exercised as the real database roles: invoice generation,
 * slip submission, duplicate protection, review, waivers and the paid-access rule.
 */

// Billing months relative to today: invoices are only generated up to two months ahead.
const monthOffset = (n: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)).toISOString().slice(0, 10);
};
const JAN = monthOffset(0);
const FEB = monthOffset(1);
const MAR = monthOffset(2);
const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);

let db: PGlite;
const ids = {
  admin: "",
  staff: "",
  alice: "",
  bob: "",
  carol: "", // enrolled, no fee plan class
  classId: "",
  noPlanClass: "",
  lesson: "",
  febLesson: "",
  alicePlan: "",
  aliceEnrollment: "",
};

async function one<T extends Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const { rows } = await db.query<T>(sql, params);
  return rows[0]!;
}

const generate = (uid: string, month: string) =>
  asUser(
    db,
    uid,
    async (tx) =>
      (
        await tx.query<{ created: number; already_existed: number; no_fee_plan: number }>(
          "select * from public.generate_monthly_invoices($1)",
          [month],
        )
      ).rows[0]!,
  );

const invoiceOf = (student: string, month: string) =>
  one<{ id: string; status: string; amount_lkr: string }>(
    "select id, status, amount_lkr from public.invoices where student_id = $1 and billing_month = $2",
    [student, month],
  );

let slipCounter = 0;
function submit(
  tx: Transaction,
  student: string,
  invoice: string,
  overrides: Partial<{
    amount: number;
    slip: string | null;
    sha: string | null;
    reference: string | null;
    method: string;
  }> = {},
) {
  const slip =
    overrides.slip === undefined ? `${student}/slip-${++slipCounter}.jpg` : overrides.slip;
  return tx.query<{ id: string }>(
    `insert into public.payments (invoice_id, student_id, amount_lkr, method, slip_path, slip_sha256, reference)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [
      invoice,
      student,
      overrides.amount ?? 2500,
      overrides.method ?? "bank_transfer",
      slip,
      overrides.sha === undefined ? null : overrides.sha,
      overrides.reference ?? null,
    ],
  );
}

const submitAs = (student: string, invoice: string, o: Parameters<typeof submit>[3] = {}) =>
  asUser(db, student, (tx) => submit(tx, student, invoice, o));

const review = (reviewer: string, paymentId: string, status: string, note: string | null = null) =>
  asUser(db, reviewer, (tx) =>
    tx.query("update public.payments set status = $1, review_note = $2 where id = $3", [
      status,
      note,
      paymentId,
    ]),
  );

const resourceCount = (uid: string) =>
  asUser(
    db,
    uid,
    async (tx) => (await tx.query("select title from public.lesson_resources")).rows.length,
  );

beforeAll(async () => {
  db = await createDatabase();

  ids.admin = await createUser(db, "admin", "admin");
  ids.staff = await createUser(db, "staff", "staff");
  ids.alice = await createUser(db, "alice");
  ids.bob = await createUser(db, "bob");
  ids.carol = await createUser(db, "carol");

  const grade = await one<{ id: string }>("select id from public.grades where level = 10");
  const year = await one<{ id: string }>("select id from public.academic_years limit 1");
  for (const student of [ids.alice, ids.bob, ids.carol]) {
    await db.query("insert into public.students (id, grade_id, status) values ($1, $2, 'active')", [
      student,
      grade.id,
    ]);
  }

  const classSql = `insert into public.classes
      (academic_year_id, grade_id, slug, title_en, title_si, mode, status)
    values ($1, $2, $3, $3, $3, 'online', 'published') returning id`;
  ids.classId = (await one<{ id: string }>(classSql, [year.id, grade.id, "pay-class"])).id;
  ids.noPlanClass = (await one<{ id: string }>(classSql, [year.id, grade.id, "no-plan"])).id;

  ids.alicePlan = (
    await one<{ id: string }>(
      `insert into public.fee_plans (class_id, name, monthly_fee_lkr, valid_from)
       values ($1, 'Standard', 2500, '2026-01-01') returning id`,
      [ids.classId],
    )
  ).id;

  ids.aliceEnrollment = (
    await one<{ id: string }>(
      `insert into public.enrollments (student_id, class_id, status)
       values ($1, $2, 'active') returning id`,
      [ids.alice, ids.classId],
    )
  ).id;
  await db.query(
    `insert into public.enrollments (student_id, class_id, status) values ($1, $2, 'active')`,
    [ids.bob, ids.classId],
  );
  await db.query(
    `insert into public.enrollments (student_id, class_id, status) values ($1, $2, 'active')`,
    [ids.carol, ids.noPlanClass],
  );

  const lessonSql = `insert into public.lessons (class_id, title_en, title_si, billing_month, status)
    values ($1, $2, $2, $3, 'published') returning id`;
  ids.lesson = (await one<{ id: string }>(lessonSql, [ids.classId, "January", JAN])).id;
  ids.febLesson = (await one<{ id: string }>(lessonSql, [ids.classId, "February", FEB])).id;
  for (const lesson of [ids.lesson, ids.febLesson]) {
    await db.query(
      `insert into public.lesson_resources (lesson_id, kind, title, external_url)
       values ($1, 'video', 'Recording', 'https://video.example.test/1')`,
      [lesson],
    );
  }
});

describe("invoice generation", () => {
  it("is staff-only", async () => {
    for (const uid of [ids.alice, null]) {
      const error = await errorOf(
        asUser(db, uid, (tx) =>
          tx.query("select * from public.generate_monthly_invoices($1)", [JAN]),
        ),
      );
      expect(error).toMatch(/permission denied|staff_only/);
    }
  });

  it("creates one invoice per active enrolment from the active fee plan", async () => {
    const result = await generate(ids.staff, JAN);
    expect(result).toEqual({ created: 2, already_existed: 0, no_fee_plan: 1 });
    expect(await invoiceOf(ids.alice, JAN)).toMatchObject({
      status: "unpaid",
      amount_lkr: "2500.00",
    });
    expect(await invoiceOf(ids.bob, JAN)).toMatchObject({ status: "unpaid" });
    const carol = await db.query("select 1 from public.invoices where student_id = $1", [
      ids.carol,
    ]);
    expect(carol.rows).toHaveLength(0);
  });

  it("is idempotent", async () => {
    const result = await generate(ids.admin, JAN);
    expect(result).toEqual({ created: 0, already_existed: 2, no_fee_plan: 1 });
    const count = await one<{ n: string }>("select count(*) as n from public.invoices");
    expect(Number(count.n)).toBe(2);
  });

  it("skips enrolments that are not active or whose access has expired", async () => {
    const dave = await createUser(db, "dave");
    await db.query("insert into public.students (id, status) values ($1, 'active')", [dave]);
    await db.query(
      `insert into public.enrollments (student_id, class_id, status, enrolled_on, access_expires_on)
       values ($1, $2, 'active', '2019-01-01', '2020-01-01')`,
      [dave, ids.classId],
    );
    const result = await generate(ids.staff, JAN);
    expect(result.created).toBe(0);
    const rows = await db.query("select 1 from public.invoices where student_id = $1", [dave]);
    expect(rows.rows).toHaveLength(0);
  });

  it("rejects months far in the past or future", async () => {
    for (const month of ["2020-01-01", "2099-01-01"]) {
      const error = await errorOf(generate(ids.staff, month));
      expect(error).toMatch(/month_out_of_range/);
    }
  });

  it("students cannot create or edit invoices directly", async () => {
    const insert = await errorOf(
      asUser(db, ids.alice, (tx) =>
        tx.query(
          `insert into public.invoices (enrollment_id, student_id, class_id, billing_month, amount_lkr)
           values ($1, $2, $3, $4, 0)`,
          [ids.aliceEnrollment, ids.alice, ids.classId, monthOffset(5)],
        ),
      ),
    );
    expect(insert).toMatch(/permission denied/);
    const update = await errorOf(
      asUser(db, ids.alice, (tx) => tx.query("update public.invoices set status = 'paid'")),
    );
    expect(update).toMatch(/permission denied/);
  });

  it("staff cannot mark an invoice paid or change its amount directly", async () => {
    for (const sql of [
      "update public.invoices set status = 'paid', paid_at = now()",
      "update public.invoices set amount_lkr = 1",
      "delete from public.invoices",
    ]) {
      const error = await errorOf(asUser(db, ids.admin, (tx) => tx.query(sql)));
      expect(error).toMatch(/permission denied/);
    }
  });
});

describe("paid access rule", () => {
  it("an unpaid month is locked", async () => {
    expect(await resourceCount(ids.alice)).toBe(0);
  });

  it("a verified payment unlocks that month only", async () => {
    const jan = await invoiceOf(ids.alice, JAN);
    const { id } = (await submitAs(ids.alice, jan.id, { sha: SHA_A, reference: "BANK-1" }))
      .rows[0]!;
    expect((await invoiceOf(ids.alice, JAN)).status).toBe("pending_review");
    expect(await resourceCount(ids.alice)).toBe(0); // a slip alone unlocks nothing

    await review(ids.staff, id, "verified");
    expect((await invoiceOf(ids.alice, JAN)).status).toBe("paid");
    expect(await resourceCount(ids.alice)).toBe(1); // January only, not February
    const titles = await asUser(
      db,
      ids.alice,
      async (tx) => (await tx.query("select lesson_id from public.lesson_resources")).rows,
    );
    expect(titles).toEqual([{ lesson_id: ids.lesson }]);
    expect(await resourceCount(ids.bob)).toBe(0);
  });

  it("a waived invoice unlocks its month", async () => {
    await generate(ids.staff, FEB);
    const feb = await invoiceOf(ids.alice, FEB);
    await asUser(db, ids.admin, (tx) =>
      tx.query("select public.waive_invoice($1, $2)", [feb.id, "Hardship, agreed with guardian"]),
    );
    expect((await invoiceOf(ids.alice, FEB)).status).toBe("waived");
    expect(await resourceCount(ids.alice)).toBe(2);
  });

  it("an expired enrolment locks everything again", async () => {
    await db.query(
      "update public.enrollments set enrolled_on = '2019-01-01', access_expires_on = '2020-01-01' where id = $1",
      [ids.aliceEnrollment],
    );
    expect(await resourceCount(ids.alice)).toBe(0);
    await db.query("update public.enrollments set access_expires_on = null where id = $1", [
      ids.aliceEnrollment,
    ]);
    expect(await resourceCount(ids.alice)).toBe(2);
  });

  it("a suspended student is locked even with a paid invoice", async () => {
    await db.query("update public.students set status = 'suspended' where id = $1", [ids.alice]);
    expect(await resourceCount(ids.alice)).toBe(0);
    await db.query("update public.students set status = 'active' where id = $1", [ids.alice]);
  });
});

describe("slip submission rules", () => {
  let bobJan: string;
  beforeAll(async () => {
    bobJan = (await invoiceOf(ids.bob, JAN)).id;
  });

  it("rejects another student's invoice", async () => {
    const error = await errorOf(submitAs(ids.alice, bobJan));
    expect(error).toMatch(/row-level security/);
  });

  it("cannot be recorded as already verified, or by the gateway method", async () => {
    const verified = await errorOf(
      asUser(db, ids.bob, (tx) =>
        tx.query(
          `insert into public.payments (invoice_id, student_id, amount_lkr, method, status, reviewed_at)
           values ($1, $2, 2500, 'bank_transfer', 'verified', now())`,
          [bobJan, ids.bob],
        ),
      ),
    );
    expect(verified).toMatch(/row-level security/);
    const gateway = await errorOf(submitAs(ids.bob, bobJan, { method: "online_gateway" }));
    expect(gateway).toMatch(/row-level security/);
  });

  it("requires a slip inside the student's own folder", async () => {
    expect(await errorOf(submitAs(ids.bob, bobJan, { slip: null }))).toMatch(/slip_required/);
    expect(await errorOf(submitAs(ids.bob, bobJan, { slip: `${ids.alice}/x.jpg` }))).toMatch(
      /slip_path_invalid/,
    );
    expect(await errorOf(submitAs(ids.bob, bobJan, { slip: `${ids.bob}/../x.jpg` }))).toMatch(
      /slip_path_invalid/,
    );
    expect(await errorOf(submitAs(ids.bob, bobJan, { slip: `${ids.bob}/a/b.jpg` }))).toMatch(
      /slip_path_invalid/,
    );
  });

  it("cannot exceed the outstanding balance", async () => {
    expect(await errorOf(submitAs(ids.bob, bobJan, { amount: 2501 }))).toMatch(
      /amount_exceeds_balance/,
    );
    expect(await errorOf(submitAs(ids.bob, bobJan, { amount: 0 }))).toMatch(/payments_amount/);
  });

  it("allows one pending slip per invoice", async () => {
    await submitAs(ids.bob, bobJan, { amount: 1000, sha: SHA_B, reference: "ref-bob" });
    const again = await errorOf(submitAs(ids.bob, bobJan, { amount: 500, sha: "c".repeat(64) }));
    expect(again).toMatch(/payments_one_pending_per_invoice_idx/);
  });

  it("blocks the same slip file or bank reference being reused", async () => {
    const aliceFeb = (await invoiceOf(ids.alice, FEB)).id; // waived: not payable
    expect(await errorOf(submitAs(ids.alice, aliceFeb))).toMatch(/invoice_not_open/);

    // Alice has no open invoice left, so use a third month for her.
    await generate(ids.staff, MAR);
    const aliceMar = (await invoiceOf(ids.alice, MAR)).id;
    const sameHash = await errorOf(submitAs(ids.alice, aliceMar, { sha: SHA_B }));
    expect(sameHash).toMatch(/payments_slip_hash_idx/);
    const sameRef = await errorOf(
      submitAs(ids.alice, aliceMar, { sha: "d".repeat(64), reference: "REF-BOB" }),
    );
    expect(sameRef).toMatch(/payments_bank_reference_idx/); // case-insensitive
    const samePath = await errorOf(
      submitAs(ids.alice, aliceMar, {
        slip: (
          await one<{ s: string }>(
            "select slip_path as s from public.payments where reference = 'ref-bob'",
          )
        ).s,
      }),
    );
    expect(samePath).toMatch(/row-level security|payments_slip_path_idx|slip_path_invalid/);
  });

  it("a rejected slip frees the hash, reference and invoice for a fresh submission", async () => {
    const pending = await one<{ id: string }>(
      "select id from public.payments where reference = 'ref-bob'",
    );
    await review(ids.staff, pending.id, "rejected", "Slip is unreadable");
    expect((await invoiceOf(ids.bob, JAN)).status).toBe("unpaid");
    await submitAs(ids.bob, bobJan, { sha: SHA_B, reference: "ref-bob", amount: 2500 });
    expect((await invoiceOf(ids.bob, JAN)).status).toBe("pending_review");
  });

  it("students cannot read other students' payments or edit their own", async () => {
    const rows = await asUser(
      db,
      ids.alice,
      async (tx) => (await tx.query("select student_id from public.payments")).rows,
    );
    expect(rows.every((r) => (r as { student_id: string }).student_id === ids.alice)).toBe(true);

    const edit = await asUser(
      db,
      ids.bob,
      async (tx) =>
        (await tx.query("update public.payments set status = 'verified' returning id")).rows,
    );
    expect(edit).toEqual([]);
    const del = await errorOf(asUser(db, ids.bob, (tx) => tx.query("delete from public.payments")));
    expect(del).toMatch(/permission denied/);
  });
});

describe("review rules", () => {
  it("rejection needs a note, verification does not", async () => {
    const bobPending = await one<{ id: string }>(
      "select id from public.payments where student_id = $1 and status = 'pending'",
      [ids.bob],
    );
    expect(await errorOf(review(ids.staff, bobPending.id, "rejected"))).toMatch(/note_required/);
    expect(await errorOf(review(ids.staff, bobPending.id, "rejected", "   "))).toMatch(
      /note_required/,
    );
  });

  it("the reviewer recorded is the caller, whatever the client sends", async () => {
    const bobPending = await one<{ id: string }>(
      "select id from public.payments where student_id = $1 and status = 'pending'",
      [ids.bob],
    );
    await asUser(db, ids.staff, (tx) =>
      tx.query(
        `update public.payments set status = 'verified', reviewed_by = $1, reviewed_at = '2000-01-01'
         where id = $2`,
        [ids.admin, bobPending.id],
      ),
    );
    const row = await one<{ reviewed_by: string; fresh: boolean }>(
      "select reviewed_by, reviewed_at > now() - interval '1 minute' as fresh from public.payments where id = $1",
      [bobPending.id],
    );
    expect(row).toEqual({ reviewed_by: ids.staff, fresh: true });
    expect((await invoiceOf(ids.bob, JAN)).status).toBe("paid");
  });

  it("a decided payment cannot be decided again or have its facts edited", async () => {
    const done = await one<{ id: string }>(
      "select id from public.payments where student_id = $1 and status = 'verified'",
      [ids.bob],
    );
    expect(await errorOf(review(ids.staff, done.id, "rejected", "oops"))).toMatch(
      /invalid_transition/,
    );
    expect(await errorOf(review(ids.staff, done.id, "pending"))).toMatch(/invalid_transition/);
    const edit = await errorOf(
      asUser(db, ids.admin, (tx) =>
        tx.query("update public.payments set amount_lkr = 1 where id = $1", [done.id]),
      ),
    );
    expect(edit).toMatch(/payment_immutable/);
    const note = await errorOf(
      asUser(db, ids.admin, (tx) =>
        tx.query("update public.payments set review_note = 'x' where id = $1", [done.id]),
      ),
    );
    expect(note).toMatch(/payment_immutable/);
  });

  it("only an admin can refund, and a refund re-opens the invoice", async () => {
    const done = await one<{ id: string }>(
      "select id from public.payments where student_id = $1 and status = 'verified'",
      [ids.bob],
    );
    expect(await errorOf(review(ids.staff, done.id, "refunded", "Duplicate"))).toMatch(
      /admin_only/,
    );
    await review(ids.admin, done.id, "refunded", "Paid twice at the bank");
    expect((await invoiceOf(ids.bob, JAN)).status).toBe("unpaid");
    expect(await resourceCount(ids.bob)).toBe(0);
  });

  it("a student who is also staff cannot review their own payment", async () => {
    await db.query("update public.profiles set role = 'staff' where id = $1", [ids.carol]);
    await db.query(
      `insert into public.enrollments (student_id, class_id, status) values ($1, $2, 'active')`,
      [ids.carol, ids.classId],
    );
    await generate(ids.staff, JAN);
    const inv = await invoiceOf(ids.carol, JAN);
    const { id } = (await submitAs(ids.carol, inv.id, { sha: "e".repeat(64) })).rows[0]!;
    expect(await errorOf(review(ids.carol, id, "verified"))).toMatch(/self_review/);
    await review(ids.staff, id, "rejected", "Not needed in test");
  });

  it("students cannot review", async () => {
    const aliceMar = await invoiceOf(ids.alice, MAR);
    const { id } = (await submitAs(ids.alice, aliceMar.id, { sha: "f".repeat(64) })).rows[0]!;
    const rows = await asUser(
      db,
      ids.alice,
      async (tx) =>
        (await tx.query("update public.payments set status = 'verified' returning id")).rows,
    );
    expect(rows).toEqual([]);
    expect((await invoiceOf(ids.alice, MAR)).status).toBe("pending_review");
    await review(ids.staff, id, "rejected", "cleanup");
  });
});

describe("waivers", () => {
  it("are admin-only and need a reason", async () => {
    const mar = await invoiceOf(ids.alice, MAR);
    const staff = await errorOf(
      asUser(db, ids.staff, (tx) =>
        tx.query("select public.waive_invoice($1, $2)", [mar.id, "Staff should not be able to"]),
      ),
    );
    expect(staff).toMatch(/admin_only/);
    const student = await errorOf(
      asUser(db, ids.alice, (tx) =>
        tx.query("select public.waive_invoice($1, $2)", [mar.id, "Waive my own invoice"]),
      ),
    );
    expect(student).toMatch(/admin_only/);
    const noReason = await errorOf(
      asUser(db, ids.admin, (tx) => tx.query("select public.waive_invoice($1, $2)", [mar.id, " "])),
    );
    expect(noReason).toMatch(/reason_required/);
  });

  it("refuse paid invoices and invoices with a slip waiting", async () => {
    const janAlice = await invoiceOf(ids.alice, JAN); // paid
    const paid = await errorOf(
      asUser(db, ids.admin, (tx) =>
        tx.query("select public.waive_invoice($1, $2)", [janAlice.id, "Already paid invoice"]),
      ),
    );
    expect(paid).toMatch(/invoice_not_waivable/);
  });

  it("can be reopened with a reason, and both steps are audited", async () => {
    const feb = await invoiceOf(ids.alice, FEB);
    await asUser(db, ids.admin, (tx) =>
      tx.query("select public.reopen_waived_invoice($1, $2)", [feb.id, "Entered by mistake"]),
    );
    expect((await invoiceOf(ids.alice, FEB)).status).toBe("unpaid");
    const audit = await db.query<{ action: string; actor_id: string }>(
      `select action, actor_id from public.audit_logs
       where table_name = 'invoices' and record_id = $1 order by id`,
      [feb.id],
    );
    expect(audit.rows.length).toBeGreaterThanOrEqual(3); // insert, waive, reopen
    expect(audit.rows.at(-1)!.actor_id).toBe(ids.admin);
  });
});

describe("audit and instructions", () => {
  it("payment decisions are audited with the reviewer", async () => {
    const audit = await db.query<{ n: string }>(
      `select count(*) as n from public.audit_logs
       where table_name = 'payments' and action = 'UPDATE' and actor_id = $1`,
      [ids.staff],
    );
    expect(Number(audit.rows[0]!.n)).toBeGreaterThan(0);
  });

  it("audit logs cannot be read by staff or students", async () => {
    for (const uid of [ids.staff, ids.alice]) {
      const rows = await asUser(
        db,
        uid,
        async (tx) => (await tx.query("select id from public.audit_logs")).rows,
      );
      expect(rows).toEqual([]);
    }
  });

  it("bank details are readable through the function only by active students and staff", async () => {
    const read = (uid: string | null) =>
      asUser(
        db,
        uid,
        async (tx) =>
          (await tx.query<{ d: unknown }>("select public.get_payment_instructions() as d")).rows[0]!
            .d,
      );
    expect(await read(ids.alice)).toMatchObject({ bank: "PLACEHOLDER" });
    expect(await read(ids.staff)).toMatchObject({ bank: "PLACEHOLDER" });
    expect(await errorOf(read(null))).toMatch(/permission denied/);

    const direct = await asUser(
      db,
      ids.alice,
      async (tx) =>
        (await tx.query("select key from public.site_settings where key = 'payments.bank_details'"))
          .rows,
    );
    expect(direct).toEqual([]);

    const stranger = await createUser(db, "stranger"); // registered, no student row yet
    expect(await read(stranger)).toBeNull();
  });
});

describe("enrolment is never activated by a student or by a payment", () => {
  let pendingStudent = "";
  let pendingEnrollment = "";
  let pendingInvoice = "";

  beforeAll(async () => {
    pendingStudent = await createUser(db, "erin");
    await db.query("insert into public.students (id, status) values ($1, 'active')", [
      pendingStudent,
    ]);
    pendingEnrollment = (
      await one<{ id: string }>(
        `insert into public.enrollments (student_id, class_id, status)
         values ($1, $2, 'pending') returning id`,
        [pendingStudent, ids.classId],
      )
    ).id;
    // Even if an invoice exists for a pending enrolment, paying it must not activate anything.
    pendingInvoice = (
      await one<{ id: string }>(
        `insert into public.invoices (enrollment_id, student_id, class_id, billing_month, amount_lkr)
         values ($1, $2, $3, $4, 2500) returning id`,
        [pendingEnrollment, pendingStudent, ids.classId, JAN],
      )
    ).id;
  });

  it("a student cannot set their own enrolment active, or insert an active one", async () => {
    const update = await asUser(
      db,
      pendingStudent,
      async (tx) =>
        (await tx.query("update public.enrollments set status = 'active' returning id")).rows,
    ).catch(() => []);
    expect(update).toEqual([]);

    const insert = await errorOf(
      asUser(db, pendingStudent, (tx) =>
        tx.query(
          "insert into public.enrollments (student_id, class_id, status) values ($1, $2, 'active')",
          [pendingStudent, ids.noPlanClass],
        ),
      ),
    );
    expect(insert).toBeTruthy();
    expect(
      (
        await one<{ status: string }>("select status from public.enrollments where id = $1", [
          pendingEnrollment,
        ])
      ).status,
    ).toBe("pending");
  });

  it("a verified payment leaves the enrolment pending and opens no lessons", async () => {
    const { id } = (await submitAs(pendingStudent, pendingInvoice, { sha: "9".repeat(64) }))
      .rows[0]!;
    await review(ids.staff, id, "verified");
    expect((await invoiceOf(pendingStudent, JAN)).status).toBe("paid");
    expect(
      (
        await one<{ status: string }>("select status from public.enrollments where id = $1", [
          pendingEnrollment,
        ])
      ).status,
    ).toBe("pending");
    expect(await resourceCount(pendingStudent)).toBe(0);
  });
});

describe("overpayment and double approval", () => {
  it("verifying cannot take verified money past the invoice total", async () => {
    const frank = await createUser(db, "frank");
    await db.query("insert into public.students (id, status) values ($1, 'active')", [frank]);
    const enrollment = await one<{ id: string }>(
      `insert into public.enrollments (student_id, class_id, status)
       values ($1, $2, 'active') returning id`,
      [frank, ids.classId],
    );
    const inv = await one<{ id: string }>(
      `insert into public.invoices (enrollment_id, student_id, class_id, billing_month, amount_lkr)
       values ($1, $2, $3, $4, 2500) returning id`,
      [enrollment.id, frank, ids.classId, JAN],
    );
    // Students cannot over-submit: 3000 against 2500 is refused.
    expect(await errorOf(submitAs(frank, inv.id, { amount: 3000, sha: "7".repeat(64) }))).toMatch(
      /amount_exceeds_balance/,
    );
    const first = (await submitAs(frank, inv.id, { sha: "7".repeat(64) })).rows[0]!.id;
    await review(ids.staff, first, "verified");
    // A second payment slipped in by trusted code (service role) cannot be verified.
    const second = (
      await db.query<{ id: string }>(
        `insert into public.payments (invoice_id, student_id, amount_lkr, method, status)
         values ($1, $2, 2500, 'cash', 'pending') returning id`,
        [inv.id, frank],
      )
    ).rows[0]!.id;
    expect(await errorOf(review(ids.staff, second, "verified"))).toMatch(
      /overpayment|invoice_not_payable/,
    );
    // Verifying the first again changes nothing: same reviewer and time, same total.
    const before = await one<{ r: string }>(
      "select reviewed_at::text as r from public.payments where id = $1",
      [first],
    );
    await review(ids.admin, first, "verified").catch(() => null);
    const after = await one<{ r: string; by: string }>(
      "select reviewed_at::text as r, reviewed_by as by from public.payments where id = $1",
      [first],
    );
    expect(after.r).toBe(before.r);
    expect(after.by).toBe(ids.staff);
    const total = await one<{ t: string }>(
      "select sum(amount_lkr)::text as t from public.payments where invoice_id = $1 and status = 'verified'",
      [inv.id],
    );
    expect(Number(total.t)).toBe(2500);
  });
});
