import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/** Claim invitations and the notification outbox: server-only tables with column-level secrecy. */

let db: PGlite;
const ids = { staff: "", student: "", other: "", sid: "", gid: "" };
const hash = (c: string) => c.repeat(64).slice(0, 64);

beforeAll(async () => {
  db = await createDatabase();
  ids.staff = await createUser(db, "staff", "staff");
  ids.student = await createUser(db, "student");
  ids.other = await createUser(db, "other");
  const grade = (await db.query<{ id: string }>("select id from public.grades limit 1")).rows[0]!
    .id;
  const year = (await db.query<{ id: string }>("select id from public.academic_years limit 1"))
    .rows[0]!.id;
  const created = await asUser(
    db,
    ids.staff,
    async (tx) =>
      (
        await tx.query<{ admin_create_student: string }>(
          `select public.admin_create_student('TEST Claimee','K-1',$1,$2,null,null,'TEST Guardian','mother','0771110001',null,null,false)`,
          [grade, year],
        )
      ).rows[0]!.admin_create_student,
  );
  ids.sid = created;
  ids.gid = (
    await db.query<{ id: string }>("select id from public.guardians where student_id=$1", [ids.sid])
  ).rows[0]!.id;
});

describe("student_claims", () => {
  it("stores hashes only and is invisible to students, anonymous users and the token column", async () => {
    await db.query(
      `insert into public.student_claims (student_id, guardian_id, token_hash, expires_at)
       values ($1, $2, $3, now() + interval '7 days')`,
      [ids.sid, ids.gid, hash("a")],
    );
    // staff can see status columns...
    const status = await asUser(db, ids.staff, (tx) =>
      tx.query(
        "select id, student_id, verified_at, consumed_at, expires_at from public.student_claims",
      ),
    );
    expect(status.rows).toHaveLength(1);
    // ...but never the secrets
    expect(
      await errorOf(
        asUser(db, ids.staff, (tx) => tx.query("select token_hash from public.student_claims")),
      ),
    ).toMatch(/permission denied/);
    expect(
      await errorOf(
        asUser(db, ids.staff, (tx) => tx.query("select otp_hash from public.student_claims")),
      ),
    ).toMatch(/permission denied/);
    expect(
      await errorOf(asUser(db, ids.staff, (tx) => tx.query("select * from public.student_claims"))),
    ).toMatch(/permission denied/);
    // students and anonymous users see nothing
    expect(
      (await asUser(db, ids.student, (tx) => tx.query("select id from public.student_claims")))
        .rows,
    ).toHaveLength(0);
    expect(
      await errorOf(asUser(db, null, (tx) => tx.query("select id from public.student_claims"))),
    ).toMatch(/permission denied/);
    // nobody but the server can write
    for (const who of [ids.staff, ids.student]) {
      expect(
        await errorOf(
          asUser(db, who, (tx) => tx.query("update public.student_claims set revoked_at = now()")),
        ),
      ).toMatch(/permission denied/);
      expect(
        await errorOf(
          asUser(db, who, (tx) =>
            tx.query(
              "insert into public.student_claims (student_id, token_hash, expires_at) values ($1, $2, now() + interval '1 day')",
              [ids.sid, hash("b")],
            ),
          ),
        ),
      ).toMatch(/permission denied/);
    }
  });

  it("enforces a unique token hash and a real expiry", async () => {
    expect(
      await errorOf(
        db.query(
          "insert into public.student_claims (student_id, token_hash, expires_at) values ($1, $2, now() + interval '1 day')",
          [ids.sid, hash("a")],
        ),
      ),
    ).toMatch(/unique|duplicate/);
    expect(
      await errorOf(
        db.query(
          "insert into public.student_claims (student_id, token_hash, expires_at) values ($1, $2, now() - interval '1 day')",
          [ids.sid, hash("c")],
        ),
      ),
    ).toMatch(/check constraint/);
    expect(
      await errorOf(
        db.query(
          "insert into public.student_claims (student_id, token_hash, expires_at) values ($1, 'short', now() + interval '1 day')",
          [ids.sid],
        ),
      ),
    ).toMatch(/check constraint/);
  });
});

describe("notification_outbox", () => {
  const insert = (key: string, extra = "") =>
    db.query(
      `insert into public.notification_outbox (kind, student_id, guardian_id, channel, to_address, template, idempotency_key ${extra})
       values ('marks_published', $1, $2, 'sms', '0771110001', 'marks_published', $3)`,
      [ids.sid, ids.gid, key],
    );

  it("rejects a duplicate idempotency key, so one event is never queued twice", async () => {
    await insert("marks_published:r1:g1:sms");
    expect(await errorOf(insert("marks_published:r1:g1:sms"))).toMatch(/unique|duplicate/);
    await insert("marks_published:r1:g1:whatsapp");
  });

  it("defaults to queued and only staff can read it", async () => {
    const rows = await asUser(db, ids.staff, (tx) =>
      tx.query<{ status: string }>("select status from public.notification_outbox"),
    );
    expect(rows.rows.every((r) => r.status === "queued")).toBe(true);
    expect(
      (await asUser(db, ids.student, (tx) => tx.query("select id from public.notification_outbox")))
        .rows,
    ).toHaveLength(0);
    expect(
      await errorOf(
        asUser(db, null, (tx) => tx.query("select id from public.notification_outbox")),
      ),
    ).toMatch(/permission denied/);
    expect(
      await errorOf(
        asUser(db, ids.staff, (tx) =>
          tx.query("update public.notification_outbox set status = 'sent'"),
        ),
      ),
    ).toMatch(/permission denied/);
  });
});

describe("guardian_notification_prefs", () => {
  it("is consent-by-record: no row means no consent, staff read, nobody writes through the API", async () => {
    expect((await db.query("select 1 from public.guardian_notification_prefs")).rows).toHaveLength(
      0,
    );
    await db.query(
      "insert into public.guardian_notification_prefs (guardian_id, channel, consented, consented_at) values ($1, 'sms', true, now())",
      [ids.gid],
    );
    expect(
      (
        await asUser(db, ids.staff, (tx) =>
          tx.query("select 1 from public.guardian_notification_prefs"),
        )
      ).rows,
    ).toHaveLength(1);
    expect(
      (
        await asUser(db, ids.student, (tx) =>
          tx.query("select 1 from public.guardian_notification_prefs"),
        )
      ).rows,
    ).toHaveLength(0);
    expect(
      await errorOf(
        asUser(db, ids.staff, (tx) =>
          tx.query("update public.guardian_notification_prefs set consented = false"),
        ),
      ),
    ).toMatch(/permission denied/);
  });
});
