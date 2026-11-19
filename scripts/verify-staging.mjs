// Read-only checks against a real Supabase project (staging).
//
//   node --env-file=.env.local scripts/verify-staging.mjs
//
// It never writes data. It checks that migrations and seed data are applied,
// that RLS blocks anonymous access where it should, that the storage buckets
// exist, and that Google sign-in is enabled. Exit code 1 if any check fails.
//
// What it cannot check (do these by hand, see docs/staging.md): signing in with
// Google, onboarding, admin edits, uploads, and RLS for signed-in roles.
import { createClient } from "@supabase/supabase-js";

const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
// The app reduces the URL to its origin (src/lib/env.ts); do the same, but say so.
const url = rawUrl ? (URL.canParse(rawUrl) ? new URL(rawUrl).origin : rawUrl) : undefined;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;

/** Every request gives up after 10 s, so an unreachable project fails instead of hanging. */
const timedFetch = (input, init = {}) =>
  fetch(input, { ...init, signal: AbortSignal.timeout(10_000) });
const clientOptions = { auth: { persistSession: false }, global: { fetch: timedFetch } };

const results = [];
const record = (status, name, detail = "") => results.push({ status, name, detail });
const pass = (name, detail) => record("PASS", name, detail);
const fail = (name, detail) => record("FAIL", name, detail);
const warn = (name, detail) => record("WARN", name, detail);

/** PostgREST / Postgres codes meaning "the object exists but you may not read it". */
const isPermissionError = (error) =>
  Boolean(error) && (error.code === "42501" || /permission denied/i.test(error.message ?? ""));
const isMissingObject = (error) =>
  Boolean(error) &&
  (["42P01", "PGRST205", "42883", "PGRST202"].includes(error.code) ||
    /does not exist|could not find/i.test(error.message ?? ""));

