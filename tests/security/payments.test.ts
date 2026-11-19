/**
 * Agent 09 suite, updated by Agent 01 at integration for the payments module
 * (migration 20261118120300_a06_payments_billing.sql).
 *
 * Payment slip submission, verification and duplicate handling. DEFECT-002, -003 and -004
 * from docs/security-review.md are fixed by that migration; their tests now prove the fix.
 * Each test builds its own invoice so one failure cannot cascade into the next.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, errorOf } from "../db/harness";

import { buildWorld, one, type World } from "./fixtures";

let w: World;
let monthCounter = 2;
beforeAll(async () => {
  w = await buildWorld();
});

/** A fresh unpaid 2500 LKR invoice for bob (or alice) in a month no other test uses. */
async function freshInvoice(student: "alice" | "bob" = "bob"): Promise<string> {
  monthCounter += 1;
  // Months from March 2027 onwards, rolling into later years (fixture uses Jan and Feb 2027).
  const year = 2027 + Math.floor((monthCounter - 1) / 12);
  const month = `${year}-${String(((monthCounter - 1) % 12) + 1).padStart(2, "0")}-01`;
  const enrolment = student === "bob" ? w.bobEnrolment : w.aliceEnrolment;
  return (
    await one<{ id: string }>(
      w.db,
      `insert into public.invoices (enrollment_id, student_id, class_id, billing_month, amount_lkr)
       values ($1, $2, $3, $4, 2500) returning id`,
      [enrolment, w.ids[student], w.classId, month],
    )
  ).id;
}

const submit = (
  uid: string,
  invoice: string,
  amount = 2500,
  slip: string | null = `${uid}/slip-${crypto.randomUUID()}.jpg`,
  reference: string | null = null,
) =>
  asUser(w.db, uid, (tx) =>
    tx.query<{ id: string }>(
      `insert into public.payments (invoice_id, student_id, amount_lkr, method, slip_path, reference)
       values ($1, $2, $3, 'bank_transfer', $4, $5) returning id`,
      [invoice, uid, amount, slip, reference],
    ),
  );

const review = (actor: string, id: string, status: string, note: string | null = null) =>
  asUser(w.db, actor, (tx) =>
    tx.query(
      "update public.payments set status = $2::public.payment_status, review_note = $3 where id = $1",
      [id, status, note],
    ),
  );

const invoiceStatus = async (id: string) =>
  (await one<{ status: string }>(w.db, "select status from public.invoices where id = $1", [id]))
    .status;

describe("slip submission", () => {
  it("a student can only submit against their own open invoice, as pending bank transfer", async () => {
    const bobs = await freshInvoice("bob");
    expect(await errorOf(submit(w.ids.alice, bobs))).toMatch(/row-level security/);
    const ok = await submit(w.ids.bob, bobs);
    expect(ok.rows).toHaveLength(1);
    expect(await invoiceStatus(bobs)).toBe("pending_review");
  });

  it("cash and gateway methods cannot be self-recorded by students", async () => {
    const inv = await freshInvoice();
    for (const method of ["cash", "online_gateway"]) {
      const error = await errorOf(
        asUser(w.db, w.ids.bob, (tx) =>
          tx.query(
            "insert into public.payments (invoice_id, student_id, amount_lkr, method, reference) values ($1,$2,2500,$3,'ref')",
            [inv, w.ids.bob, method],
          ),
        ),
      );
      expect(error, method).toMatch(/row-level security/);
    }
  });

  it("a student cannot self-verify, edit a payment, or set reviewer fields", async () => {
    const inv = await freshInvoice();
    await submit(w.ids.bob, inv);
    for (const sql of [
      "update public.payments set status = 'verified'",
      "update public.payments set review_note = 'ok'",
      "update public.payments set amount_lkr = 1",
    ]) {
      expect(
        await asUser(w.db, w.ids.bob, async (tx) => (await tx.query(`${sql} returning id`)).rows),
        sql,
      ).toEqual([]);
    }
    const forged = await errorOf(
      asUser(w.db, w.ids.bob, (tx) =>
        tx.query(
          "insert into public.payments (invoice_id, student_id, amount_lkr, method, reviewed_by) values ($1,$2,2500,'bank_transfer',$3)",
          [inv, w.ids.bob, w.ids.staff],
        ),
      ),
    );
    expect(forged).toMatch(/row-level security/);
  });

  it("slips are private: alice cannot read bob's payment rows", async () => {
    const seen = await asUser(
      w.db,
      w.ids.alice,
      async (tx) =>
        (await tx.query("select * from public.payments where student_id = $1", [w.ids.bob])).rows,
    );
    expect(seen).toEqual([]);
  });

  it("non-positive amounts and amounts above the balance are rejected", async () => {
    const inv = await freshInvoice();
    for (const amount of [0, -100]) {
      expect(await errorOf(submit(w.ids.bob, inv, amount)), String(amount)).toMatch(
        /check constraint|row-level|violates/,
      );
    }
    expect(await errorOf(submit(w.ids.bob, inv, 2501))).toMatch(/amount_exceeds_balance/);
  });

  it("a paid invoice takes no further slips", async () => {
    expect(await errorOf(submit(w.ids.alice, w.invoices.alice))).toMatch(/invoice_not_open/);
  });

  it("a waived invoice takes no slips", async () => {
    const inv = await freshInvoice();
    await asUser(w.db, w.ids.admin, (tx) =>
      tx.query("select public.waive_invoice($1, 'scholarship')", [inv]),
    );
    expect(await invoiceStatus(inv)).toBe("waived");
    expect(await errorOf(submit(w.ids.bob, inv))).toMatch(/invoice_not_open/);
  });
});

