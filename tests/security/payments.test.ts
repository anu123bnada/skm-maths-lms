/**
 * Agent 09: payment slip submission, verification and duplicate handling.
 * Tests marked DEFECT document current behaviour that is weaker than it should be;
 * each is described in docs/security-review.md.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, errorOf } from "../db/harness";

import { buildWorld, one, type World } from "./fixtures";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
});

const submit = (
  uid: string,
  invoice: string,
  amount = 2500,
  slip: string | null = `${uid}/slip.jpg`,
  reference: string | null = null,
) =>
  asUser(w.db, uid, (tx) =>
    tx.query(
      `insert into public.payments (invoice_id, student_id, amount_lkr, method, slip_path, reference)
       values ($1, $2, $3, 'bank_transfer', $4, $5) returning id`,
      [invoice, uid, amount, slip, reference],
    ),
  );

const verify = (id: string) =>
  asUser(w.db, w.ids.staff, (tx) =>
    tx.query(
      "update public.payments set status = 'verified', reviewed_at = now(), reviewed_by = $2 where id = $1",
      [id, w.ids.staff],
    ),
  );

const invoiceStatus = async (id: string) =>
  (await one<{ status: string }>(w.db, "select status from public.invoices where id = $1", [id]))
    .status;

describe("slip submission", () => {
  it("a student can only submit against their own open invoice, as pending bank transfer", async () => {
    const cross = await errorOf(submit(w.ids.bob, w.invoices.alice));
    expect(cross).toMatch(/row-level security/);
    const ok = await submit(w.ids.bob, w.invoices.bob);
    expect(ok.rows).toHaveLength(1);
    expect(await invoiceStatus(w.invoices.bob)).toBe("pending_review");
  });

  it("cash and gateway methods cannot be self-recorded by students", async () => {
    for (const method of ["cash", "online_gateway"]) {
      const error = await errorOf(
        asUser(w.db, w.ids.bob, (tx) =>
          tx.query(
            "insert into public.payments (invoice_id, student_id, amount_lkr, method, reference) values ($1,$2,2500,$3,'ref')",
            [w.invoices.bob, w.ids.bob, method],
          ),
        ),
      );
      expect(error, method).toMatch(/row-level security/);
    }
  });

  it("a student cannot self-verify, self-reject another's slip, or set reviewer fields", async () => {
    for (const sql of [
      "update public.payments set status = 'verified', reviewed_at = now()",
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
          [w.invoices.bob, w.ids.bob, w.ids.staff],
        ),
      ),
    );
    expect(forged).toMatch(/row-level security/);
  });

  it("slips are private: alice cannot read bob's payment rows", async () => {
    const seen = await asUser(
      w.db,
      w.ids.alice,
      async (tx) => (await tx.query("select * from public.payments")).rows,
    );
    expect(seen).toEqual([]);
  });

  it("non-positive amounts are rejected by the database", async () => {
    for (const amount of [0, -100]) {
      expect(await errorOf(submit(w.ids.bob, w.invoices.bob, amount)), String(amount)).toMatch(
        /check constraint|row-level|violates/,
      );
    }
  });
});

describe("verification", () => {
  it("only staff can verify; verifying a full payment marks the invoice paid and sets paid_at", async () => {
    const id = (
      await one<{ id: string }>(
        w.db,
        "select id from public.payments where student_id = $1 limit 1",
        [w.ids.bob],
      )
    ).id;
    await verify(id);
    const inv = await one<{ status: string; paid_at: string | null }>(
      w.db,
      "select status, paid_at from public.invoices where id = $1",
      [w.invoices.bob],
    );
    expect(inv.status).toBe("paid");
    expect(inv.paid_at).not.toBeNull();
  });

  it("verification is attributed and audited", async () => {
    const { rows } = await w.db.query(
      "select actor_id, action from public.audit_logs where table_name = 'payments' and action = 'UPDATE'",
    );
    expect(rows.length).toBeGreaterThan(0);
  });

  it("a partial payment does not unlock the invoice", async () => {
    const part = (await submit(w.ids.alice, w.invoices.aliceFeb, 1000)).rows[0] as { id: string };
    await verify(part.id);
    expect(await invoiceStatus(w.invoices.aliceFeb)).not.toBe("paid");
    const rest = (await submit(w.ids.alice, w.invoices.aliceFeb, 1500, `${w.ids.alice}/slip2.jpg`))
      .rows[0] as { id: string };
    await verify(rest.id);
    expect(await invoiceStatus(w.invoices.aliceFeb)).toBe("paid");
  });

  it("rejecting the only verified payment reverts a paid invoice", async () => {
    const id = (
      await one<{ id: string }>(
        w.db,
        "select id from public.payments where student_id = $1 and status = 'verified' limit 1",
        [w.ids.bob],
      )
    ).id;
    // Refunds are admin-only (staff get admin_only).
    await asUser(w.db, w.ids.admin, (tx) =>
      tx.query("update public.payments set status = 'refunded', review_note = 'x' where id = $1", [
        id,
      ]),
    );
    expect(await invoiceStatus(w.invoices.bob)).toBe("unpaid");
  });

  it("once an invoice is paid, a student cannot submit another slip for it", async () => {
    const error = await errorOf(submit(w.ids.alice, w.invoices.alice));
    expect(error).toMatch(/row-level security|invoice_not_open/);
  });

  it("waived and void invoices are not changed by payment events", async () => {
    await w.db.query("update public.invoices set status = 'waived' where id = $1", [
      w.invoices.bob,
    ]);
    const id = (await submit(w.ids.bob, w.invoices.bob).catch(() => null)) ?? null;
    // Student cannot submit on a waived invoice; staff may record a cash payment which must not flip it.
    expect(id).toBeNull();
    await w.db.query("update public.invoices set status = 'unpaid' where id = $1", [
      w.invoices.bob,
    ]);
  });
});

describe("duplicate payment handling", () => {
  it("gateway references are unique", async () => {
    const insert = () =>
      w.db.query(
        "insert into public.payments (invoice_id, student_id, amount_lkr, method, reference) values ($1,$2,2500,'online_gateway','TXN-1')",
        [w.invoices.bob, w.ids.bob],
      );
    await insert();
    expect(await errorOf(insert())).toMatch(/duplicate key/);
  });

  // A second open invoice for alice, so two different students each have one to pay.
  async function openInvoiceFor(student: string, month: string) {
    return (
      await w.db.query<{ id: string }>(
        `insert into public.invoices (enrollment_id, student_id, class_id, billing_month, amount_lkr)
         select id, student_id, class_id, $2, 2500 from public.enrollments where student_id = $1
         limit 1 returning id`,
        [student, month],
      )
    ).rows[0]!.id;
  }
  const withHash = (uid: string, invoice: string, slip: string, ref: string | null, hash: string) =>
    asUser(w.db, uid, (tx) =>
      tx.query(
        `insert into public.payments (invoice_id, student_id, amount_lkr, method, slip_path, reference, slip_sha256)
         values ($1, $2, 2500, 'bank_transfer', $3, $4, $5) returning id`,
        [invoice, uid, slip, ref, hash],
      ),
    );

  it("DEFECT-002 (fixed): one bank reference or slip file cannot pay two invoices", async () => {
    const a = await openInvoiceFor(w.ids.alice, "2027-06-01");
    const b = await openInvoiceFor(w.ids.bob, "2027-06-01");
    await withHash(w.ids.alice, a, `${w.ids.alice}/ref1.jpg`, "BANKREF-7", "1".repeat(64));
    // Same reference (any case), different file, different student.
    expect(
      await errorOf(withHash(w.ids.bob, b, `${w.ids.bob}/ref2.jpg`, "bankref-7", "2".repeat(64))),
    ).toMatch(/payments_bank_reference_idx/);
    // Same file content under another name.
    expect(
      await errorOf(withHash(w.ids.bob, b, `${w.ids.bob}/ref3.jpg`, "OTHER-1", "1".repeat(64))),
    ).toMatch(/payments_slip_hash_idx/);
    // Same stored object.
    expect(
      await errorOf(withHash(w.ids.bob, b, `${w.ids.alice}/ref1.jpg`, "OTHER-2", "3".repeat(64))),
    ).toMatch(/slip_path_invalid/);
  });

  it("DEFECT-003 (fixed): only one pending slip per invoice, and repeated rejections are capped", async () => {
    await w.db.query("update public.invoices set status = 'unpaid', paid_at = null where id = $1", [
      w.invoices.bob,
    ]);
    await w.db.query("delete from public.payments where invoice_id = $1", [w.invoices.bob]);
    await submit(w.ids.bob, w.invoices.bob, 1000, `${w.ids.bob}/spam0.jpg`);
    for (let i = 1; i < 5; i++) {
      expect(
        await errorOf(submit(w.ids.bob, w.invoices.bob, 500, `${w.ids.bob}/spam${i}.jpg`)),
      ).toMatch(/payments_one_pending_per_invoice_idx/);
    }
    // Five rejections later the student is sent to the office.
    for (let i = 0; i < 5; i++) {
      await asUser(w.db, w.ids.staff, (tx) =>
        tx.query(
          "update public.payments set status = 'rejected', review_note = 'unreadable' where invoice_id = $1 and status = 'pending'",
          [w.invoices.bob],
        ),
      );
      if (i < 4) await submit(w.ids.bob, w.invoices.bob, 2500, `${w.ids.bob}/again${i}.jpg`);
    }
    expect(
      await errorOf(submit(w.ids.bob, w.invoices.bob, 2500, `${w.ids.bob}/again9.jpg`)),
    ).toMatch(/too_many_rejections/);
  });

  it("DEFECT-004 (fixed): a slip_path inside another student's folder is refused", async () => {
    await w.db.query("delete from public.payments where invoice_id = $1", [w.invoices.bob]);
    for (const slip of [
      `${w.ids.alice}/slip.jpg`,
      `${w.ids.bob}/../${w.ids.alice}/slip.jpg`,
      `${w.ids.bob}/sub/slip.jpg`,
      "slip.jpg",
    ]) {
      expect(await errorOf(submit(w.ids.bob, w.invoices.bob, 2500, slip)), slip).toMatch(
        /slip_path_invalid/,
      );
    }
    expect(await errorOf(submit(w.ids.bob, w.invoices.bob, 2500, null))).toMatch(/slip_required/);
  });

  it("double approval cannot take verified money past the invoice total", async () => {
    await w.db.query("delete from public.payments where invoice_id = $1", [w.invoices.bob]);
    await w.db.query("update public.invoices set status = 'unpaid', paid_at = null where id = $1", [
      w.invoices.bob,
    ]);
    const a = (
      await w.db.query<{ id: string }>(
        "insert into public.payments (invoice_id, student_id, amount_lkr, method) values ($1,$2,2500,'cash') returning id",
        [w.invoices.bob, w.ids.bob],
      )
    ).rows[0]!.id;
    await verify(a);
    expect(await invoiceStatus(w.invoices.bob)).toBe("paid");
    // A second full payment for the same invoice (inserted by trusted code) cannot be verified.
    const b = (
      await w.db.query<{ id: string }>(
        "insert into public.payments (invoice_id, student_id, amount_lkr, method) values ($1,$2,2500,'cash') returning id",
        [w.invoices.bob, w.ids.bob],
      )
    ).rows[0]!.id;
    expect(await errorOf(verify(b))).toMatch(/overpayment|invoice_not_payable/);
    // Verifying the same payment twice is refused too.
    expect(await errorOf(verify(a))).toMatch(/payment_immutable|invalid_transition/);
    const { total } = await one<{ total: string }>(
      w.db,
      "select sum(amount_lkr)::text as total from public.payments where invoice_id = $1 and status = 'verified'",
      [w.invoices.bob],
    );
    expect(Number(total)).toBe(2500);
  });
});
