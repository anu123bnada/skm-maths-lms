import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/** Import history, transactional student import, notification worker claim, settings, session revocation. */

let db: PGlite;
const ids = { admin: "", staff: "", student: "", grade: "", year: "" };
const row = (name: string, phone: string, adm: string | null) => ({
  full_name: name,
  admission_no: adm,
  grade_id: "",
  school: null,
  student_phone: null,
  guardian_name: "TEST Guardian",
  guardian_relationship: "mother",
  guardian_phone: phone,
  guardian_whatsapp: null,
  guardian_email: null,
});

beforeAll(async () => {
  db = await createDatabase();
  ids.admin = await createUser(db, "admin", "admin");
  ids.staff = await createUser(db, "staff", "staff");
  ids.student = await createUser(db, "student");
  ids.grade = (await db.query<{ id: string }>("select id from public.grades limit 1")).rows[0]!.id;
  ids.year = (
    await db.query<{ id: string }>("select id from public.academic_years limit 1")
  ).rows[0]!.id;
});

const importRows = (user: string, rows: unknown[]) =>
  asUser(db, user, (tx) =>
    tx.query("select public.admin_import_students($1::jsonb, $2) as ids", [
      JSON.stringify(rows),
      ids.year,
    ]),
  );

const insertBatch = (by: string, createdBy: string) =>
  asUser(db, by, (tx) =>
    tx.query(
      `insert into public.import_batches (kind, source_format, file_name, rows_read, rows_applied, created_by)
       values ('students', 'xlsx', 'a.xlsx', 2, 2, $1)`,
      [createdBy],
    ),
  );

describe("admin_import_students", () => {
  it("creates every row in one transaction", async () => {
    const rows = [
      { ...row("TEST Imp One", "0771000001", "IMP-1"), grade_id: ids.grade },
      { ...row("TEST Imp Two", "0771000002", "IMP-2"), grade_id: ids.grade },
    ];
    const result = await importRows(ids.staff, rows);
    expect((result.rows[0] as { ids: string[] }).ids).toHaveLength(2);
  });

  it("creates nothing when one row fails, and names the row", async () => {
    const count = async () =>
      (await db.query<{ n: number }>("select count(*)::int n from public.students")).rows[0]!.n;
    const before = await count();
    const rows = [
      { ...row("TEST Imp Three", "0771000003", "IMP-3"), grade_id: ids.grade },
      { ...row("TEST Imp Dup", "0771000004", "IMP-1"), grade_id: ids.grade }, // duplicate admission
    ];
    expect(await errorOf(importRows(ids.staff, rows))).toMatch(/row 2/);
    expect(await count()).toBe(before);
  });

  it("is refused for students and for empty input", async () => {
    const one = [{ ...row("TEST Imp X", "0771000009", null), grade_id: ids.grade }];
    expect(await errorOf(importRows(ids.student, one))).toMatch(/only staff/);
    expect(await errorOf(importRows(ids.staff, []))).toMatch(/between 1 and 1000/);
  });
});

describe("import_batches", () => {
  it("staff record their own batches; students see nothing and cannot write", async () => {
    await insertBatch(ids.staff, ids.staff);
    expect(await errorOf(insertBatch(ids.staff, ids.admin))).toMatch(/row-level security/);
    const seen = await asUser(db, ids.student, (tx) =>
      tx.query("select * from public.import_batches"),
    );
    expect(seen.rows).toHaveLength(0);
    expect(await errorOf(insertBatch(ids.student, ids.student))).toMatch(
      /permission denied|row-level security/,
    );
  });
});

