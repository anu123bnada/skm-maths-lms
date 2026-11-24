import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { createDatabase, migrationFiles } from "./harness";

/** The 26 core entities. Supporting tables are listed separately below. */
const CORE_TABLES = [
  "profiles",
  "students",
  "guardians",
  "academic_years",
  "grades",
  "classes",
  "class_schedules",
  "enrollments",
  "units",
  "lessons",
  "lesson_resources",
  "lesson_progress",
  "live_sessions",
  "attendance",
  "fee_plans",
  "invoices",
  "payments",
  "assessments",
  "questions",
  "question_options",
  "assessment_attempts",
  "attempt_answers",
  "results",
  "announcements",
  "notifications",
  "testimonials",
];

const SUPPORTING_TABLES = [
  "venues",
  "student_notes",
  "question_answer_keys",
  "faqs",
  "gallery_items",
  "contact_messages",
  "site_settings",
  "audit_logs",
  "enrollment_events",
  // 22 Nov 2026 (Agent 01): claim invitations and the notification outbox (server-only)
  "student_claims",
  "notification_outbox",
  "guardian_notification_prefs",
  // guardian report access (server-only)
  "guardian_report_links",
  "guardian_sessions",
  // 24 Nov 2026 (Agent 01): import history, security events, teacher-editable notification settings
  "import_batches",
  "security_events",
  "notification_settings",
  // 24 Nov 2026: access tokens issued before a credential reset are refused (server-only)
  "credential_resets",
];

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
});

describe("migrations", () => {
  it("are timestamp-prefixed and uniquely ordered", () => {
    const files = migrationFiles();
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(file).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/);
    expect(new Set(files.map((f) => f.slice(0, 14))).size).toBe(files.length);
  });

  it("create exactly the documented tables", async () => {
    expect(CORE_TABLES).toHaveLength(26);
    const { rows } = await db.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' order by 1",
    );
    // Feature modules add their own prefixed tables (practice_*: tests/db/practice.test.ts; result_revisions: tests/db/paper-marks.test.ts).
    const base = rows
      .map((r) => r.tablename)
      .filter((name) => !name.startsWith("practice_") && !name.startsWith("result_"));
    expect(base).toEqual([...CORE_TABLES, ...SUPPORTING_TABLES].sort());
  });

  it("enable RLS on every public table", async () => {
    const { rows } = await db.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });

  it("give every public table at least one policy", async () => {
    const { rows } = await db.query<{ tablename: string }>(
      `select t.tablename from pg_tables t
       where t.schemaname = 'public'
         and not exists (select 1 from pg_policies p
                         where p.schemaname = 'public' and p.tablename = t.tablename)`,
    );
    expect(rows).toEqual([]);
  });

  it("index every foreign key", async () => {
    const { rows } = await db.query<{ conname: string }>(
      `select c.conrelid::regclass || '.' || c.conname as conname
       from pg_constraint c
       where c.contype = 'f' and c.connamespace = 'public'::regnamespace
         and not exists (
           select 1 from pg_index i
           where i.indrelid = c.conrelid
             and (i.indkey::smallint[])[0 : cardinality(c.conkey) - 1] @> c.conkey
         )`,
    );
    expect(rows.map((r) => r.conname)).toEqual([]);
  });

  it("pin search_path on every SECURITY DEFINER function", async () => {
    const { rows } = await db.query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private') and p.prosecdef
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
    );
    expect(rows).toEqual([]);
  });

  it("grant anon nothing beyond SELECT", async () => {
    const { rows } = await db.query<{ table_name: string; privilege_type: string }>(
      `select table_name, privilege_type from information_schema.role_table_grants
       where grantee = 'anon' and table_schema = 'public' and privilege_type <> 'SELECT'`,
    );
    expect(rows).toEqual([]);
  });

  it("seed grades 6 to 11", async () => {
    const { rows } = await db.query<{ level: number }>(
      "select level from public.grades order by 1",
    );
    expect(rows.map((r) => r.level)).toEqual([6, 7, 8, 9, 10, 11]);
  });
});
