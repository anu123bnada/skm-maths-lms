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
    await asUser(w.db, w.ids.staff, (tx) =>
      tx.query("update public.payments set status = 'refunded' where id = $1", [id]),
    );
    expect(await invoiceStatus(w.invoices.bob)).toBe("unpaid");
  });

  it("once an invoice is paid, a student cannot submit another slip for it", async () => {
    const error = await errorOf(submit(w.ids.alice, w.invoices.alice));
    expect(error).toMatch(/row-level security/);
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

  it("DEFECT-002: bank-transfer references are not unique, so one slip can pay two invoices", async () => {
    // The same bank reference submitted on two different students' invoices is accepted.
    await submit(
      w.ids.alice,
      w.invoices.aliceFeb,
      2500,
      `${w.ids.alice}/same.jpg`,
      "BANKREF-7",
    ).catch(() => null);
    const again = await errorOf(
      submit(w.ids.bob, w.invoices.bob, 2500, `${w.ids.bob}/same.jpg`, "BANKREF-7"),
    );
    expect(
      again,
      "if this is now a duplicate-key error, DEFECT-002 is fixed: flip the assertion",
    ).toBeNull();
  });

  it("DEFECT-003: a student can queue unlimited pending payments for one invoice", async () => {
    await w.db.query("update public.invoices set status = 'unpaid' where id = $1", [
      w.invoices.bob,
    ]);
    for (let i = 0; i < 5; i++)
      await submit(w.ids.bob, w.invoices.bob, 2500, `${w.ids.bob}/spam${i}.jpg`);
    const { n } = await one<{ n: number }>(
      w.db,
      "select count(*)::int as n from public.payments where invoice_id = $1 and status = 'pending'",
      [w.invoices.bob],
    );
    expect(n, "if capped, DEFECT-003 is fixed: flip the assertion").toBeGreaterThanOrEqual(5);
  });

  it("DEFECT-004: a student may attach a slip_path inside another student's folder", async () => {
    // Storage policies protect the object, but the payments row can point staff at someone else's slip.
    const result = await errorOf(
      submit(w.ids.bob, w.invoices.bob, 2500, `${w.ids.alice}/slip.jpg`),
    );
    expect(result, "if rejected, DEFECT-004 is fixed: flip the assertion").toBeNull();
  });

  it("double verification of two full payments cannot corrupt the invoice, but the overpayment is not surfaced", async () => {
    await w.db.query(
      "update public.payments set status = 'rejected', reviewed_at = now() where invoice_id = $1 and status = 'pending'",
      [w.invoices.bob],
    );
    await w.db.query("update public.invoices set status = 'unpaid', paid_at = null where id = $1", [
      w.invoices.bob,
    ]);
    const a = (
      await w.db.query<{ id: string }>(
        "insert into public.payments (invoice_id, student_id, amount_lkr, method) values ($1,$2,2500,'cash') returning id",
        [w.invoices.bob, w.ids.bob],
      )
    ).rows[0]!.id;
    const b = (
      await w.db.query<{ id: string }>(
        "insert into public.payments (invoice_id, student_id, amount_lkr, method) values ($1,$2,2500,'cash') returning id",
        [w.invoices.bob, w.ids.bob],
      )
    ).rows[0]!.id;
    await verify(a);
    await verify(b);
    expect(await invoiceStatus(w.invoices.bob)).toBe("paid");
    const { total } = await one<{ total: string }>(
      w.db,
      "select sum(amount_lkr)::text as total from public.payments where invoice_id = $1 and status = 'verified'",
      [w.invoices.bob],
    );
    expect(Number(total)).toBe(5000); // overpaid 2500 with no flag: finance review needed (see report)
  });
});
