import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/**
 * Agent 02: roles can only be changed by admins, never by the user themselves,
 * the last active admin can never be removed, and the first-admin bootstrap is
 * closed once an admin exists and is never callable through the API.
 */

// One database for the whole file: the bootstrap creates the first admin, whom
// the role tests then use. (Booting several PGlite instances per file is flaky
// when the whole suite runs in parallel.)
let db: PGlite;
let owner = "";

beforeAll(async () => {
  db = await createDatabase();
});

const roleOf = async (id: string) =>
  (
    await db.query<{ role: string; is_active: boolean }>(
      "select role, is_active from public.profiles where id = $1",
      [id],
    )
  ).rows[0]!;

const update = (actor: string, sql: string, params: unknown[]) =>
  asUser(db, actor, (tx) => tx.query(sql, params));

describe("first-admin bootstrap", () => {
  beforeAll(async () => {
    owner = await createUser(db, "owner");
    await createUser(db, "someone");
  });

  it("is not executable by API roles", async () => {
    for (const userId of [owner, null]) {
      const error = await errorOf(
        asUser(db, userId, (tx) =>
          tx.query("select private.bootstrap_first_admin($1)", ["owner@example.test"]),
        ),
      );
      expect(error).toMatch(/permission denied/);
    }
    expect((await db.query("select 1 from public.profiles where role = 'admin'")).rows).toEqual([]);
  });

  it("refuses an unknown email", async () => {
    expect(
      await errorOf(db.query("select private.bootstrap_first_admin($1)", ["nobody@x.test"])),
    ).toMatch(/bootstrap_user_not_found/);
  });

  it("promotes the signed-in owner (email matched case-insensitively)", async () => {
    const { rows } = await db.query<{ id: string }>(
      "select private.bootstrap_first_admin($1) as id",
      ["  OWNER@example.test "],
    );
    expect(rows[0]!.id).toBe(owner);
    const p = await db.query<{ role: string }>("select role from public.profiles where id = $1", [
      owner,
    ]);
    expect(p.rows[0]!.role).toBe("admin");
  });

  it("is closed once an active admin exists", async () => {
    expect(
      await errorOf(db.query("select private.bootstrap_first_admin($1)", ["someone@example.test"])),
    ).toMatch(/bootstrap_admin_exists/);
  });

  it("is audited", async () => {
    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from public.audit_logs where table_name = 'profiles' and action = 'UPDATE' and record_id = $1",
      [owner],
    );
    expect(rows[0]!.n).toBeGreaterThan(0);
  });
});

describe("roles and the last-admin guard", () => {
  const ids = { admin: "", admin2: "", staff: "", student: "" };

  beforeAll(async () => {
    ids.admin = owner; // the only admin, created by the bootstrap above
    ids.staff = await createUser(db, "staff1", "staff");
    ids.student = await createUser(db, "student1");
  });

  it("a student cannot give themselves a role, reactivate or change their email", async () => {
    for (const [col, value] of [
      ["role", "admin"],
      ["role", "staff"],
      ["is_active", "false"],
      ["email", "x@y.test"],
    ] as const) {
      const error = await errorOf(
        update(ids.student, `update public.profiles set ${col} = $1 where id = $2`, [
          value,
          ids.student,
        ]),
      );
      expect(error).toMatch(/cannot be changed/);
    }
    expect(await roleOf(ids.student)).toEqual({ role: "student", is_active: true });
  });

  it("user metadata never sets a role", async () => {
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
      ["sneaky@example.test", JSON.stringify({ full_name: "Sneaky", role: "admin" })],
    );
    expect((await roleOf(rows[0]!.id)).role).toBe("student");
  });

  it("staff cannot promote anyone or deactivate accounts", async () => {
    expect(
      await errorOf(
        update(ids.staff, "update public.profiles set role = 'staff' where id = $1", [ids.student]),
      ),
    ).toMatch(/cannot be changed/);
    expect(
      await errorOf(
        update(ids.staff, "update public.profiles set role = 'admin' where id = $1", [ids.staff]),
      ),
    ).toMatch(/cannot be changed/);
    // Staff may not even touch another staff/admin row (RLS filters it out).
    const r = await update(
      ids.staff,
      "update public.profiles set is_active = false where id = $1",
      [ids.admin],
    );
    expect(r.affectedRows).toBe(0);
    expect((await roleOf(ids.admin)).is_active).toBe(true);
  });

  it("the only admin cannot demote, deactivate or delete themselves", async () => {
    for (const sql of [
      "update public.profiles set role = 'staff' where id = $1",
      "update public.profiles set is_active = false where id = $1",
    ]) {
      expect(await errorOf(update(ids.admin, sql, [ids.admin]))).toMatch(/last_active_admin/);
    }
    // Deleting the auth user cascades to the profile; the guard blocks that too.
    expect(await errorOf(db.query("delete from auth.users where id = $1", [ids.admin]))).toMatch(
      /last_active_admin/,
    );
    expect(await roleOf(ids.admin)).toEqual({ role: "admin", is_active: true });
  });

  it("an admin promotes, demotes and deactivates others, and it is audited", async () => {
    await update(ids.admin, "update public.profiles set role = 'admin' where id = $1", [ids.staff]);
    ids.admin2 = ids.staff;
    expect((await roleOf(ids.admin2)).role).toBe("admin");

    // With two admins, one can now step down...
    await update(ids.admin2, "update public.profiles set role = 'staff' where id = $1", [
      ids.admin,
    ]);
    expect((await roleOf(ids.admin)).role).toBe("staff");

    // ...but the remaining one still cannot.
    expect(
      await errorOf(
        update(ids.admin2, "update public.profiles set is_active = false where id = $1", [
          ids.admin2,
        ]),
      ),
    ).toMatch(/last_active_admin/);

    await update(ids.admin2, "update public.profiles set is_active = false where id = $1", [
      ids.student,
    ]);
    expect((await roleOf(ids.student)).is_active).toBe(false);

    const { rows } = await db.query<{ actor_id: string }>(
      "select actor_id from public.audit_logs where table_name = 'profiles' and record_id = $1 and action = 'UPDATE' order by id desc limit 1",
      [ids.student],
    );
    expect(rows[0]!.actor_id).toBe(ids.admin2);
  });

  it("a deactivated admin no longer counts as an admin", async () => {
    // Re-promote admin1, then deactivate them: admin2 remains, so it is allowed.
    await update(ids.admin2, "update public.profiles set role = 'admin' where id = $1", [
      ids.admin,
    ]);
    await update(ids.admin2, "update public.profiles set is_active = false where id = $1", [
      ids.admin,
    ]);
    const isAdmin = await asUser(db, ids.admin, (tx) =>
      tx.query<{ a: boolean; s: boolean }>(
        "select private.is_admin() as a, private.is_staff() as s",
      ),
    );
    expect(isAdmin.rows[0]).toEqual({ a: false, s: false });

    // And the deactivated admin cannot reactivate themselves.
    expect(
      await errorOf(
        update(ids.admin, "update public.profiles set is_active = true where id = $1", [ids.admin]),
      ),
    ).toMatch(/cannot be changed/);

    // admin2 is now the last active admin again.
    expect(
      await errorOf(
        update(ids.admin2, "update public.profiles set role = 'student' where id = $1", [
          ids.admin2,
        ]),
      ),
    ).toMatch(/last_active_admin/);
  });
});
