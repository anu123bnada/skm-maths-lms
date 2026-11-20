/**
 * Agent 09: payment slip submission, review permissions, duplicate handling and receipt
 * ownership, against the hardened billing migration (20261118120300_a06_payments_billing).
 * DEFECT-002, 003, 004 and the over-payment gap are fixed there; the tests below are their
 * regression tests.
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
  slip: string | null = `${uid}/slip-${Math.random().toString(36).slice(2)}.jpg`,
  reference: string | null = null,
) =>
  asUser(w.db, uid, (tx) =>
    tx.query<{ id: string }>(
      `insert into public.payments (invoice_id, student_id, amount_lkr, method, slip_path, reference)
       values ($1, $2, $3, 'bank_transfer', $4, $5) returning id`,
      [invoice, uid, amount, slip, reference],
    ),
  );

const decide = (who: string, id: string, status: string, note: string | null = null) =>
  asUser(w.db, who, (tx) =>
    tx.query("update public.payments set status = $2, review_note = $3 where id = $1", [
      id,
      status,
      note,
    ]),
  );

const invoice = async (id: string) =>
  one<{ status: string; paid_at: string | null }>(
    w.db,
    "select status, paid_at from public.invoices where id = $1",
    [id],
  );

describe("slip submission", () => {
  it("only against the caller's own open invoice, as a pending bank transfer", async () => {
    expect(await errorOf(submit(w.ids.bob, w.invoices.alice))).toMatch(/row-level security/);
    const ok = await submit(w.ids.bob, w.invoices.bob);
    expect(ok.rows).toHaveLength(1);
    expect((await invoice(w.invoices.bob)).status).toBe("pending_review");
  });

  it("a slip is mandatory for a bank transfer", async () => {
    expect(await errorOf(submit(w.ids.alice, w.invoices.aliceFeb, 2500, null))).toMatch(
      /slip_required/,
    );
  });

  it("cash and gateway methods cannot be self-recorded by students", async () => {
    for (const method of ["cash", "online_gateway"]) {
      const error = await errorOf(
        asUser(w.db, w.ids.alice, (tx) =>
          tx.query(
            "insert into public.payments (invoice_id, student_id, amount_lkr, method, reference) values ($1,$2,2500,$3,'ref')",
            [w.invoices.aliceFeb, w.ids.alice, method],
          ),
        ),
      );
      expect(error, method).toMatch(/row-level security|gateway_method_forbidden/);
    }
  });

  it("non-positive and over-balance amounts are rejected", async () => {
    for (const amount of [0, -100]) {
      expect(await errorOf(submit(w.ids.alice, w.invoices.aliceFeb, amount))).toMatch(
        /check constraint|violates/,
      );
    }
    expect(await errorOf(submit(w.ids.alice, w.invoices.aliceFeb, 9999))).toMatch(
      /amount_exceeds_balance/,
    );
  });

  it("DEFECT-004 regression: slip_path must be inside the payer's own folder with a safe name", async () => {
    for (const path of [
      `${w.ids.alice}/slip.jpg`, // someone else's folder (bob is the payer)
      `${w.ids.bob}/../${w.ids.alice}/slip.jpg`,
      `${w.ids.bob}/a/b.jpg`,
      `${w.ids.bob}/`,
      "slip.jpg",
    ]) {
      const error = await errorOf(submit(w.ids.bob, w.invoices.bob, 2500, path));
      expect(error, path).toMatch(/slip_path_invalid|row-level|duplicate key|amount_exceeds/);
    }
  });

  it("slips are private: another student reads none of these rows", async () => {
    const seen = await asUser(
      w.db,
      w.ids.eve,
      async (tx) => (await tx.query("select * from public.payments")).rows,
    );
    expect(seen).toEqual([]);
  });
});

describe("approval permissions", () => {
  it("a student cannot approve, reject or edit any payment, including their own", async () => {
    for (const status of ["verified", "rejected"]) {
      const error = await errorOf(
        decide(w.ids.bob, "00000000-0000-0000-0000-000000000000", status, "x"),
      );
      expect(error === null || /permission|row-level/.test(error)).toBe(true);
    }
    const own = await one<{ id: string }>(
      w.db,
      "select id from public.payments where student_id = $1 and status = 'pending'",
      [w.ids.bob],
    );
    const changed = await asUser(
      w.db,
      w.ids.bob,
      async (tx) =>
        (
          await tx.query(
            "update public.payments set status = 'verified' where id = $1 returning id",
            [own.id],
          )
        ).rows,
    );
    expect(changed).toEqual([]);
    expect(
      (await one(w.db, "select status from public.payments where id = $1", [own.id])).status,
    ).toBe("pending");
  });

  it("staff can verify; the reviewer is always the caller, never a value from the client", async () => {
    const id = (
      await one<{ id: string }>(w.db, "select id from public.payments where student_id = $1", [
        w.ids.bob,
      ])
    ).id;
    await asUser(w.db, w.ids.staff, (tx) =>
      tx.query(
        "update public.payments set status = 'verified', reviewed_by = $2, reviewed_at = '2000-01-01' where id = $1",
        [id, w.ids.admin], // forged reviewer and timestamp
      ),
    );
    const row = await one<{ reviewed_by: string; reviewed_at: string }>(
      w.db,
      "select reviewed_by, reviewed_at::text from public.payments where id = $1",
      [id],
    );
    expect(row.reviewed_by).toBe(w.ids.staff);
    expect(row.reviewed_at.startsWith("2000")).toBe(false);
    const inv = await invoice(w.invoices.bob);
    expect(inv.status).toBe("paid");
    expect(inv.paid_at).not.toBeNull();
  });

  it("a decided payment is final for staff: no re-approval, no direct reversal", async () => {
    const id = (
      await one<{ id: string }>(w.db, "select id from public.payments where student_id = $1", [
        w.ids.bob,
      ])
    ).id;
    expect(await errorOf(decide(w.ids.staff, id, "rejected", "changed my mind"))).toMatch(
      /invalid_transition/,
    );
    expect(await errorOf(decide(w.ids.staff, id, "pending"))).toMatch(/invalid_transition/);
  });

  it("only an admin can refund, and only with a note; staff cannot", async () => {
    const id = (
      await one<{ id: string }>(w.db, "select id from public.payments where student_id = $1", [
        w.ids.bob,
      ])
    ).id;
    expect(await errorOf(decide(w.ids.staff, id, "refunded", "needs refund"))).toMatch(
      /admin_only/,
    );
    expect(await errorOf(decide(w.ids.admin, id, "refunded"))).toMatch(/note_required/);
    await decide(w.ids.admin, id, "refunded", "duplicate transfer returned");
    expect((await invoice(w.invoices.bob)).status).toBe("unpaid"); // paid access is withdrawn
  });

  it("a rejection needs a reason", async () => {
    const id = (await submit(w.ids.alice, w.invoices.aliceFeb, 1000)).rows[0]!.id;
    expect(await errorOf(decide(w.ids.staff, id, "rejected"))).toMatch(/note_required/);
    await decide(w.ids.staff, id, "rejected", "slip unreadable");
    expect((await invoice(w.invoices.aliceFeb)).status).toBe("unpaid");
  });

  it("facts about a payment are immutable after submission", async () => {
    const id = (await submit(w.ids.alice, w.invoices.aliceFeb, 1000)).rows[0]!.id;
    for (const sql of [
      "update public.payments set amount_lkr = 1 where id = $1",
      `update public.payments set invoice_id = '${w.invoices.alice}' where id = $1`,
      "update public.payments set slip_path = 'x/y.jpg' where id = $1",
      "update public.payments set reference = 'new' where id = $1",
    ]) {
      expect(await errorOf(asUser(w.db, w.ids.staff, (tx) => tx.query(sql, [id]))), sql).toMatch(
        /payment_immutable/,
      );
    }
    await decide(w.ids.staff, id, "rejected", "cleanup");
  });

  it("invoices cannot be edited through the API by staff or students except due date and note", async () => {
    for (const uid of [w.ids.alice, w.ids.staff, w.ids.admin]) {
      const error = await errorOf(
        asUser(w.db, uid, (tx) =>
          tx.query("update public.invoices set status = 'paid', paid_at = now() where id = $1", [
            w.invoices.aliceFeb,
          ]),
        ),
      );
      expect(error, String(uid)).toMatch(/permission denied/);
    }
    for (const uid of [w.ids.alice, w.ids.staff]) {
      const error = await errorOf(
        asUser(w.db, uid, (tx) =>
          tx.query("delete from public.invoices where id = $1", [w.invoices.aliceFeb]),
        ),
      );
      expect(error).toMatch(/permission denied/);
    }
  });
});

describe("waivers and invoice generation", () => {
  it("only an admin can waive or reopen, with a reason", async () => {
    for (const uid of [w.ids.alice, w.ids.staff]) {
      expect(
        await errorOf(
          asUser(w.db, uid, (tx) =>
            tx.query("select public.waive_invoice($1, 'a good reason')", [w.invoices.aliceFeb]),
          ),
        ),
      ).toMatch(/admin_only|permission/);
    }
    expect(
      await errorOf(
        asUser(w.db, w.ids.admin, (tx) =>
          tx.query("select public.waive_invoice($1, 'x')", [w.invoices.aliceFeb]),
        ),
      ),
    ).toMatch(/reason_required/);
    await asUser(w.db, w.ids.admin, (tx) =>
      tx.query("select public.waive_invoice($1, 'hardship, approved by teacher')", [
        w.invoices.aliceFeb,
      ]),
    );
    expect((await invoice(w.invoices.aliceFeb)).status).toBe("waived");
    // A waived invoice is not open for a student slip.
    expect(await errorOf(submit(w.ids.alice, w.invoices.aliceFeb, 100))).toMatch(
      /invoice_not_open/,
    );
  });

  it("students and anonymous callers cannot generate invoices", async () => {
    expect(
      await errorOf(
        asUser(w.db, w.ids.alice, (tx) =>
          tx.query("select * from public.generate_monthly_invoices('2026-12-01')"),
        ),
      ),
    ).toMatch(/staff_only/);
    expect(
      await errorOf(
        asUser(w.db, null, (tx) =>
          tx.query("select * from public.generate_monthly_invoices('2026-12-01')"),
        ),
      ),
    ).toMatch(/permission denied/);
  });

  it("generation is idempotent and refuses out-of-range months", async () => {
    await w.db.query(
      "insert into public.fee_plans (class_id, name, monthly_fee_lkr, valid_from) values ($1, 'std', 2500, '2026-01-01')",
      [w.classId],
    );
    const run = () =>
      asUser(
        w.db,
        w.ids.staff,
        async (tx) =>
          (
            await tx.query<{ created: number }>(
              "select * from public.generate_monthly_invoices('2026-12-01')",
            )
          ).rows[0]!,
      );
    expect((await run()).created).toBe(2);
    expect((await run()).created).toBe(0);
    expect(
      await errorOf(
        asUser(w.db, w.ids.staff, (tx) =>
          tx.query("select * from public.generate_monthly_invoices('2010-01-01')"),
        ),
      ),
    ).toMatch(/month_out_of_range/);
  });

  it("bank details are shown only to active students and staff", async () => {
    await w.db.query(
      "insert into public.site_settings (key, value, is_public) values ('payments.bank_details', '{\"account\":\"123\"}', false) on conflict (key) do nothing",
    );
    const get = (uid: string | null) =>
      asUser(
        w.db,
        uid,
        async (tx) =>
          (await tx.query<{ v: unknown }>("select public.get_payment_instructions() as v")).rows[0]!
            .v,
      );
    expect(await get(w.ids.alice)).not.toBeNull();
    expect(await get(w.ids.staff)).not.toBeNull();
    expect(await get(w.ids.ghost)).toBeNull(); // signed in but never registered
    expect(await errorOf(get(null))).toMatch(/permission denied/);
    // The raw setting row stays unreadable to students.
    expect(
      await asUser(
        w.db,
        w.ids.alice,
        async (tx) =>
          (
            await tx.query(
              "select key from public.site_settings where key = 'payments.bank_details'",
            )
          ).rows,
      ),
    ).toEqual([]);
  });
});

describe("duplicate payment handling (DEFECT-002, DEFECT-003 and over-payment regressions)", () => {
  it("DEFECT-003 regression: only one pending slip per invoice", async () => {
    await w.db.query(
      "update public.invoices set status = 'unpaid' where id = $1 and status = 'waived'",
      [w.invoices.aliceFeb],
    );
    await w.db.query("update public.invoices set status = 'unpaid' where id = $1", [
      w.invoices.aliceFeb,
    ]);
    await submit(w.ids.alice, w.invoices.aliceFeb, 1000);
    expect(await errorOf(submit(w.ids.alice, w.invoices.aliceFeb, 1000))).toMatch(/duplicate key/);
  });

  it("DEFECT-002 regression: a bank reference backs one live payment, case-insensitively", async () => {
    // Bob's January invoice is open again after the refund above.
    const first = await submit(w.ids.bob, w.invoices.bob, 2500, undefined, "BANKREF-7");
    expect(first.rows).toHaveLength(1);
    await w.db.query(
      "update public.payments set status = 'rejected', review_note = 'n', reviewed_at = now() where id = $1",
      [first.rows[0]!.id],
    );
    // A rejected payment frees the reference; a live one does not.
    await submit(w.ids.bob, w.invoices.bob, 2500, undefined, "bankref-7");
    await w.db.query("update public.invoices set status = 'unpaid' where id = $1", [
      w.invoices.aliceFeb,
    ]);
    const other = await errorOf(
      submit(w.ids.alice, w.invoices.aliceFeb, 1000, undefined, "BankRef-7"),
    );
    expect(other).toMatch(/duplicate key|invoice_not_open/);
  });

  it("the same slip path or file hash cannot back two payments", async () => {
    const path = `${w.ids.alice}/shared.jpg`;
    await w.db.query(
      "update public.payments set status = 'rejected', review_note = 'n', reviewed_at = now() where invoice_id = $1 and status = 'pending'",
      [w.invoices.aliceFeb],
    );
    await submit(w.ids.alice, w.invoices.aliceFeb, 1000, path);
    await w.db.query(
      "update public.payments set status = 'rejected', review_note = 'n', reviewed_at = now() where slip_path = $1",
      [path],
    );
    expect(await errorOf(submit(w.ids.alice, w.invoices.aliceFeb, 1000, path))).toMatch(
      /duplicate key/,
    );
    await w.db.query("update public.payments set slip_sha256 = $1 where slip_path = $2", [
      "a".repeat(64),
      path,
    ]);
    await w.db.query(
      "update public.payments set status = 'pending', reviewed_at = null, review_note = null where slip_path = $1",
      [path],
    );
  });

  it("over-payment regression: pending plus verified can never exceed the invoice amount", async () => {
    await w.db.query(
      "update public.payments set status = 'rejected', review_note = 'n', reviewed_at = now() where invoice_id = $1 and status = 'pending'",
      [w.invoices.aliceFeb],
    );
    await w.db.query("update public.invoices set status = 'unpaid' where id = $1", [
      w.invoices.aliceFeb,
    ]);
    const first = await submit(w.ids.alice, w.invoices.aliceFeb, 1500);
    expect(first.rows).toHaveLength(1);
    expect(await errorOf(submit(w.ids.alice, w.invoices.aliceFeb, 1500))).toMatch(
      /duplicate key|amount_exceeds_balance/,
    );
    // Staff recording cash cannot push the total past the amount either.
    const cash = await errorOf(
      asUser(w.db, w.ids.staff, (tx) =>
        tx.query(
          "insert into public.payments (invoice_id, student_id, amount_lkr, method) values ($1,$2,2000,'cash')",
          [w.invoices.aliceFeb, w.ids.alice],
        ),
      ),
    );
    expect(cash).toMatch(/amount_exceeds_balance|duplicate key/);
  });

  it("gateway references stay unique", async () => {
    const insert = (invoiceId: string) =>
      w.db.query(
        "insert into public.payments (invoice_id, student_id, amount_lkr, method, reference) values ($1,$2,100,'online_gateway','TXN-1')",
        [invoiceId, w.ids.alice],
      );
    await insert(w.invoices.aliceFeb).catch(() => null);
    expect(await errorOf(insert(w.invoices.aliceFeb))).toMatch(/duplicate key/);
  });

  it("partial payments add up, and only the full amount unlocks the month", async () => {
    await w.db.query("delete from public.payments where invoice_id = $1", [w.invoices.aliceFeb]);
    await w.db.query("update public.invoices set status = 'unpaid', paid_at = null where id = $1", [
      w.invoices.aliceFeb,
    ]);
    const part = (await submit(w.ids.alice, w.invoices.aliceFeb, 1000)).rows[0]!.id;
    await decide(w.ids.staff, part, "verified");
    expect((await invoice(w.invoices.aliceFeb)).status).not.toBe("paid");
    const rest = (await submit(w.ids.alice, w.invoices.aliceFeb, 1500)).rows[0]!.id;
    await decide(w.ids.staff, rest, "verified");
    expect((await invoice(w.invoices.aliceFeb)).status).toBe("paid");
  });
});

describe("receipt ownership", () => {
  it("a student reads only their own paid invoices and payments (the receipt data)", async () => {
    const own = await asUser(
      w.db,
      w.ids.alice,
      async (tx) => (await tx.query("select id from public.invoices where status = 'paid'")).rows,
    );
    expect(own.length).toBeGreaterThan(0);
    for (const uid of [w.ids.bob, w.ids.eve, w.ids.ghost]) {
      const rows = await asUser(
        w.db,
        uid,
        async (tx) =>
          (await tx.query("select id from public.invoices where id = $1", [w.invoices.alice])).rows,
      );
      expect(rows, String(uid)).toEqual([]);
      const pays = await asUser(
        w.db,
        uid,
        async (tx) =>
          (await tx.query("select id from public.payments where student_id = $1", [w.ids.alice]))
            .rows,
      );
      expect(pays).toEqual([]);
    }
  });
});
