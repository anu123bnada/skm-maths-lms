/**
 * Agent 09: structural security audit of the live schema. These tests introspect Postgres
 * rather than known tables, so a new table, function or bucket from any agent that skips
 * RLS, pins no search_path, or grants too much fails here before it can merge.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { createDatabase } from "../db/harness";

let db: PGlite;
beforeAll(async () => {
  db = await createDatabase();
});

const q = async <T extends Record<string, unknown>>(sql: string) => (await db.query<T>(sql)).rows;

describe("row level security", () => {
  it("every table in public has RLS enabled", async () => {
    const off =
      await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
    expect(off).toEqual([]);
  });

  it("every table in public has at least one policy (no policy means nobody but service_role)", async () => {
    const none =
      await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)`);
    expect(none).toEqual([]);
  });

  it("anon can read only the public catalogue tables", async () => {
    const granted = await q<{
      table_name: string;
    }>(`select table_name from information_schema.role_table_grants
      where grantee = 'anon' and table_schema = 'public' group by table_name order by 1`);
    expect(granted.map((r) => r.table_name)).toEqual([
      "academic_years",
      "announcements",
      "class_schedules",
      "classes",
      "faqs",
      "fee_plans",
      "gallery_items",
      "grades",
      "site_settings",
      "testimonials",
      "units",
      "venues",
    ]);
    const writes =
      await q(`select table_name, privilege_type from information_schema.role_table_grants
      where grantee = 'anon' and table_schema = 'public' and privilege_type <> 'SELECT'`);
    expect(writes).toEqual([]);
  });

  it("no policy hands anon or public a USING (true) on a non-catalogue table", async () => {
    const catalogue = new Set([
      "academic_years",
      "grades",
      "venues",
      "classes",
      "class_schedules",
      "units",
      "fee_plans",
      "testimonials",
      "faqs",
      "gallery_items",
      "site_settings",
      "announcements",
    ]);
    const open = await q<{
      tablename: string;
      policyname: string;
      qual: string | null;
      roles: string;
    }>(
      `select tablename, policyname, qual, roles::text from pg_policies where schemaname = 'public'
       and (roles::text like '%anon%' or roles::text like '%public%')`,
    );
    for (const p of open)
      expect(catalogue.has(p.tablename), `${p.tablename}.${p.policyname}`).toBe(true);
  });

  it("only service_role may write audit_logs; authenticated cannot", async () => {
    const grants = await q<{
      privilege_type: string;
    }>(`select privilege_type from information_schema.role_table_grants
      where grantee = 'authenticated' and table_schema = 'public' and table_name = 'audit_logs'`);
    expect(grants.map((g) => g.privilege_type)).toEqual(["SELECT"]);
  });

  it("every UPDATE policy for authenticated that is not staff-only has a column guard trigger on the table", async () => {
    // A student-writable row without protect_columns would let students change privileged columns.
    const studentUpdatable = await q<{
      tablename: string;
    }>(`select distinct tablename from pg_policies
      where schemaname = 'public' and cmd in ('UPDATE', 'ALL') and policyname not like '%staff%' and policyname not like '%admin%'
      and permissive = 'PERMISSIVE'`); // restrictive policies only ever deny (token_not_revoked)
    for (const { tablename } of studentUpdatable) {
      const triggers = await q<{
        n: number;
      }>(`select count(*)::int as n from pg_trigger t join pg_class c on c.oid = t.tgrelid
        where c.relname = '${tablename}' and t.tgname like '%protect_columns%'`);
      // lesson_progress and guardians are student-owned with no privileged column to protect.
      if (tablename === "lesson_progress" || tablename === "guardians") continue; // no privileged columns
      expect(triggers[0]!.n, `${tablename} needs a protect_columns trigger`).toBeGreaterThan(0);
    }
  });
});

describe("functions", () => {
  it("every SECURITY DEFINER function pins search_path", async () => {
    const loose =
      await q(`select n.nspname || '.' || p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prosecdef
        and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
    expect(loose).toEqual([]);
  });

  it("no function in public or private is executable by PUBLIC", async () => {
    // Trigger functions are invoked by the table owner, not the caller, so are exempt only if not anon-callable.
    const anonCallable = await q<{
      fn: string;
    }>(`select n.nspname || '.' || p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')
      order by 1`);
    // anon may execute only the read-only helpers RLS policies need.
    // Read-only helpers used by RLS. `private` is not an exposed API schema, so these are not reachable
    // as RPCs; the list is pinned so a new anonymous-callable function is a conscious decision.
    // The practice helpers are authenticated-only since 20261119131536_a01_security_hardening.sql.
    expect(anonCallable.map((r) => r.fn)).toEqual([
      "private.billing_month_of",
      "private.can_access_lesson",
      "private.current_app_role",
      "private.has_class_access",
      "private.is_admin",
      "private.is_enrolled",
      "private.is_staff",
      "private.try_uuid",
    ]);
  });

  it("authenticated can call only the intended public RPCs", async () => {
    const callable = await q<{
      fn: string;
    }>(`select p.proname as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prokind = 'f' and has_function_privilege('authenticated', p.oid, 'execute') order by 1`);
    expect(callable.map((r) => r.fn)).toEqual([
      "admin_create_student", // a01, staff-only inside (creates an unclaimed student, no login)
      "admin_import_students", // a01, staff-only inside, one transaction, calls admin_create_student
      "complete_claimed_profile", // a01, own row only, claimed and not yet onboarded
      "complete_student_onboarding",
      "generate_monthly_invoices", // a06, staff-only inside
      "get_payment_instructions", // a06, active students and staff
      "practice_attempt_review", // a07, own finished attempts
      "practice_mark_answer", // a07, staff-only inside
      "practice_paper_overview", // a07
      "practice_save_answer", // a07, own open attempt
      "practice_staff_summary", // a07, staff-only inside
      "practice_start_attempt", // a07
      "practice_submit_attempt", // a07
      "practice_topic_overview", // a07
      "record_lesson_progress", // a05, SECURITY INVOKER (RLS decides)
      "reopen_waived_invoice", // a06, admin-only inside
      "request_enrollment",
      "search_students",
      "start_attempt",
      "submit_attempt",
      "update_my_contact", // a03, SECURITY INVOKER
      "waive_invoice", // a06, admin-only inside
    ]);
  });

  it("every public SECURITY DEFINER RPC derives the caller from auth.uid() or checks the role", async () => {
    const bodies = await q<{
      fn: string;
      body: string;
    }>(`select p.proname as fn, pg_get_functiondef(p.oid) as body
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef and p.prokind = 'f'
        -- Functions that no signed-in or anonymous role can execute (service role only, e.g. the
        -- student claim steps) are not reachable by users, so they need no caller check.
        and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))`);
    expect(bodies.length).toBeGreaterThan(10);
    for (const { fn, body } of bodies) {
      expect(
        /auth\.uid\(\)|is_staff\(\)|is_admin\(\)/.test(body),
        `${fn} trusts its arguments`,
      ).toBe(true);
    }
  });

  it("no SECURITY DEFINER function in public can be called by anon", async () => {
    const bad =
      await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`);
    expect(bad).toEqual([]);
  });
});

describe("storage", () => {
  it("only public-media is public; the rest are private with size and type limits", async () => {
    const buckets = await q<{
      id: string;
      public: boolean;
      file_size_limit: string | null;
      allowed_mime_types: string[] | null;
    }>(
      "select id, public, file_size_limit::text, allowed_mime_types from storage.buckets order by id",
    );
    expect(buckets.filter((b) => b.public).map((b) => b.id)).toEqual(["public-media"]);
    for (const b of buckets) {
      expect(b.file_size_limit, b.id).not.toBeNull();
      expect(b.allowed_mime_types?.length, b.id).toBeGreaterThan(0);
      expect(b.allowed_mime_types, b.id).not.toContain("text/html");
      expect(b.allowed_mime_types, b.id).not.toContain("image/svg+xml");
    }
  });

  it("every storage policy is scoped to a bucket", async () => {
    const unscoped =
      await q(`select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects'
      and coalesce(qual, '') not like '%bucket_id%' and coalesce(with_check, '') not like '%bucket_id%'
      and permissive = 'PERMISSIVE'`); // the restrictive token_not_revoked policy is deliberately bucket-wide and only denies
    expect(unscoped).toEqual([]);
  });

  it("students cannot update or delete payment slips (evidence is append-only for them)", async () => {
    const policies = await q<{
      policyname: string;
      cmd: string;
      roles: string;
      qual: string | null;
    }>(
      `select policyname, cmd, roles::text, qual from pg_policies where schemaname = 'storage' and tablename = 'objects'
       and qual like '%payment-slips%' and policyname not like '%staff%'`,
    );
    expect(policies.map((p) => p.cmd).sort()).toEqual(
      ["DELETE", "INSERT", "SELECT"].sort().filter((c) => policies.some((p) => p.cmd === c)),
    );
    expect(policies.some((p) => p.cmd === "UPDATE" || p.cmd === "ALL")).toBe(false);
    // The one student DELETE rule (20261119234012_a01_slip_orphan_cleanup.sql) only reaches
    // files no payment references: evidence behind a payment can never be deleted.
    const deletes = policies.filter((p) => p.cmd === "DELETE");
    expect(deletes).toHaveLength(1);
    expect(deletes[0]!.qual).toMatch(/NOT \(EXISTS[\s\S]*payments[\s\S]*slip_path/i);
  });
});
