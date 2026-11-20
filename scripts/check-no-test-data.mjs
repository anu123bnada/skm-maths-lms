// Read-only release gate: no TEST data and no placeholder content in the target project.
//
//   node --env-file=.env.production.local scripts/check-no-test-data.mjs
//
// Uses the secret key (server-side, read-only selects) so drafts are checked too. Prints
// table, count and column names only, never row contents or keys. Exit 1 if anything is found.
// Run against production before launch; run against staging to prove the check works (it must
// FAIL there while the acceptance-run TEST data exists).
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const secret = process.env.SUPABASE_SECRET_KEY?.trim();
if (!url || !secret) {
  console.error("FAIL  Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.");
  process.exit(1);
}
const origin = new URL(url).origin;
const db = createClient(origin, secret, {
  auth: { persistSession: false },
  global: { fetch: (i, init = {}) => fetch(i, { ...init, signal: AbortSignal.timeout(15_000) }) },
});

/**
 * Markers: the standalone upper-case word TEST (the AGENTS.md naming rule for test data),
 * the word placeholder, example.test addresses, and test-… addresses. Upper-case only for TEST,
 * so ordinary words like "Term test" in real content are not flagged.
 */
const TEST_WORD = /(^|[^A-Za-z])TEST([^A-Za-z]|$)/;
const OTHER = /placeholder|@example\.test|^test-/i;

export function hasMarker(value) {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  return TEST_WORD.test(text) || OTHER.test(text);
}

const COLUMNS = {
  classes: ["title_en", "title_si", "slug", "description_en"],
  venues: ["name", "town"],
  fee_plans: ["name"],
  units: ["title_en", "title_si"],
  lessons: ["title_en", "title_si", "summary_en"],
  lesson_resources: ["title"],
  faqs: ["question_en", "answer_en"],
  testimonials: ["student_name", "quote_en"],
  gallery_items: ["caption_en", "image_path"],
  announcements: ["title_en", "body_en"],
  practice_topics: ["name_en", "name_si"],
  practice_papers: ["title_en", "title_si"],
  practice_questions: ["body_en", "source_note"],
  site_settings: ["key", "value"],
  profiles: ["full_name", "email"],
  students: ["admission_no", "school"],
  contact_messages: ["full_name", "email", "message"],
};

const findings = [];
for (const [table, columns] of Object.entries(COLUMNS)) {
  const { data, error } = await db.from(table).select(columns.join(",")).limit(5000);
  if (error) {
    findings.push({ table, problem: `could not read (${error.code ?? "error"})` });
    continue;
  }
  const hits = new Map();
  for (const row of data ?? [])
    for (const column of columns)
      if (hasMarker(row[column])) hits.set(column, (hits.get(column) ?? 0) + 1);
  for (const [column, count] of hits)
    findings.push({ table, problem: `${count} row(s) in ${column}` });
}

const users = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (users.error) findings.push({ table: "auth.users", problem: "could not list" });
else {
  const n = users.data.users.filter((u) => hasMarker(u.email ?? "")).length;
  if (n) findings.push({ table: "auth.users", problem: `${n} test-looking address(es)` });
}

if (findings.length === 0) {
  console.log(`PASS  no TEST or placeholder data in ${new URL(origin).hostname}`);
} else {
  for (const f of findings) console.log(`FAIL  ${f.table}: ${f.problem}`);
  console.log(`\n${findings.length} finding(s) in ${new URL(origin).hostname}`);
  process.exit(1);
}
