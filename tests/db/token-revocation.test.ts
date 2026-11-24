import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/** Access tokens issued before a credential reset are refused at the database boundary. */

let db: PGlite;
const ids = { victim: "", staffReset: "", bystander: "" };
const now = () => Math.floor(Date.now() / 1000);

const ownProfile = (user: string, iat: number) =>
  asUser(db, user, (tx) => tx.query("select id from public.profiles where id = $1", [user]), iat);
const role = (user: string, iat: number) =>
  asUser(
    db,
    user,
    async (tx) =>
      (await tx.query<{ r: string | null }>("select private.current_app_role()::text as r"))
        .rows[0]!.r,
    iat,
  );

beforeAll(async () => {
  db = await createDatabase();
  ids.victim = await createUser(db, "victim");
  ids.staffReset = await createUser(db, "staff-reset", "staff");
  ids.bystander = await createUser(db, "bystander");
});

describe("token revocation", () => {
  it("changes nothing for a user with no reset on record, with or without an iat claim", async () => {
    expect((await ownProfile(ids.bystander, now() - 7200)).rows).toHaveLength(1);
    expect((await ownProfile(ids.bystander, 0)).rows).toHaveLength(1);
    expect(await role(ids.bystander, now() - 7200)).toBe("student");
  });

  it("refuses a token issued before the reset on every table, and its role checks", async () => {
    const issued = now() - 600;
    expect((await ownProfile(ids.victim, issued)).rows).toHaveLength(1); // before the reset
    await db.exec("set role service_role");
    await db.query("select public.revoke_user_sessions($1)", [ids.victim]);
    await db.exec("reset role");

    expect((await ownProfile(ids.victim, issued)).rows).toHaveLength(0);
    expect(await role(ids.victim, issued)).toBeNull();
    // a token with no iat cannot prove it is newer than the reset
    expect((await ownProfile(ids.victim, 0)).rows).toHaveLength(0);
    // writes are refused too, not only reads
    const updated = await asUser(
      db,
      ids.victim,
      (tx) =>
        tx.query("update public.profiles set phone = '0771111111' where id = $1 returning id", [
          ids.victim,
        ]),
      issued,
    );
    expect(updated.rows).toHaveLength(0);
  });

  it("accepts a token issued after the reset (a new sign-in), and leaves other users alone", async () => {
    expect((await ownProfile(ids.victim, now() + 5)).rows).toHaveLength(1);
    expect(await role(ids.victim, now() + 5)).toBe("student");
    expect((await ownProfile(ids.bystander, now() - 600)).rows).toHaveLength(1);
  });

  it("a staff token from before the reset loses its staff rights", async () => {
    const issued = now() - 600;
    expect(await role(ids.staffReset, issued)).toBe("staff");
    await db.exec("set role service_role");
    await db.query("select public.revoke_user_sessions($1)", [ids.staffReset]);
    await db.exec("reset role");
    expect(await role(ids.staffReset, issued)).toBeNull();
    const students = await asUser(
      db,
      ids.staffReset,
      (tx) => tx.query("select id from public.students"),
      issued,
    );
    expect(students.rows).toHaveLength(0);
    expect(await role(ids.staffReset, now() + 5)).toBe("staff");
  });

  it("every public table carries the restrictive policy (a new table without it fails this test)", async () => {
    const { rows } = await db.query<{ tablename: string }>(
      `select t.tablename from pg_tables t
        where t.schemaname = 'public'
          and not exists (
            select 1 from pg_policies p
             where p.schemaname = 'public' and p.tablename = t.tablename
               and p.policyname = 'token_not_revoked' and p.permissive = 'RESTRICTIVE')`,
    );
    expect(rows.map((r) => r.tablename)).toEqual([]);
    const storage = await db.query(
      "select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'token_not_revoked'",
    );
    expect(storage.rows).toHaveLength(1);
  });

  it("the reset record cannot be read or written through the API", async () => {
    const read = await errorOf(
      asUser(db, ids.victim, (tx) => tx.query("select * from public.credential_resets"), now() + 5),
    );
    expect(read).toMatch(/permission denied/);
    const write = await errorOf(
      asUser(
        db,
        ids.victim,
        (tx) => tx.query("delete from public.credential_resets where user_id = $1", [ids.victim]),
        now() + 5,
      ),
    );
    expect(write).toMatch(/permission denied/);
  });
});
