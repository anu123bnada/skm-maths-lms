// Migration guard rails for parallel work (see AGENTS.md, "Schema changes").
//
//   node scripts/check-migrations.mjs          check (CI and every agent, before handing in)
//   node scripts/check-migrations.mjs --lock   record every current migration as applied
//                                              (Agent 01 only, right after `supabase db push`)
//
// supabase/migrations.lock.json lists the migrations already applied to the
// shared Supabase project, with a SHA-256 of each. The check fails when:
//   - a file name is not <14-digit UTC timestamp>_<snake_case>.sql
//   - a new (unlocked) migration does not carry an agent tag: ..._aNN_<name>.sql
//   - two migrations share a timestamp
//   - an applied (locked) migration was edited, renamed or deleted
//   - a new migration sorts before the newest applied one (the remote would apply it
//     out of order; rename the new file to a current timestamp)
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = join("supabase", "migrations");
const lockPath = join("supabase", "migrations.lock.json");

const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort();
// Hash with LF line endings so a Windows checkout gives the same result.
const hash = (file) =>
  createHash("sha256")
    .update(readFileSync(join(dir, file), "utf8").replace(/\r\n/g, "\n"))
    .digest("hex");

if (process.argv.includes("--lock")) {
  const applied = Object.fromEntries(files.map((f) => [f, hash(f)]));
  writeFileSync(lockPath, JSON.stringify({ applied }, null, 2) + "\n");
  console.log(`Locked ${files.length} migrations in ${lockPath}`);
  process.exit(0);
}

const lock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, "utf8")) : { applied: {} };
const applied = lock.applied ?? {};
const errors = [];

const NAME = /^(\d{14})_[a-z0-9_]+\.sql$/;
const AGENT_TAG = /^\d{14}_a(0[1-9]|10)_[a-z0-9_]+\.sql$/;

const stamps = new Map();
for (const file of files) {
  const match = NAME.exec(file);
  if (!match) {
    errors.push(`${file}: name must be <YYYYMMDDHHMMSS>_<snake_case>.sql`);
    continue;
  }
  if (stamps.has(match[1])) errors.push(`${file}: same timestamp as ${stamps.get(match[1])}`);
  stamps.set(match[1], file);
}

for (const [file, digest] of Object.entries(applied)) {
  if (!files.includes(file)) errors.push(`${file}: applied migration was deleted or renamed`);
  else if (hash(file) !== digest)
    errors.push(`${file}: applied migration was edited. Write a new migration instead.`);
}

const newestApplied = Object.keys(applied).sort().at(-1) ?? "";
const pending = files.filter((f) => !(f in applied));
for (const file of pending) {
  if (!AGENT_TAG.test(file))
    errors.push(`${file}: new migrations need an agent tag, e.g. 20261119103000_a06_invoices.sql`);
  if (file < newestApplied)
    errors.push(
      `${file}: sorts before the applied ${newestApplied}. Rename it to a current UTC timestamp.`,
    );
}

if (errors.length) {
  console.error(`Migration check failed:\n  - ${errors.join("\n  - ")}`);
  process.exit(1);
}
console.log(
  `Migrations OK: ${files.length - pending.length} applied (locked), ${pending.length} pending` +
    (pending.length ? `: ${pending.join(", ")}` : ""),
);
