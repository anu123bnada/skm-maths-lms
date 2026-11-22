import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/** Guardian report links and sessions: server-only, secrets never readable through the API. */

let db: PGlite;
const ids = { staff: "", student: "", sid: "", gid: "", link: "" };
const hash = (c: string) => c.repeat(64).slice(0, 64);

beforeAll(async () => {
  db = await createDatabase();
  ids.staff = await createUser(db, "staff", "staff");
  ids.student = await createUser(db, "student");
  const grade = (await db.query<{ id: string }>("select id from public.grades limit 1")).rows[0]!
    .id;
  const year = (await db.query<{ id: string }>("select id from public.academic_years limit 1"))
    .rows[0]!.id;
  ids.sid = await asUser(
    db,
    ids.staff,
    async (tx) =>
      (
        await tx.query<{ admin_create_student: string }>(
          `select public.admin_create_student('TEST Reported','R-1',$1,$2,null,null,'TEST Guardian','mother','0771110009',null,null,false)`,
          [grade, year],
        )
      ).rows[0]!.admin_create_student,
  );
  ids.gid = (
    await db.query<{ id: string }>("select id from public.guardians where student_id=$1", [ids.sid])
  ).rows[0]!.id;
  ids.link = (
    await db.query<{ id: string }>(
      `insert into public.guardian_report_links (student_id, guardian_id, token_hash, expires_at)
       values ($1, $2, $3, now() + interval '14 days') returning id`,
      [ids.sid, ids.gid, hash("a")],
    )
  ).rows[0]!.id;
});

describe("guardian_report_links", () => {
  it("lets staff read status columns but never the token or the code", async () => {
    const ok = await asUser(db, ids.staff, (tx) =>
      tx.query(
        "select id, student_id, guardian_id, expires_at, revoked_at from public.guardian_report_links",
      ),
    );
    expect(ok.rows).toHaveLength(1);
    for (const col of ["token_hash", "otp_hash", "otp_attempts", "*"]) {
      expect(
        await errorOf(
          asUser(db, ids.staff, (tx) =>
            tx.query(`select ${col} from public.guardian_report_links`),
          ),
        ),
      ).toMatch(/permission denied/);
    }
  });

  it("hides links from students and anonymous users and blocks every API write", async () => {
    expect(
      (
        await asUser(db, ids.student, (tx) =>
          tx.query("select id from public.guardian_report_links"),
        )
      ).rows,
    ).toHaveLength(0);
    expect(
      await errorOf(
        asUser(db, null, (tx) => tx.query("select id from public.guardian_report_links")),
      ),
    ).toMatch(/permission denied/);
    for (const who of [ids.staff, ids.student]) {
      expect(
        await errorOf(
          asUser(db, who, (tx) =>
            tx.query("update public.guardian_report_links set revoked_at = now()"),
          ),
        ),
      ).toMatch(/permission denied/);
      expect(
        await errorOf(
          asUser(db, who, (tx) =>
            tx.query(
              "insert into public.guardian_report_links (student_id, guardian_id, token_hash, expires_at) values ($1,$2,$3, now() + interval '1 day')",
              [ids.sid, ids.gid, hash("b")],
            ),
          ),
        ),
      ).toMatch(/permission denied/);
    }
  });

  it("requires a unique 64-character hash and a future expiry", async () => {
    const insert = (h: string, exp: string) =>
      db.query(
        `insert into public.guardian_report_links (student_id, guardian_id, token_hash, expires_at) values ($1,$2,$3, now() + interval '${exp}')`,
        [ids.sid, ids.gid, h],
      );
    expect(await errorOf(insert(hash("a"), "1 day"))).toMatch(/unique|duplicate/);
    expect(await errorOf(insert("short", "1 day"))).toMatch(/check constraint/);
    expect(await errorOf(insert(hash("c"), "-1 day"))).toMatch(/check constraint/);
  });
});

describe("guardian_sessions", () => {
  it("is not reachable through the API at all and follows the link", async () => {
    await db.query(
      `insert into public.guardian_sessions (link_id, student_id, guardian_id, token_hash, expires_at)
       values ($1,$2,$3,$4, now() + interval '2 hours')`,
      [ids.link, ids.sid, ids.gid, hash("d")],
    );
    for (const who of [ids.staff, ids.student]) {
      expect(
        await errorOf(asUser(db, who, (tx) => tx.query("select id from public.guardian_sessions"))),
      ).toMatch(/permission denied/);
    }
    expect(
      await errorOf(asUser(db, null, (tx) => tx.query("select id from public.guardian_sessions"))),
    ).toMatch(/permission denied/);
    expect(
      await errorOf(
        asUser(db, ids.staff, (tx) => tx.query("delete from public.guardian_sessions")),
      ),
    ).toMatch(/permission denied/);
    // deleting the link removes its sessions (revocation is immediate)
    await db.query("delete from public.guardian_report_links where id = $1", [ids.link]);
    expect((await db.query("select 1 from public.guardian_sessions")).rows).toHaveLength(0);
  });
});
