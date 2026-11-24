/**
 * Restore rehearsal: loads a logical backup of production (scripts/prod-backup.mjs) into an isolated
 * in-process database built from the migrations production had, checks the data came back, then
 * applies the pending migrations to that COPY of the real data and checks nothing was lost.
 *
 *   BACKUP_DIR=C:\path\to\prod-backup node node_modules/vitest/vitest.mjs run tests/ops/prod-restore-rehearsal.test.ts
 *
 * Skipped when BACKUP_DIR is not set. It never connects to any Supabase project.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createDatabase, migrationFiles } from "../db/harness";

const dir = process.env.BACKUP_DIR;
const enabled = Boolean(dir && existsSync(join(dir, "MANIFEST.json")));

describe.skipIf(!enabled)(
  "production backup restores and the pending migrations apply to it",
  () => {
    let db: PGlite;
    const read = (name: string) =>
      JSON.parse(readFileSync(join(dir!, name), "utf8")) as Record<string, unknown>[];
    const manifest = () =>
      JSON.parse(readFileSync(join(dir!, "MANIFEST.json"), "utf8")) as {
        counts: Record<string, number>;
        files: Record<string, { sha256: string }>;
      };
    let pending: string[] = [];

    beforeAll(async () => {
      const applied = new Set(
        read("supabase_migrations.schema_migrations.json").map((r) => String(r.version)),
      );
      const all = migrationFiles();
      const mine = all.filter((f) => applied.has(f.slice(0, 14)));
      pending = all.filter((f) => !applied.has(f.slice(0, 14)));
      expect(mine).toHaveLength(applied.size); // every applied migration exists in the repo
      db = await createDatabase({ migrations: mine, seed: false });
    }, 180_000);

    afterAll(async () => {
      await db?.close();
    });

    it("the backup files match their recorded hashes", async () => {
      const { createHash } = await import("node:crypto");
      for (const [name, meta] of Object.entries(manifest().files)) {
        const text = readFileSync(join(dir!, name), "utf8");
        expect(createHash("sha256").update(text).digest("hex"), name).toBe(meta.sha256);
      }
    });

    it("restores every public table with the same row counts", async () => {
      await db.exec("set session_replication_role = replica");
      const counts = manifest().counts;
      for (const key of Object.keys(counts).filter((k) => k.startsWith("public."))) {
        const rows = read(`${key}.json`);
        // the migrations may have seeded rows (grades, settings): replace them with the backup
        await db.exec(`delete from ${key}`);
        if (rows.length > 0) {
          await db.query(
            `insert into ${key} overriding system value select * from jsonb_populate_recordset(null::${key}, $1::jsonb)`,
            [JSON.stringify(rows)],
          );
        }
      }
      for (const u of read("auth.users.json")) {
        await db.query(
          "insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::jsonb) on conflict do nothing",
          [u.id, u.email, JSON.stringify(u.raw_user_meta_data ?? {})],
        );
      }
      // A restore must also move every identity sequence past the restored rows (pg_dump does this
      // with setval); without it the next insert collides with a restored row.
      await db.exec(`do $$ declare r record; begin
      for r in select c.oid::regclass::text as t, a.attname as col from pg_attribute a
               join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and a.attidentity <> '' loop
        execute format('select setval(pg_get_serial_sequence(%L, %L), coalesce((select max(%I) from %s), 0) + 1, false)', r.t, r.col, r.col, r.t);
      end loop; end $$;`);
      await db.exec("set session_replication_role = origin");
      for (const [key, expected] of Object.entries(counts).filter(([k]) =>
        k.startsWith("public."),
      )) {
        const got = (await db.query<{ n: number }>(`select count(*)::int as n from ${key}`))
          .rows[0]!.n;
        expect(got, key).toBe(expected);
      }
    }, 120_000);

    it("the restored data is internally consistent (every login has a profile, every student a profile)", async () => {
      const orphans = await db.query(
        `select s.id from public.students s left join public.profiles p on p.id = s.id where p.id is null`,
      );
      expect(orphans.rows).toHaveLength(0);
      const noProfile = await db.query(
        `select u.id from auth.users u left join public.profiles p on p.id = u.id where p.id is null`,
      );
      expect(noProfile.rows).toHaveLength(0);
    });

    it("applies the pending migrations to the restored copy without losing or changing any row", async () => {
      expect(pending.length).toBeGreaterThanOrEqual(9);
      const fingerprint = async () =>
        (
          await db.query<{ t: string; h: string }>(
            `select 'profiles' as t, md5(coalesce(string_agg(p::text, '|' order by p.id), '')) as h from public.profiles p
           union all select 'students', md5(coalesce(string_agg(row(s.id, s.status, s.grade_id, s.admission_no)::text, '|' order by s.id), '')) from public.students s
           union all select 'guardians', md5(coalesce(string_agg(row(g.id, g.student_id, g.full_name, g.relationship, g.phone, g.email, g.is_primary)::text, '|' order by g.id), '')) from public.guardians g`,
          )
        ).rows;
      const before = await fingerprint();
      for (const file of pending) {
        const sql = readFileSync(join(process.cwd(), "supabase", "migrations", file), "utf8");
        await db.exec(sql).catch((error: Error) => {
          throw new Error(
            `pending migration ${file} failed on the restored copy: ${error.message}`,
          );
        });
      }
      const after = await fingerprint();
      // profiles and the original guardian columns are byte-identical; students may gain claim_status but keep their key fields
      expect(after.find((r) => r.t === "profiles")).toEqual(before.find((r) => r.t === "profiles"));
      expect(after.find((r) => r.t === "guardians")).toEqual(
        before.find((r) => r.t === "guardians"),
      );
      expect(after.find((r) => r.t === "students")).toEqual(before.find((r) => r.t === "students"));
      const claimed = await db.query<{ claim_status: string }>(
        "select claim_status from public.students",
      );
      // an existing student already has a login, so the migration must mark them claimed
      expect(claimed.rows.every((r) => r.claim_status === "claimed")).toBe(true);
      const counts = manifest().counts;
      for (const [key, expected] of Object.entries(counts).filter(([k]) =>
        k.startsWith("public."),
      )) {
        if (key === "public.audit_logs") continue; // new triggers may add audit rows
        const got = (await db.query<{ n: number }>(`select count(*)::int as n from ${key}`))
          .rows[0]!.n;
        expect(got, key).toBe(expected);
      }
    }, 180_000);

    it("existing accounts keep their roles and the new restrictive policies do not lock them out", async () => {
      const admins = await db.query<{ id: string }>(
        "select id from public.profiles where role = 'admin' and is_active",
      );
      expect(admins.rows.length).toBeGreaterThanOrEqual(1);
      const adminId = admins.rows[0]!.id;
      await db.exec("set role authenticated");
      await db.query("select set_config('request.jwt.claims', $1, false)", [
        JSON.stringify({
          sub: adminId,
          role: "authenticated",
          iat: Math.floor(Date.now() / 1000) - 3600,
        }),
      ]);
      const role = (await db.query<{ r: string }>("select private.current_app_role()::text as r"))
        .rows[0]!.r;
      const visible = (
        await db.query<{ n: number }>("select count(*)::int as n from public.profiles")
      ).rows[0]!.n;
      await db.exec("reset role");
      expect(role).toBe("admin");
      expect(visible).toBeGreaterThanOrEqual(2);
    });
  },
);
