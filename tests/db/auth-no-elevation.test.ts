import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/**
 * Release pass: no account ever becomes staff or admin by itself. The only
 * routes to a privileged role are an existing admin changing it, or the
 * SQL-editor-only bootstrap function while no active admin exists.
 */
let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
});

const roleOf = async (id: string) =>
  (await db.query<{ role: string }>("select role from public.profiles where id = $1", [id]))
    .rows[0]!.role;

describe("no automatic privilege elevation", () => {
  it("the very first account on an empty system is a student, not an admin", async () => {
    const first = await createUser(db, "first");
    expect(await roleOf(first)).toBe("student");
    expect((await db.query("select 1 from public.profiles where role <> 'student'")).rows).toEqual(
      [],
    );
  });

  it("role-like sign-in metadata is ignored", async () => {
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
      [
        "meta@example.test",
        JSON.stringify({ full_name: "Meta", role: "admin", is_admin: true, app_role: "admin" }),
      ],
    );
    expect(await roleOf(rows[0]!.id)).toBe("student");
  });

  it("an account whose name says admin gets no special treatment", async () => {
    const lookalike = await createUser(db, "admin");
    expect(await roleOf(lookalike)).toBe("student");
  });

  it("a signed-in user cannot call the bootstrap function or write a role", async () => {
    const user = await createUser(db, "plain");
    const call = await errorOf(
      asUser(db, user, (tx) => tx.query("select private.bootstrap_first_admin($1)", ["x@y.test"])),
    );
    expect(call).toMatch(/permission denied/);
    const write = await errorOf(
      asUser(db, user, (tx) =>
        tx.query("update public.profiles set role = 'admin' where id = $1", [user]),
      ),
    );
    expect(write).toMatch(/cannot be changed/);
    expect(await roleOf(user)).toBe("student");
  });

  it("nobody is an admin until the bootstrap is run explicitly", async () => {
    expect((await db.query("select 1 from public.profiles where role = 'admin'")).rows).toEqual([]);
    const target = await createUser(db, "owner2");
    await db.query("select private.bootstrap_first_admin($1)", ["owner2@example.test"]);
    expect(await roleOf(target)).toBe("admin");
  });
});