describe("verification", () => {
  it("only staff can verify; a full payment marks the invoice paid and records the reviewer", async () => {
    const inv = await freshInvoice();
    const { id } = (await submit(w.ids.bob, inv)).rows[0]!;
    expect(
      await asUser(
        w.db,
        w.ids.alice,
        async (tx) =>
          (
            await tx.query(
              "update public.payments set status = 'verified' where id = $1 returning id",
              [id],
            )
          ).rows,
      ),
    ).toEqual([]);
    await review(w.ids.staff, id, "verified");
    const inv2 = await one<{ status: string; paid_at: string | null }>(
      w.db,
      "select status, paid_at from public.invoices where id = $1",
      [inv],
    );
    expect(inv2.status).toBe("paid");
    expect(inv2.paid_at).not.toBeNull();
    const pay = await one<{ reviewed_by: string }>(
      w.db,
      "select reviewed_by from public.payments where id = $1",
      [id],
    );
    expect(pay.reviewed_by).toBe(w.ids.staff);
  });

  it("verification is audited", async () => {
    const { rows } = await w.db.query(
      "select actor_id from public.audit_logs where table_name = 'payments' and action = 'UPDATE'",
    );
    expect(rows.length).toBeGreaterThan(0);
  });

  it("a partial payment does not unlock the invoice; the balance does", async () => {
    const inv = await freshInvoice("alice");
    const part = (await submit(w.ids.alice, inv, 1000)).rows[0]!;
    await review(w.ids.staff, part.id, "verified");
    expect(await invoiceStatus(inv)).not.toBe("paid");
    expect(await errorOf(submit(w.ids.alice, inv, 1600))).toMatch(/amount_exceeds_balance/);
    const rest = (await submit(w.ids.alice, inv, 1500)).rows[0]!;
    await review(w.ids.staff, rest.id, "verified");
    expect(await invoiceStatus(inv)).toBe("paid");
  });

  it("rejection needs a note; refund is admin-only and re-opens the invoice", async () => {
    const inv = await freshInvoice();
    const { id } = (await submit(w.ids.bob, inv)).rows[0]!;
    await review(w.ids.staff, id, "verified");
    expect(await invoiceStatus(inv)).toBe("paid");
    expect(await errorOf(review(w.ids.staff, id, "refunded", "bounced"))).toMatch(/admin_only/);
    expect(await errorOf(review(w.ids.admin, id, "refunded"))).toMatch(/note_required/);
    await review(w.ids.admin, id, "refunded", "cheque bounced");
    expect(await invoiceStatus(inv)).toBe("unpaid");

    const second = (await submit(w.ids.bob, inv)).rows[0]!;
    expect(await errorOf(review(w.ids.staff, second.id, "rejected"))).toMatch(/note_required/);
    await review(w.ids.staff, second.id, "rejected", "unreadable slip");
    expect(await invoiceStatus(inv)).toBe("unpaid");
  });

  it("a verified payment cannot be flipped back to rejected or pending", async () => {
    const inv = await freshInvoice();
    const { id } = (await submit(w.ids.bob, inv)).rows[0]!;
    await review(w.ids.staff, id, "verified");
    expect(await errorOf(review(w.ids.admin, id, "rejected", "x"))).toMatch(/invalid_transition/);
    expect(await errorOf(review(w.ids.admin, id, "pending"))).toMatch(/invalid_transition/);
  });
});

describe("duplicate payment handling", () => {
  it("gateway references are unique", async () => {
    const inv = await freshInvoice();
    const insert = () =>
      w.db.query(
        "insert into public.payments (invoice_id, student_id, amount_lkr, method, reference) values ($1,$2,1,'online_gateway','TXN-1')",
        [inv, w.ids.bob],
      );
    await insert();
    expect(await errorOf(insert())).toMatch(/duplicate key/);
  });

  it("DEFECT-002 fixed: one bank reference cannot back two live payments", async () => {
    const a = await freshInvoice("alice");
    const b = await freshInvoice("bob");
    await submit(w.ids.alice, a, 2500, undefined, "BANKREF-7");
    expect(await errorOf(submit(w.ids.bob, b, 2500, undefined, "bankref-7"))).toMatch(
      /duplicate key/,
    );
  });

  it("DEFECT-003 fixed: only one pending slip per invoice", async () => {
    const inv = await freshInvoice();
    await submit(w.ids.bob, inv, 1000);
    expect(await errorOf(submit(w.ids.bob, inv, 1000))).toMatch(/duplicate key/);
  });

  it("DEFECT-004 fixed: a slip path must be inside the student's own folder", async () => {
    const inv = await freshInvoice();
    for (const path of [
      `${w.ids.alice}/slip.jpg`,
      `${w.ids.bob}/../${w.ids.alice}/slip.jpg`,
      `${w.ids.bob}/sub/slip.jpg`,
      null,
    ]) {
      expect(await errorOf(submit(w.ids.bob, inv, 2500, path)), String(path)).toMatch(
        /slip_path_invalid|slip_required/,
      );
    }
  });

  it("over-approval is impossible: total live payments never exceed the invoice", async () => {
    const inv = await freshInvoice();
    const first = (await submit(w.ids.bob, inv, 2500)).rows[0]!;
    await review(w.ids.staff, first.id, "verified");
    // A second slip is refused outright, and re-verifying the same row is a no-op transition.
    expect(await errorOf(submit(w.ids.bob, inv, 2500))).toMatch(/invoice_not_open/);
    expect(await errorOf(review(w.ids.staff, first.id, "verified"))).toBeNull();
    const { total } = await one<{ total: string }>(
      w.db,
      "select sum(amount_lkr)::text as total from public.payments where invoice_id = $1 and status = 'verified'",
      [inv],
    );
    expect(Number(total)).toBe(2500);
  });
});
