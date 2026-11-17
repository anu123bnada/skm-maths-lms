import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/**
 * Onboarding, enrolment requests, review, expiry, history, search and audit,
 * exercised as the real database roles. Mirrors what the student and admin
 * screens send.
 */

let db: PGlite;
const ids = {
  admin: "",
  staff: "",
  amara: "", // onboards in the tests
  kasun: "", // second student, for isolation checks
  year: "",
  grade7: "",
  grade10: "",
  published: "",
  draft: "",
};

function onboard(tx: Transaction, overrides: Record<string, unknown> = {}) {
  const args = {
    full_name: "Amara Perera",
    phone: "0771234567",
    whatsapp: "",
    grade_id: ids.grade10,
    year_id: ids.year,
    school: "Test College",
    district: "Gampaha",
    guardian_name: "Nimal Perera",
    relationship: "father",
    guardian_phone: "0712345678",
    guardian_email: "",
    version: "2026-11-17",
    privacy: true,
    consent: true,
    ...overrides,
  };
  return tx.query(
    `select * from public.complete_student_onboarding($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      args.full_name,
      args.phone,
      args.whatsapp,
      args.grade_id,
      args.year_id,
      args.school,
      args.district,
      args.guardian_name,
      args.relationship,
      args.guardian_phone,
      args.guardian_email,
      args.version,
      args.privacy,
      args.consent,
    ],
  );
}

const requestAs = (uid: string, classId: string, note: string | null = null) =>
  asUser(db, uid, (tx) =>
    tx.query<{ id: string; status: string }>("select * from public.request_enrollment($1, $2)", [
      classId,
      note,
    ]),
  );

beforeAll(async () => {
  db = await createDatabase();
  ids.admin = await createUser(db, "admin", "admin");
  ids.staff = await createUser(db, "staff", "staff");
  ids.amara = await createUser(db, "amara");
  ids.kasun = await createUser(db, "kasun");
  ids.year = (
    await db.query<{ id: string }>("select id from public.academic_years limit 1")
  ).rows[0]!.id;
  const grades = await db.query<{ id: string; level: number }>(
    "select id, level from public.grades",
  );
  ids.grade7 = grades.rows.find((g) => g.level === 7)!.id;
  ids.grade10 = grades.rows.find((g) => g.level === 10)!.id;

  const insertClass = async (slug: string, status: string) =>
    (
      await db.query<{ id: string }>(
        `insert into public.classes (academic_year_id, grade_id, slug, title_en, title_si, mode, status)
         values ($1, $2, $3, 'Grade 10 Online', '10 ශ්‍රේණිය', 'online', $4) returning id`,
        [ids.year, ids.grade10, slug, status],
      )
    ).rows[0]!.id;
  ids.published = await insertClass("g10-online", "published");
  ids.draft = await insertClass("g10-draft", "draft");
});

describe("onboarding", () => {
  it("rejects missing consent, staff accounts and bad references", async () => {
    expect(await errorOf(asUser(db, ids.amara, (tx) => onboard(tx, { consent: false })))).toMatch(
      /consent/,
    );
    expect(await errorOf(asUser(db, ids.amara, (tx) => onboard(tx, { privacy: false })))).toMatch(
      /consent/,
    );
    expect(
      await errorOf(asUser(db, ids.amara, (tx) => onboard(tx, { guardian_name: " " }))),
    ).toMatch(/names are required/);
    expect(await errorOf(asUser(db, ids.staff, (tx) => onboard(tx)))).toMatch(
      /only student accounts/,
    );
    expect(await errorOf(asUser(db, ids.amara, (tx) => onboard(tx, { phone: "abc" })))).toMatch(
      /check constraint/,
    );
    expect(
      await errorOf(
        asUser(db, ids.amara, (tx) =>
          onboard(tx, { grade_id: "00000000-0000-4000-8000-000000000000" }),
        ),
      ),
    ).toMatch(/foreign key/);
    expect(await errorOf(asUser(db, null, (tx) => onboard(tx)))).toMatch(/permission denied/);
  });

  it("saves profile, student and guardian together, as pending", async () => {
    await asUser(db, ids.amara, (tx) => onboard(tx));
    const { rows } = await db.query<Record<string, unknown>>(
      `select p.full_name, p.phone, s.status, s.district, s.privacy_version,
              s.privacy_accepted_at is not null as privacy, s.guardian_consent_at is not null as consent,
              (select count(*)::int from public.guardians g where g.student_id = s.id and g.is_primary) as guardians
       from public.students s join public.profiles p on p.id = s.id where s.id = $1`,
      [ids.amara],
    );
    expect(rows[0]).toEqual({
      full_name: "Amara Perera",
      phone: "0771234567",
      status: "pending",
      district: "Gampaha",
      privacy_version: "2026-11-17",
      privacy: true,
      consent: true,
      guardians: 1,
    });
  });

  it("cannot be completed twice", async () => {
    expect(await errorOf(asUser(db, ids.amara, (tx) => onboard(tx)))).toMatch(/already completed/);
  });

  it("leaves grade, batch and consent to staff afterwards, but allows contact edits", async () => {
    for (const sql of [
      "update public.students set grade_id = (select id from public.grades where level = 11) where id = $1",
      "update public.students set academic_year_id = null where id = $1",
      "update public.students set guardian_consent_at = null where id = $1",
      "update public.profiles set email = 'new@example.test' where id = $1",
    ]) {
      expect(await errorOf(asUser(db, ids.amara, (tx) => tx.query(sql, [ids.amara]))), sql).toMatch(
        /cannot be changed/,
      );
    }
    const rows = await asUser(
      db,
      ids.amara,
      async (tx) =>
        (
          await tx.query(
            "update public.students set school = 'New School' where id = $1 returning school",
            [ids.amara],
          )
        ).rows,
    );
    expect(rows).toEqual([{ school: "New School" }]);
  });

  it("copies the sign-in email into the profile", async () => {
    const { rows } = await db.query("select email from public.profiles where id = $1", [ids.amara]);
    expect(rows).toEqual([{ email: "amara@example.test" }]);
  });

  it("keeps students out of each other's records", async () => {
    await asUser(db, ids.kasun, (tx) =>
      onboard(tx, {
        full_name: "Kasun Silva",
        phone: "0779876543",
        grade_id: ids.grade7,
        guardian_name: "Sunil Silva",
      }),
    );
    const seen = await asUser(db, ids.kasun, async (tx) => ({
      students: (await tx.query("select id from public.students")).rows.length,
      guardians: (await tx.query("select full_name from public.guardians")).rows,
      profiles: (await tx.query("select id from public.profiles")).rows.length,
    }));
    expect(seen).toEqual({ students: 1, guardians: [{ full_name: "Sunil Silva" }], profiles: 1 });
  });
});

describe("enrolment requests", () => {
  it("cannot be inserted directly, only through request_enrollment()", async () => {
    const error = await errorOf(
      asUser(db, ids.amara, (tx) =>
        tx.query(
          "insert into public.enrollments (student_id, class_id, status) values ($1, $2, 'active')",
          [ids.amara, ids.published],
        ),
      ),
    );
    expect(error).toMatch(/row-level security/);
  });

  it("are refused for unpublished classes and unregistered users", async () => {
    expect(await errorOf(requestAs(ids.amara, ids.draft))).toMatch(/class not available/);
    const newcomer = await createUser(db, "newcomer");
    expect(await errorOf(requestAs(newcomer, ids.published))).toMatch(
      /complete registration first/,
    );
  });

  it("start as pending, and cannot be duplicated", async () => {
    const created = await requestAs(ids.amara, ids.published, "Online please");
    expect(created.rows[0]?.status).toBe("pending");
    expect(await errorOf(requestAs(ids.amara, ids.published))).toMatch(/already requested/);
  });

  it("cannot be approved or edited by the student", async () => {
    const approve = await errorOf(
      asUser(db, ids.amara, (tx) =>
        tx.query("update public.enrollments set status = 'active' where student_id = $1", [
          ids.amara,
        ]),
      ),
    );
    expect(approve).toMatch(/row-level security/);

    const expiry = await errorOf(
      asUser(db, ids.amara, (tx) =>
        tx.query(
          "update public.enrollments set status = 'cancelled', access_expires_on = '2099-01-01' where student_id = $1",
          [ids.amara],
        ),
      ),
    );
    expect(expiry).toMatch(/cannot be changed/);
  });

  it("can be cancelled by the student while pending, then requested again on the same row", async () => {
    const cancelled = await asUser(
      db,
      ids.amara,
      async (tx) =>
        (
          await tx.query(
            "update public.enrollments set status = 'cancelled' where student_id = $1 returning id",
            [ids.amara],
          )
        ).rows,
    );
    expect(cancelled).toHaveLength(1);

    const again = await requestAs(ids.amara, ids.published);
    expect(again.rows[0]).toMatchObject({
      id: (cancelled[0] as { id: string }).id,
      status: "pending",
    });
  });

  it("are refused for suspended students", async () => {
    await db.query("update public.students set status = 'suspended' where id = $1", [ids.kasun]);
    expect(await errorOf(requestAs(ids.kasun, ids.published))).toMatch(/cannot request/);
    await db.query("update public.students set status = 'pending' where id = $1", [ids.kasun]);
  });
});

describe("review, expiry and history", () => {
  it("staff approve with an expiry date, and the history records each step with its actor", async () => {
    await asUser(db, ids.staff, async (tx) => {
      await tx.query("update public.students set status = 'active' where id = $1", [ids.amara]);
      await tx.query(
        `update public.enrollments
           set status = 'active', enrolled_on = current_date, access_expires_on = current_date + 30,
               reviewed_by = $1, reviewed_at = now(), review_note = 'Welcome'
         where student_id = $2`,
        [ids.staff, ids.amara],
      );
    });

    const history = await asUser(
      db,
      ids.amara,
      async (tx) =>
        (
          await tx.query<{ from_status: string | null; to_status: string; actor: boolean }>(
            `select from_status, to_status, actor_id is not null as actor
           from public.enrollment_events where student_id = $1 order by id`,
            [ids.amara],
          )
        ).rows,
    );
    expect(history.map((h) => `${h.from_status ?? "∅"}→${h.to_status}`)).toEqual([
      "∅→pending",
      "pending→cancelled",
      "cancelled→pending",
      "pending→active",
    ]);
    expect(history.at(-1)?.actor).toBe(true);
  });

  it("grants class access while active and unexpired, and removes it after expiry", async () => {
    const enrolled = async () =>
      (
        await db.query<{ ok: boolean }>("select private.student_is_enrolled($1, $2) as ok", [
          ids.amara,
          ids.published,
        ])
      ).rows[0]!.ok;
    expect(await enrolled()).toBe(true);

    await db.query(
      "update public.enrollments set enrolled_on = current_date - 60, access_expires_on = current_date - 1 where student_id = $1",
      [ids.amara],
    );
    expect(await enrolled()).toBe(false);
  });

  it("an active enrolment alone does not unlock paid lessons", async () => {
    await db.query("update public.enrollments set access_expires_on = null where student_id = $1", [
      ids.amara,
    ]);
    const lesson = await db.query<{ id: string }>(
      `insert into public.lessons (class_id, title_en, title_si, billing_month, status)
       values ($1, 'L1', 'L1', date_trunc('month', current_date)::date, 'published') returning id`,
      [ids.published],
    );
    await db.query(
      "insert into public.lesson_resources (lesson_id, kind, title, external_url) values ($1, 'video', 'V', 'https://v.example/1')",
      [lesson.rows[0]!.id],
    );
    const visible = await asUser(
      db,
      ids.amara,
      async (tx) => (await tx.query("select id from public.lesson_resources")).rows,
    );
    expect(visible).toEqual([]); // no paid or waived invoice for the month
  });

  it("other students cannot see the history", async () => {
    const rows = await asUser(
      db,
      ids.kasun,
      async (tx) =>
        (
          await tx.query("select id from public.enrollment_events where student_id = $1", [
            ids.amara,
          ])
        ).rows,
    );
    expect(rows).toEqual([]);
  });
});

describe("student search", () => {
  type Hit = { full_name: string; grade_level: number; total_count: string };
  const search = (
    uid: string,
    query: string | null,
    grade: number | null = null,
    limit = 25,
    offset = 0,
  ) =>
    asUser(
      db,
      uid,
      async (tx) =>
        (
          await tx.query<Hit>("select * from public.search_students($1, $2, null, null, $3, $4)", [
            query,
            grade,
            limit,
            offset,
          ])
        ).rows,
    );

  it("lets staff search by name, phone and email, and filter by grade", async () => {
    expect((await search(ids.staff, "perera")).map((r) => r.full_name)).toEqual(["Amara Perera"]);
    expect((await search(ids.staff, "0779876")).map((r) => r.full_name)).toEqual(["Kasun Silva"]);
    expect((await search(ids.staff, "kasun@example")).map((r) => r.full_name)).toEqual([
      "Kasun Silva",
    ]);
    expect((await search(ids.staff, null, 7)).map((r) => r.full_name)).toEqual(["Kasun Silva"]);
  });

  it("pages results and reports the total", async () => {
    const page1 = await search(ids.staff, null, null, 1, 0);
    const page2 = await search(ids.staff, null, null, 1, 1);
    expect(page1).toHaveLength(1);
    expect(Number(page1[0]!.total_count)).toBe(2);
    expect(page2[0]!.full_name).not.toBe(page1[0]!.full_name);
  });

  it("treats % and _ as literal characters", async () => {
    expect(await search(ids.staff, "%")).toEqual([]);
    expect(await search(ids.staff, "_")).toEqual([]);
  });

  it("returns only the student themself when a student calls it", async () => {
    expect((await search(ids.kasun, null)).map((r) => r.full_name)).toEqual(["Kasun Silva"]);
  });

  it("is not available to visitors", async () => {
    expect(
      await errorOf(asUser(db, null, (tx) => tx.query("select * from public.search_students()"))),
    ).toMatch(/permission denied/);
  });
});

describe("audit trail", () => {
  it("records staff changes to student records, and only admins can read it", async () => {
    await asUser(db, ids.staff, (tx) =>
      tx.query("update public.students set admission_no = 'SKM-0001' where id = $1", [ids.amara]),
    );
    const read = (uid: string) =>
      asUser(
        db,
        uid,
        async (tx) =>
          (
            await tx.query<{ action: string; actor_id: string }>(
              "select action, actor_id from public.audit_logs where table_name = 'students' and record_id = $1 order by id",
              [ids.amara],
            )
          ).rows,
      );
    const adminView = await read(ids.admin);
    expect(adminView.map((r) => r.action)).toContain("UPDATE");
    expect(adminView.at(-1)?.actor_id).toBe(ids.staff);
    expect(await read(ids.staff)).toEqual([]);
  });
});