async function main() {
  // ---------------------------------------------------------------- env
  if (!url || !publishableKey) {
    fail(
      "Environment",
      "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).",
    );
    return;
  }
  if (!url.startsWith("https://")) warn("Environment", `Project URL is not https: ${url}`);
  else pass("Environment", "public URL and publishable key present");
  if (rawUrl && url !== rawUrl.replace(/\/$/, ""))
    warn("Environment", `NEXT_PUBLIC_SUPABASE_URL has a path; set it to just ${url}`);
  if (secretKey && secretKey === publishableKey)
    fail("Keys", "The secret key equals the publishable key.");
  if (!secretKey)
    warn(
      "Secret key",
      "SUPABASE_SECRET_KEY not set: storage checks skipped and the contact form stays disabled.",
    );

  const anon = createClient(url, publishableKey, clientOptions);

  // ---------------------------------------------------------------- seed
  const grades = await anon.from("grades").select("level").order("level");
  if (grades.error) fail("Seed: grades", grades.error.message);
  else if (grades.data.map((g) => g.level).join(",") === "6,7,8,9,10,11")
    pass("Seed: grades", "Grades 6-11 present");
  else
    fail(
      "Seed: grades",
      `Expected 6-11, found [${grades.data.map((g) => g.level).join(", ")}]. Run supabase/seed.sql.`,
    );

  const years = await anon.from("academic_years").select("label, is_current");
  if (years.error) fail("Seed: academic years", years.error.message);
  else if (years.data.length === 0)
    fail("Seed: academic years", "None. Onboarding needs at least one.");
  else if (!years.data.some((y) => y.is_current))
    warn("Seed: academic years", "No year is marked current.");
  else pass("Seed: academic years", years.data.map((y) => y.label).join(", "));

  // ---------------------------------------------------------------- migrations
  // The newest migration created enrollment_events; anon must be refused, not "not found".
  const events = await anon.from("enrollment_events").select("id").limit(1);
  if (isMissingObject(events.error))
    fail("Migrations", "enrollment_events missing: apply all migrations (supabase db push).");
  else if (isPermissionError(events.error))
    pass("Migrations", "latest migration applied; anon refused on enrollment_events");
  else
    fail(
      "Migrations / RLS",
      `anon could query enrollment_events (${events.error?.message ?? "no error"}).`,
    );

  // ---------------------------------------------------------------- RLS (anon)
  for (const table of [
    "profiles",
    "students",
    "guardians",
    "enrollments",
    "invoices",
    "payments",
    "contact_messages",
    "audit_logs",
  ]) {
    const { data, error } = await anon.from(table).select("*").limit(1);
    if (isPermissionError(error)) pass(`RLS: anon ${table}`, "refused");
    else if (isMissingObject(error)) fail(`RLS: anon ${table}`, "table missing");
    else if (!error && data.length === 0)
      warn(`RLS: anon ${table}`, "returned 0 rows instead of permission denied: check grants");
    else fail(`RLS: anon ${table}`, error ? error.message : `anon read ${data.length} row(s)`);
  }

  // Tables added by the module migrations (a05 lessons, a07 practice hub).
  for (const table of [
    "lesson_progress",
    "practice_attempts",
    "practice_attempt_answers",
    "practice_answer_keys",
  ]) {
    const { data, error } = await anon.from(table).select("*").limit(1);
    if (isPermissionError(error)) pass(`RLS: anon ${table}`, "refused");
    else if (isMissingObject(error)) fail(`RLS: anon ${table}`, "table missing: apply migrations");
    else if (!error && data.length === 0) warn(`RLS: anon ${table}`, "0 rows, not refused");
    else fail(`RLS: anon ${table}`, error ? error.message : `anon read ${data.length} row(s)`);
  }

  // RPCs added by the module migrations must refuse visitors.
  for (const [fn, args] of [
    ["generate_monthly_invoices", { p_month: "2027-01-01" }],
    ["waive_invoice", { p_invoice_id: "00000000-0000-0000-0000-000000000000", p_reason: "x" }],
    ["get_payment_instructions", {}],
    ["practice_staff_summary", {}],
    ["record_lesson_progress", {}],
    ["update_my_contact", {}],
  ]) {
    const { error } = await anon.rpc(fn, args);
    if (error && (isPermissionError(error) || error.code === "PGRST202"))
      pass(`RLS: anon ${fn}()`, "refused");
    else fail(`RLS: anon ${fn}()`, error?.message ?? "anon could call it");
  }

  const search = await anon.rpc("search_students");
  if (search.error && (isPermissionError(search.error) || search.error.code === "PGRST202"))
    pass("RLS: anon search_students()", "refused");
  else fail("RLS: anon search_students()", search.error?.message ?? "anon could call it");

  const drafts = await anon.from("classes").select("id").neq("status", "published");
  if (!drafts.error && drafts.data.length === 0) pass("RLS: unpublished classes hidden", "");
  else
    fail(
      "RLS: unpublished classes hidden",
      drafts.error?.message ?? `${drafts.data.length} visible`,
    );

  // ---------------------------------------------------------------- settings
  const settings = await anon.from("site_settings").select("key, value");
  if (settings.error) fail("Public settings", settings.error.message);
  else {
    const placeholders = settings.data
      .filter((r) => JSON.stringify(r.value).includes("PLACEHOLDER"))
      .map((r) => r.key);
    if (placeholders.length)
      warn(
        "Public settings",
        `still placeholder: ${placeholders.join(", ")} (edit in Admin → Settings)`,
      );
    else pass("Public settings", `${settings.data.length} public keys, no placeholders`);
    if (settings.data.some((r) => r.key === "payments.bank_details"))
      fail("Public settings", "payments.bank_details is public; it must be is_public = false.");
  }

  // ---------------------------------------------------------------- auth
  try {
    const res = await timedFetch(`${url}/auth/v1/settings`, {
      headers: { apikey: publishableKey },
    });
    const body = await res.json();
    if (body?.external?.google) pass("Auth: Google provider", "enabled");
    else fail("Auth: Google provider", "not enabled (Authentication → Providers → Google).");
    if (body?.external?.email)
      warn(
        "Auth: email provider",
        "enabled. The app only offers Google; disable email sign-up unless you need it.",
      );
    if (body?.disable_signup) warn("Auth: sign-ups", "disabled: new students cannot register.");
  } catch (error) {
    fail("Auth settings", String(error));
  }

  // ---------------------------------------------------------------- storage
  if (secretKey) {
    const admin = createClient(url, secretKey, clientOptions);
    const { data, error } = await admin.storage.listBuckets();
    if (error) fail("Storage", error.message);
    else {
      const expected = {
        "public-media": true,
        avatars: false,
        "payment-slips": false,
        "lesson-files": false,
      };
      for (const [id, isPublic] of Object.entries(expected)) {
        const bucket = data.find((b) => b.id === id);
        if (!bucket) fail(`Storage: ${id}`, "missing (storage migration not applied)");
        else if (bucket.public !== isPublic)
          fail(`Storage: ${id}`, `public=${bucket.public}, expected ${isPublic}`);
        else pass(`Storage: ${id}`, isPublic ? "public" : "private");
      }
    }
  }
}

await main().catch((error) => fail("Unexpected error", String(error)));

const width = Math.max(...results.map((r) => r.name.length));
for (const r of results) console.log(`${r.status.padEnd(4)}  ${r.name.padEnd(width)}  ${r.detail}`);
const failed = results.filter((r) => r.status === "FAIL").length;
console.log(`\n${results.length - failed} ok/warn, ${failed} failed`);
process.exit(failed ? 1 : 0);
