/**
 * Agent 01: 20261119234012_a01_slip_orphan_cleanup.sql. A student may delete a payment-slips
 * file in their own folder only while no payment references it (so a refused submission can
 * clean up after itself), never a slip that backs a payment, never another student's file.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { asUser } from "../db/harness";

import { buildWorld, one, type World } from "./fixtures";

let w: World;
const put = (name: string) =>
  w.db.query("insert into storage.objects (bucket_id, name) values ('payment-slips', $1)", [name]);
const exists = async (name: string) =>
  (
    await one<{ n: number }>(
      w.db,
      "select count(*)::int as n from storage.objects where bucket_id = 'payment-slips' and name = $1",
      [name],
    )
  ).n === 1;
const remove = (uid: string, name: string) =>
  asUser(
    w.db,
    uid,
    async (tx) =>
      (
        await tx.query(
          "delete from storage.objects where bucket_id = 'payment-slips' and name = $1 returning name",
          [name],
        )
      ).rows.length,
  );

let orphan: string, referenced: string, bobsOrphan: string;
beforeAll(async () => {
  w = await buildWorld();
  orphan = `${w.ids.bob}/orphan.png`;
  referenced = `${w.ids.bob}/referenced.png`;
  bobsOrphan = `${w.ids.bob}/another-orphan.png`;
  for (const name of [orphan, referenced, bobsOrphan]) await put(name);
  await asUser(w.db, w.ids.bob, (tx) =>
    tx.query(
      `insert into public.payments (invoice_id, student_id, amount_lkr, method, slip_path)
       values ($1, $2, 2500, 'bank_transfer', $3)`,
      [w.invoices.bob, w.ids.bob, referenced],
    ),
  );
});

describe("payment slip clean-up", () => {
  it("a student can delete their own slip file that no payment references", async () => {
    expect(await remove(w.ids.bob, orphan)).toBe(1);
    expect(await exists(orphan)).toBe(false);
  });

  it("a slip that backs a payment cannot be deleted by the student", async () => {
    expect(await remove(w.ids.bob, referenced)).toBe(0);
    expect(await exists(referenced)).toBe(true);
  });

  it("a student cannot delete another student's file, even an unreferenced one", async () => {
    expect(await remove(w.ids.alice, bobsOrphan)).toBe(0);
    expect(await exists(bobsOrphan)).toBe(true);
  });

  it("visitors cannot delete slips", async () => {
    const error = await asUser(w.db, null, (tx) =>
      tx.query("delete from storage.objects where bucket_id = 'payment-slips'"),
    ).catch((e: Error) => e.message);
    expect(String(error)).toMatch(/permission denied/);
    expect(await exists(bobsOrphan)).toBe(true);
  });
});
