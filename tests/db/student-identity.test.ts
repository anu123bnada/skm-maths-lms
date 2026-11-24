import { readFileSync } from "node:fs";

import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/**
 * Canonical student identity: staff create a student with no login; the same uuid later gains a
 * login (claim). Exercised as the real database roles. See
 * supabase/migrations/20261122014700_a01_student_identity.sql.
 */

let db: PGlite;
const ids = { admin: "", staff: "", kasun: "", year: "", grade10: "", grade7: "", klass: "" };

const create = (
  userId: string | null,
  o: Partial<{
    name: string;
    admission: string | null;
    grade: string;
    phone: string;
    confirm: boolean;
  }> = {},
) =>
  asUser(db, userId, async (tx) => {
    const { rows } = await tx.query<{ admin_create_student: string }>(
      `select public.admin_create_student($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        o.name ?? "TEST Nadee Silva",
        o.admission === undefined ? "T-0001" : o.admission,
        o.grade ?? ids.grade10,
        ids.year,
        "Test College",
        null,
        "TEST Guardian",
        "mother",
        o.phone ?? "0771110001",
        "0771110002",
        null,
        o.confirm ?? false,
      ],
    );
    return rows[0]!.admin_create_student;
  });

const claimFn = (fn: string, studentId: string) => db.query(`select public.${fn}($1)`, [studentId]);

beforeAll(async () => {
  db = await createDatabase();
  ids.admin = await createUser(db, "admin", "admin");
  ids.staff = await createUser(db, "staff", "staff");
  ids.kasun = await createUser(db, "kasun"); // an ordinary signed-in student with a login
  ids.year = (
    await db.query<{ id: string }>("select id from public.academic_years limit 1")
  ).rows[0]!.id;
  const grades = await db.query<{ id: string; level: number }>(
    "select id, level from public.grades",
  );
  ids.grade10 = grades.rows.find((g) => g.level === 10)!.id;
  ids.grade7 = grades.rows.find((g) => g.level === 7)!.id;
  ids.klass = (
    await db.query<{ id: string }>(
      `insert into public.classes (academic_year_id, grade_id, slug, title_en, title_si, mode, status)
       values ($1, $2, 'g10-id', 'Grade 10', '10 ශ්‍රේණිය', 'online', 'published') returning id`,
      [ids.year, ids.grade10],
    )
  ).rows[0]!.id;
});

describe("creating a student without a login", () => {
  let studentId = "";

  it("lets staff create a student with a permanent id and no auth user", async () => {
    studentId = await create(ids.staff);
    expect(studentId).toMatch(/^[0-9a-f-]{36}$/);

    const { rows } = await db.query<Record<string, unknown>>(
      `select s.claim_status, s.status, s.admission_no, p.full_name,
              exists (select 1 from auth.users u where u.id = s.id) as has_login,
              (select count(*)::int from public.guardians g where g.student_id = s.id) as guardians
       from public.students s join public.profiles p on p.id = s.id where s.id = $1`,
      [studentId],
    );
    expect(rows[0]).toMatchObject({
      claim_status: "unclaimed",
      status: "active",
      admission_no: "T-0001",
      full_name: "TEST Nadee Silva",
      has_login: false,
      guardians: 1,
    });
  });

  it("refuses everyone who is not staff", async () => {
    expect(await errorOf(create(ids.kasun, { admission: "T-0002" }))).toMatch(/only staff/);
    expect(await errorOf(create(null, { admission: "T-0003" }))).toMatch(/permission denied/);
  });

  it("detects a duplicate admission number and a likely duplicate child", async () => {
    expect(await errorOf(create(ids.staff, { name: "Someone Else" }))).toMatch(
      /duplicate_admission_no/,
    );
    // Same name (different case), same guardian phone, same grade: refused until staff confirm.
    expect(
      await errorOf(create(ids.staff, { name: "test nadee silva", admission: "T-0004" })),
    ).toMatch(/possible_duplicate/);
    const confirmed = await create(ids.staff, {
      name: "test nadee silva",
      admission: "T-0004",
      confirm: true,
    });
    expect(confirmed).not.toBe(studentId);
    // A different grade is not a duplicate.
    await create(ids.staff, { admission: "T-0005", grade: ids.grade7 });
  });

  it("validates required fields", async () => {
    expect(await errorOf(create(ids.staff, { admission: "T-0006", phone: " " }))).toMatch(
      /guardian phone/,
    );
    expect(await errorOf(create(ids.staff, { name: " ", admission: "T-0007" }))).toMatch(/names/);
  });

  it("cannot leave a profile without a login unless it is an unclaimed student", async () => {
    const message = await errorOf(
      db.query("insert into public.profiles (id, full_name) values (gen_random_uuid(), 'Orphan')"),
    );
    expect(message).toMatch(/no login/);
    // A staff profile without a login is refused too.
    expect(
      await errorOf(
        db.query(
          "insert into public.profiles (id, role, full_name) values (gen_random_uuid(), 'admin', 'Ghost')",
        ),
      ),
    ).toMatch(/no login/);
  });

  it("keeps an unclaimed student invisible to other students", async () => {
    await db.query(
      `insert into public.results (student_id, class_id, exam_kind, title, exam_date, marks, max_marks, is_published)
       values ($1, $2, 'monthly_paper', 'Weekly paper 1', '2026-11-10', 18, 20, true)`,
      [studentId, ids.klass],
    );
    const seen = await asUser(db, ids.kasun, async (tx) => ({
      students: (await tx.query("select id from public.students where id = $1", [studentId])).rows,
      guardians: (
        await tx.query("select id from public.guardians where student_id = $1", [studentId])
      ).rows,
      results: (await tx.query("select id from public.results where student_id = $1", [studentId]))
        .rows,
    }));
    expect(seen).toEqual({ students: [], guardians: [], results: [] });
  });
});

describe("claiming keeps the same student", () => {
  let studentId = "";

  it("walks unclaimed -> claim_pending -> claimed with the SAME id and keeps all history", async () => {
    studentId = await create(ids.staff, {
      name: "TEST Claim Child",
      admission: "C-0001",
      phone: "0772220001",
    });
    await db.query(
      `insert into public.results (student_id, class_id, exam_kind, title, exam_date, marks, max_marks, is_published)
       values ($1, $2, 'monthly_paper', 'Daily paper 1', '2026-11-12', 15, 20, true)`,
      [studentId, ids.klass],
    );
    await db.query(
      `insert into public.enrollments (student_id, class_id, status) values ($1, $2, 'active')`,
      [studentId, ids.klass],
    );

    await claimFn("begin_student_claim", studentId);
    expect(
      (
        await db.query<{ claim_status: string }>(
          "select claim_status from public.students where id=$1",
          [studentId],
        )
      ).rows[0]!.claim_status,
    ).toBe("claim_pending");

    // Cannot complete before a login with this id exists.
    expect(await errorOf(claimFn("complete_student_claim", studentId))).toMatch(/no login/);

    // The application now creates the login with the pre-assigned id (Auth Admin API accepts it).
    await db.query(
      "insert into auth.users (id, email, raw_user_meta_data) values ($1, 'claimed.child@example.test', '{}')",
      [studentId],
    );
    // The new-user trigger must keep the existing profile, not replace or duplicate it.
    expect(
      (
        await db.query<{ n: number; name: string }>(
          "select count(*)::int as n, max(full_name) as name from public.profiles where id=$1",
          [studentId],
        )
      ).rows[0],
    ).toEqual({ n: 1, name: "TEST Claim Child" });

    await claimFn("complete_student_claim", studentId);
    const after = (
      await db.query<{ claim_status: string; claimed_at: string | null }>(
        "select claim_status, claimed_at from public.students where id=$1",
        [studentId],
      )
    ).rows[0]!;
    expect(after.claim_status).toBe("claimed");
    expect(after.claimed_at).not.toBeNull();

    // As the signed-in student, the old marks and enrolment are there.
    const mine = await asUser(db, studentId, async (tx) => ({
      results: (
        await tx.query<{ title: string }>("select title from public.results where is_published")
      ).rows.map((r) => r.title),
      enrolments: (await tx.query("select id from public.enrollments")).rows.length,
    }));
    expect(mine).toEqual({ results: ["Daily paper 1"], enrolments: 1 });

    // No duplicate student for this child.
    expect(
      (
        await db.query<{ n: number }>(
          "select count(*)::int as n from public.students s join public.profiles p on p.id=s.id where p.full_name='TEST Claim Child'",
        )
      ).rows[0]!.n,
    ).toBe(1);
  });

  it("refuses a second or concurrent claim and an unauthorised caller", async () => {
    expect(await errorOf(claimFn("begin_student_claim", studentId))).toMatch(/claim_not_available/);
    const other = await create(ids.staff, {
      name: "TEST Second Child",
      admission: "C-0002",
      phone: "0772220002",
    });
    await claimFn("begin_student_claim", other);
    // The same claim started again (a duplicate attempt) is refused while one is pending.
    expect(await errorOf(claimFn("begin_student_claim", other))).toMatch(/claim_not_available/);
    // An expired or abandoned attempt returns to unclaimed and can be retried.
    await claimFn("cancel_student_claim", other);
    await claimFn("begin_student_claim", other);

    for (const caller of [ids.admin, ids.staff, ids.kasun]) {
      expect(
        await errorOf(
          asUser(db, caller, (tx) => tx.query("select public.begin_student_claim($1)", [other])),
        ),
      ).toMatch(/permission denied/);
      expect(
        await errorOf(
          asUser(db, caller, (tx) => tx.query("select public.complete_student_claim($1)", [other])),
        ),
      ).toMatch(/permission denied/);
    }
  });

  it("cannot be marked claimed by editing the row, even by an admin", async () => {
    const id = await create(ids.staff, {
      name: "TEST Direct Edit",
      admission: "C-0003",
      phone: "0772220003",
    });
    for (const caller of [ids.admin, ids.staff]) {
      expect(
        await errorOf(
          asUser(db, caller, (tx) =>
            tx.query("update public.students set claim_status = 'claimed' where id = $1", [id]),
          ),
        ),
      ).toMatch(/cannot be changed directly|no login/);
    }
    expect(
      (
        await db.query<{ claim_status: string }>(
          "select claim_status from public.students where id=$1",
          [id],
        )
      ).rows[0]!.claim_status,
    ).toBe("unclaimed");
  });

  it("deleting a login still deletes its profile and student (old cascade behaviour)", async () => {
    const victim = await createUser(db, "victim");
    await db.query("insert into public.students (id, grade_id) values ($1, $2)", [
      victim,
      ids.grade10,
    ]);
    await db.query("delete from auth.users where id = $1", [victim]);
    expect(
      (await db.query("select 1 from public.profiles where id=$1", [victim])).rows,
    ).toHaveLength(0);
    expect(
      (await db.query("select 1 from public.students where id=$1", [victim])).rows,
    ).toHaveLength(0);
  });
});

describe("existing students are untouched", () => {
  it("a normally created student with a login is claimed by default", async () => {
    const user = await createUser(db, "existing");
    await db.query("insert into public.students (id, grade_id) values ($1, $2)", [
      user,
      ids.grade10,
    ]);
    const { rows } = await db.query<{ claim_status: string }>(
      "select claim_status from public.students where id=$1",
      [user],
    );
    expect(rows[0]!.claim_status).toBe("claimed");
  });
});

describe("rollback script", () => {
  const down = readFileSync(
    "supabase/rollbacks/20261122014700_a01_student_identity.down.sql",
    "utf8",
  );

  it("refuses while unclaimed students exist", async () => {
    expect(await errorOf(db.exec(down))).toMatch(/rollback refused/);
  });

  it("restores the old shape on a database with only claimed students", async () => {
    await db.close(); // free memory: only one database is alive at a time
    const clean = await createDatabase({ seed: true });
    const user = await createUser(clean, "plain");
    const g = (await clean.query<{ id: string }>("select id from public.grades limit 1")).rows[0]!
      .id;
    await clean.query("insert into public.students (id, grade_id) values ($1, $2)", [user, g]);
    await clean.exec(down);
    const fk = await clean.query("select 1 from pg_constraint where conname = 'profiles_id_fkey'");
    expect(fk.rows).toHaveLength(1);
    const col = await clean.query(
      "select 1 from information_schema.columns where table_name='students' and column_name='claim_status'",
    );
    expect(col.rows).toHaveLength(0);
    // The old rule is back: no profile without a login.
    expect(
      await errorOf(
        clean.query("insert into public.profiles (id, full_name) values (gen_random_uuid(), 'x')"),
      ),
    ).toMatch(/foreign key/);
    await clean.close();
  });
});

describe("full rollback chain", () => {
  it("rolls back all ten migrations in reverse order on a database with only claimed students", async () => {
    const dir = "supabase/rollbacks/";
    const files = [
      "20261124110000_a01_token_revocation.down.sql",
      "20261124101000_a01_claimed_profile.down.sql",
      "20261124100000_a01_result_feedback.down.sql",
      "20261124092000_a01_notification_worker.down.sql",
      "20261124091000_a01_session_security.down.sql",
      "20261124090000_a01_import_history.down.sql",
      "20261122120000_a01_guardian_reports.down.sql",
      "20261122090000_a01_claims_notifications.down.sql",
      "20261122014700_a01_student_identity.down.sql",
      "20261122013900_a01_paper_marks.down.sql",
    ];
    const clean = await createDatabase({ seed: true });
    for (const file of files) await clean.exec(readFileSync(dir + file, "utf8"));
    const tables = await clean.query<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema='public' and table_name in ('student_claims','notification_outbox','guardian_notification_prefs','result_revisions','guardian_report_links','guardian_sessions')",
    );
    expect(tables.rows).toHaveLength(0);
    const cols = await clean.query(
      "select 1 from information_schema.columns where table_schema='public' and ((table_name='results' and column_name in ('mark_status','assessment_type','pass_marks')) or (table_name='students' and column_name='claim_status'))",
    );
    expect(cols.rows).toHaveLength(0);
    expect(
      (await clean.query("select 1 from pg_constraint where conname = 'profiles_id_fkey'")).rows,
    ).toHaveLength(1);
    await clean.close();
  });
});
