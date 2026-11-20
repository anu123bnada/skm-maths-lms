// Guard against pushing migrations or seed data to the wrong Supabase project.
//
//   node scripts/check-linked-project.mjs --expect <project-ref>           must be linked to it
//   node scripts/check-linked-project.mjs --expect <ref> --not <ref>       and not to another
//
// `supabase db push --remote` and `db query --remote` act on whatever project the CLI is
// linked to (supabase/.temp/project-ref). Staging is guppmkgohsmzgcyefzti; before touching
// production, prove the link points at the production ref. Exit code 1 on any mismatch.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function checkLinked(linked, expect, not) {
  if (!linked)
    return "No linked project (supabase/.temp/project-ref missing). Run `supabase link`.";
  if (!/^[a-z]{20}$/.test(expect ?? ""))
    return "--expect must be a 20-letter Supabase project ref.";
  if (not && linked === not) return `Linked to ${not}, which this run must NOT target.`;
  if (linked !== expect) return `Linked to ${linked}, expected ${expect}.`;
  return null;
}

const args = process.argv.slice(2);
const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

if (process.argv[1]?.endsWith("check-linked-project.mjs")) {
  const file = join("supabase", ".temp", "project-ref");
  const linked = existsSync(file) ? readFileSync(file, "utf8").trim() : "";
  const problem = checkLinked(linked, arg("--expect"), arg("--not"));
  if (problem) {
    console.error(`FAIL  ${problem}`);
    process.exit(1);
  }
  console.log(`PASS  linked project is ${linked}`);
}