describe("notification worker claim", () => {
  const insert = (key: string, column?: string, value?: string) =>
    db.query<{ id: string }>(
      `insert into public.notification_outbox (kind, channel, to_address, template, idempotency_key${column ? ", " + column : ""})
       values ('test', 'sms', '0771234567', 't', $1${value ? ", " + value : ""}) returning id`,
      [key],
    );
  const asService = async <T>(fn: () => Promise<T>) => {
    await db.exec("set role service_role");
    try {
      return await fn();
    } finally {
      await db.exec("reset role");
    }
  };
  const claim = () => asService(() => db.query("select * from public.claim_due_notifications(10)"));
  const keysOf = (rows: unknown[]) =>
    (rows as { idempotency_key: string }[]).map((r) => r.idempotency_key);

  it("claims due rows once, expires stale ones and flags interrupted sends", async () => {
    await insert("worker-due-1");
    await insert("worker-future-1", "next_attempt_at", "now() + interval '1 hour'");
    await insert("worker-expired-1", "expires_at", "now() - interval '1 minute'");
    const stuck = (await insert("worker-stuck-1")).rows[0]!;
    await db.query(
      "update public.notification_outbox set status = 'sending', locked_until = now() - interval '1 minute' where id = $1",
      [stuck.id],
    );

    const first = keysOf((await claim()).rows);
    expect(first).toContain("worker-due-1");
    expect(first).not.toContain("worker-future-1");
    expect(first).not.toContain("worker-expired-1");
    expect(keysOf((await claim()).rows)).not.toContain("worker-due-1");

    const states = await db.query<{ idempotency_key: string; status: string }>(
      "select idempotency_key, status::text from public.notification_outbox where idempotency_key like 'worker-%'",
    );
    const by = Object.fromEntries(states.rows.map((r) => [r.idempotency_key, r.status]));
    expect(by["worker-expired-1"]).toBe("expired");
    expect(by["worker-stuck-1"]).toBe("unconfirmed");
    expect(by["worker-due-1"]).toBe("sending");
  });

  it("is not callable by staff", async () => {
    expect(
      await errorOf(
        asUser(db, ids.staff, (tx) => tx.query("select * from public.claim_due_notifications(5)")),
      ),
    ).toMatch(/permission denied/);
  });
});

describe("notification_settings", () => {
  it("staff read, only admins update, edits are audited", async () => {
    const read = await asUser(db, ids.staff, (tx) =>
      tx.query("select * from public.notification_settings"),
    );
    expect(read.rows).toHaveLength(1);
    const staffUpdate = await asUser(db, ids.staff, (tx) =>
      tx.query("update public.notification_settings set sms_enabled = false returning id"),
    );
    expect(staffUpdate.rows).toHaveLength(0);
    const adminUpdate = await asUser(db, ids.admin, (tx) =>
      tx.query(
        "update public.notification_settings set whatsapp_enabled = false, updated_by = $1 returning id",
        [ids.admin],
      ),
    );
    expect(adminUpdate.rows).toHaveLength(1);
    const audit = await db.query(
      "select 1 from public.audit_logs where table_name = 'notification_settings'",
    );
    expect(audit.rows.length).toBeGreaterThan(0);
    expect(
      await errorOf(
        asUser(db, ids.admin, (tx) =>
          tx.query("update public.notification_settings set default_language = 'fr'"),
        ),
      ),
    ).toMatch(/check constraint/);
  });
});

describe("revoke_user_sessions", () => {
  it("deletes the user's sessions for the service role only and records an event", async () => {
    const other = await createUser(db, "other");
    await db.query("insert into auth.sessions (user_id) values ($1), ($1), ($2)", [
      ids.student,
      other,
    ]);
    expect(
      await errorOf(
        asUser(db, ids.admin, (tx) =>
          tx.query("select public.revoke_user_sessions($1)", [ids.student]),
        ),
      ),
    ).toMatch(/permission denied/);
    await db.exec("set role service_role");
    const result = await db.query<{ n: number }>("select public.revoke_user_sessions($1) as n", [
      ids.student,
    ]);
    await db.exec("reset role");
    expect(result.rows[0]!.n).toBe(2);
    const left = await db.query<{ n: number }>("select count(*)::int n from auth.sessions");
    expect(left.rows[0]!.n).toBe(1);
    const events = await db.query("select 1 from public.security_events where user_id = $1", [
      ids.student,
    ]);
    expect(events.rows).toHaveLength(1);
  });
});
