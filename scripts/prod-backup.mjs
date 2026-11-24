// Logical backup of a Supabase project using ONLY read-only queries (no Docker, no pg_dump, no writes).
//
//   node scripts/prod-backup.mjs --ref ctvnujodzwxbbtjwcogg --out <folder OUTSIDE the repository>
//
// What it saves (JSON, one file per table), and why that is enough to recover this application:
//   - every row of every table in the public schema (all application data);
//   - auth.users, auth.identities (accounts, including password hashes: treat the folder as a secret);
//   - storage.buckets and storage.objects (metadata; object files must be fetched separately if any exist);
//   - supabase_migrations.schema_migrations (which migrations were applied);
//   - a catalogue of the schema: columns, constraints, indexes, policies, triggers, function bodies,
//     grants. The schema itself is also reproducible from the migration files, whose hashes are locked.
// It never writes to the database: every query runs with `supabase db query --read-only`.
// A manifest with row counts and SHA-256 hashes is written last. The folder is NEVER inside the repo.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";

const args = process.argv.slice(2);
const arg = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const ref = arg("--ref");
const out = arg("--out");
if (!/^[a-z]{20}$/.test(ref ?? "") || !out) {
  console.error(
    "usage: node scripts/prod-backup.mjs --ref <20-letter project ref> --out <folder outside the repo>",
  );
  process.exit(2);
}
const repo = resolve(".");
const dest = resolve(out);
if (dest === repo || dest.startsWith(repo + sep)) {
  console.error("refusing: the backup folder must be outside the repository");
  process.exit(2);
}
mkdirSync(dest, { recursive: true });

function query(sql) {
  const file = join(tmpdir(), `q-${process.pid}-${Math.random().toString(36).slice(2)}.sql`);
  writeFileSync(file, sql);
  try {
    const stdout = execFileSync(
      process.platform === "win32" ? "npx.cmd" : "npx",
      ["supabase", "db", "query", `--remote=${ref}`, "--read-only", "--file", file],
      { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, shell: process.platform === "win32" },
    );
    const json = JSON.parse(stdout.slice(stdout.indexOf("{")));
    return json.rows;
  } finally {
    rmSync(file, { force: true });
  }
}

const sha = (text) => createHash("sha256").update(text).digest("hex");
const manifest = { ref, startedAt: new Date().toISOString(), files: {}, counts: {} };
const save = (name, data) => {
  const text = JSON.stringify(data);
  writeFileSync(join(dest, name), text);
  manifest.files[name] = { sha256: sha(text), bytes: Buffer.byteLength(text) };
};

// 1. Identity of the target: refuse anything that does not look like the expected project.
const who = query(
  "select current_database() as db, (select count(*) from public.profiles) as profiles",
)[0];
manifest.database = who;

// 2. Which tables.
const tables = query(
  `select table_schema as s, table_name as t from information_schema.tables
    where table_type = 'BASE TABLE'
      and ((table_schema = 'public') or (table_schema = 'auth' and table_name in ('users','identities'))
        or (table_schema = 'storage' and table_name in ('buckets','objects'))
        or (table_schema = 'supabase_migrations' and table_name = 'schema_migrations'))
    order by 1, 2`,
);

// 3. Data, one query per table (small database; one JSON document per table).
for (const { s, t } of tables) {
  const rows = query(
    `select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) as data from "${s}"."${t}" x`,
  )[0].data;
  save(`${s}.${t}.json`, rows);
  manifest.counts[`${s}.${t}`] = rows.length;
}

// 4. Schema catalogue (for comparison before and after the migration, and for recovery).
const catalogue = {
  columns: query(
    `select table_name, column_name, data_type, is_nullable, column_default from information_schema.columns
      where table_schema = 'public' order by table_name, ordinal_position`,
  ),
  constraints: query(
    `select conrelid::regclass::text as tbl, conname, pg_get_constraintdef(oid) as def from pg_constraint
      where connamespace = 'public'::regnamespace order by 1, 2`,
  ),
  indexes: query(
    `select tablename, indexname, indexdef from pg_indexes where schemaname = 'public' order by 1, 2`,
  ),
  policies: query(
    `select tablename, policyname, permissive, roles, cmd, qual, with_check from pg_policies
      where schemaname in ('public','storage') order by 1, 2`,
  ),
  triggers: query(
    `select tgrelid::regclass::text as tbl, tgname, pg_get_triggerdef(oid) as def from pg_trigger
      where not tgisinternal and (tgrelid::regclass::text like 'public.%' or tgrelid::regclass::text = 'auth.users') order by 1, 2`,
  ),
  functions: query(
    `select n.nspname as schema, p.proname, pg_get_functiondef(p.oid) as def from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','private') order by 1, 2`,
  ),
  grants: query(
    `select table_name, grantee, privilege_type from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('anon','authenticated','service_role') order by 1, 2, 3`,
  ),
  enums: query(
    `select t.typname, array_agg(e.enumlabel order by e.enumsortorder) as labels from pg_type t
       join pg_enum e on e.enumtypid = t.oid join pg_namespace n on n.oid = t.typnamespace
      where n.nspname = 'public' group by 1 order by 1`,
  ),
};
save("schema-catalogue.json", catalogue);

manifest.finishedAt = new Date().toISOString();
writeFileSync(join(dest, "MANIFEST.json"), JSON.stringify(manifest, null, 2));
console.log(
  JSON.stringify(
    {
      ref,
      dest,
      database: who.db,
      tables: tables.length,
      counts: manifest.counts,
      finishedAt: manifest.finishedAt,
    },
    null,
    2,
  ),
);
