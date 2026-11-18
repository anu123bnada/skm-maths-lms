import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/**
 * What the student portal reads and writes, exercised as the real database
 * roles: announcements by audience, personal notifications, own attendance,
 * published results, live-session join links (gated by payment), and the
 * contact-number edit. These are the rules the Student LMS screens rely on.
 */

let db: PGlite;
const ids = {
  amara: "",
  kasun: "",
  staff: "",
  year: "",
  grade10: "",
  grade7: "",
  classA: "",
  classB: "",
};

const rowsAs = <T extends Record<string, unknown>>(
  uid: string | null,
  sql: string,
  args: unknown[] = [],
) => asUser(db, uid, async (tx) => (await tx.query<T>(sql, args)).rows);

async function addStudent(id: string, name: string, gradeId: string, guardianPhone: string) {
  await db.query(
    `insert into public.students (id, grade_id, academic_year_id, status, privacy_version,
       privacy_accepted_at, guardian_consent_at, onboarded_at)
     values ($1, $2, $3, 'active', 'v1', now(), now(), now())`,
    [id, gradeId, ids.year],
  );
  await db.query(
    `insert into public.guardians (student_id, full_name, relationship, phone, is_primary)
     values ($1, $2, 'father', $3, true)`,
    [id, `${name} Guardian`, guardianPhone],
  );
  await db.query("update public.profiles set full_name = $2, phone = '0770000000' where id = $1", [
    id,
    name,
  ]);
}

beforeAll(async () => {
  db = await createDatabase();
  ids.staff = await createUser(db, "staff", "staff");
  ids.amara = await createUser(db, "amara");
  ids.kasun = await createUser(db, "kasun");
  ids.year = (
    await db.query<{ id: string }>("select id from public.academic_years limit 1")
  ).rows[0]!.id;
  const grades = await db.query<{ id: string; level: number }>(
    "select id, level from public.grades",
  );
  ids.grade10 = grades.rows.find((g) => g.level === 10)!.id;
  ids.grade7 = grades.rows.find((g) => g.level === 7)!.id;

  const insertClass = async (slug: string, gradeId: string) =>
    (
      await db.query<{ id: string }>(
        `insert into public.classes (academic_year_id, grade_id, slug, title_en, title_si, mode, status)
         values ($1, $2, $3, $3, $3, 'online', 'published') returning id`,
        [ids.year, gradeId, slug],
      )
    ).rows[0]!.id;
  ids.classA = await insertClass("a-class", ids.grade10);
  ids.classB = await insertClass("b-class", ids.grade7);

  await addStudent(ids.amara, "Amara", ids.grade10, "0711111111");
  await addStudent(ids.kasun, "Kasun", ids.grade7, "0722222222");

  // Amara is enrolled in class A with access; Kasun in class B.
  await db.query(
    `insert into public.enrollments (student_id, class_id, status) values ($1, $2, 'active'), ($3, $4, 'active')`,
    [ids.amara, ids.classA, ids.kasun, ids.classB],
  );
});

describe("announcements", () => {
  beforeAll(async () => {
    const add = (
      audience: string,
      title: string,
      extra: { class_id?: string; grade_id?: string; status?: string; expires?: string } = {},
    ) =>
      db.query(
        `insert into public.announcements (audience, class_id, grade_id, title_en, title_si, status, expires_at)
         values ($1, $2, $3, $4, $4, $5, $6)`,
        [
          audience,
          extra.class_id ?? null,
          extra.grade_id ?? null,
          title,
          extra.status ?? "published",
          extra.expires ?? null,
        ],
      );
    await add("students", "All students");
    await add("grade", "Grade 10 only", { grade_id: ids.grade10 });
    await add("class", "Class A only", { class_id: ids.classA });
    await add("class", "Class B only", { class_id: ids.classB });
    await add("students", "Draft", { status: "draft" });
    await add("students", "Expired", { expires: "2000-01-01T00:00:00Z" });
  });

  it("shows a student only what their grade, class and account allow", async () => {
    const titles = async (uid: string) =>
      (
        await rowsAs<{ title_en: string }>(
          uid,
          "select title_en from public.announcements order by 1",
        )
      ).map((r) => r.title_en);
    expect(await titles(ids.amara)).toEqual(["All students", "Class A only", "Grade 10 only"]);
    expect(await titles(ids.kasun)).toEqual(["All students", "Class B only"]);
  });

  it("hides drafts and expired notices from students", async () => {
    const rows = await rowsAs<{ title_en: string }>(
      ids.amara,
      "select title_en from public.announcements where title_en in ('Draft', 'Expired')",
    );
    expect(rows).toEqual([]);
  });
});

describe("notifications", () => {
  let amaraNotification = "";
  beforeAll(async () => {
    amaraNotification = (
      await db.query<{ id: string }>(
        "insert into public.notifications (user_id, title) values ($1, 'For Amara') returning id",
        [ids.amara],
      )
    ).rows[0]!.id;
    await db.query("insert into public.notifications (user_id, title) values ($1, 'For Kasun')", [
      ids.kasun,
    ]);
  });

  it("only returns the student's own", async () => {
    const rows = await rowsAs<{ title: string }>(
      ids.amara,
      "select title from public.notifications",
    );
    expect(rows).toEqual([{ title: "For Amara" }]);
  });

  it("lets a student mark their own as read but not edit it", async () => {
    expect(
      await errorOf(
        asUser(db, ids.amara, (tx) =>
          tx.query("update public.notifications set title = 'Hacked' where id = $1", [
            amaraNotification,
          ]),
        ),
      ),
    ).toMatch(/cannot be changed/);

    const updated = await rowsAs<{ read_at: string | null }>(
      ids.amara,
      "update public.notifications set read_at = now() where id = $1 returning read_at",
      [amaraNotification],
    );
    expect(updated[0]?.read_at).not.toBeNull();
  });

  it("does not let a student mark someone else's as read", async () => {
    const rows = await rowsAs(
      ids.amara,
      "update public.notifications set read_at = now() where user_id = $1 returning id",
      [ids.kasun],
    );
    expect(rows).toEqual([]);
  });
});

describe("attendance and results", () => {
  beforeAll(async () => {
    await db.query(
      `insert into public.attendance (class_id, student_id, session_date, status)
       values ($1, $2, '2026-11-10', 'present'), ($3, $4, '2026-11-10', 'absent')`,
      [ids.classA, ids.amara, ids.classB, ids.kasun],
    );
    await db.query(
      `insert into public.results (student_id, class_id, exam_kind, title, exam_date, marks, is_published)
       values ($1, $2, 'monthly_paper', 'Amara published', '2026-11-05', 80, true),
              ($1, $2, 'term_test', 'Amara draft', '2026-11-06', 60, false),
              ($3, $4, 'monthly_paper', 'Kasun published', '2026-11-05', 70, true)`,
      [ids.amara, ids.classA, ids.kasun, ids.classB],
    );
  });

  it("shows only the student's own attendance", async () => {
    const rows = await rowsAs<{ status: string }>(
      ids.amara,
      "select status from public.attendance",
    );
    expect(rows).toEqual([{ status: "present" }]);
  });

  it("does not let a student change attendance", async () => {
    const rows = await rowsAs(
      ids.amara,
      "update public.attendance set status = 'present' returning id",
    );
    expect(rows).toEqual([]);
  });

  it("shows only the student's own published results", async () => {
    const rows = await rowsAs<{ title: string }>(ids.amara, "select title from public.results");
    expect(rows).toEqual([{ title: "Amara published" }]);
  });
});

describe("live sessions", () => {
  let sessionId = "";
  beforeAll(async () => {
    sessionId = (
      await db.query<{ id: string }>(
        `insert into public.live_sessions (class_id, title, starts_at, ends_at, join_url)
         values ($1, 'Revision', now() + interval '1 hour', now() + interval '2 hours', 'https://meet.example/abc')
         returning id`,
        [ids.classA],
      )
    ).rows[0]!.id;
  });

  it("hides the session, and so the join link, until this month's fee is confirmed", async () => {
    expect(await rowsAs(ids.amara, "select id from public.live_sessions")).toEqual([]);
  });

  it("shows it once the month is paid, and never to a student of another class", async () => {
    const enrollment = (
      await db.query<{ id: string }>(
        "select id from public.enrollments where student_id = $1 and class_id = $2",
        [ids.amara, ids.classA],
      )
    ).rows[0]!.id;
    const month = (
      await db.query<{ m: string }>(
        "select to_char(date_trunc('month', now() + interval '1 hour'), 'YYYY-MM-DD') as m",
      )
    ).rows[0]!.m;
    await db.query(
      `insert into public.invoices (enrollment_id, student_id, class_id, billing_month, amount_lkr, status, paid_at)
       values ($1, $2, $3, $4, 2500, 'paid', now())`,
      [enrollment, ids.amara, ids.classA, month],
    );

    const rows = await rowsAs<{ id: string; join_url: string }>(
      ids.amara,
      "select id, join_url from public.live_sessions",
    );
    expect(rows).toEqual([{ id: sessionId, join_url: "https://meet.example/abc" }]);
    expect(await rowsAs(ids.kasun, "select id from public.live_sessions")).toEqual([]);
  });
});

describe("update_my_contact", () => {
  const call = (uid: string | null, phone: string, whatsapp: string, guardian: string) =>
    asUser(db, uid, (tx) =>
      tx.query("select public.update_my_contact($1, $2, $3)", [phone, whatsapp, guardian]),
    );

  it("changes the student's own numbers and the primary guardian's, together", async () => {
    await call(ids.amara, "0775550000", "0775550001", "+94715550002");
    const { rows } = await db.query(
      `select p.phone, s.whatsapp_phone, g.phone as guardian_phone
       from public.students s
       join public.profiles p on p.id = s.id
       join public.guardians g on g.student_id = s.id and g.is_primary
       where s.id = $1`,
      [ids.amara],
    );
    expect(rows).toEqual([
      { phone: "0775550000", whatsapp_phone: "0775550001", guardian_phone: "+94715550002" },
    ]);
  });

  it("leaves another student's numbers alone", async () => {
    const { rows } = await db.query(
      "select phone from public.guardians where student_id = $1 and is_primary",
      [ids.kasun],
    );
    expect(rows).toEqual([{ phone: "0722222222" }]);
  });

  it("clears the WhatsApp number when left empty", async () => {
    await call(ids.amara, "0775550000", "", "0715550002");
    const { rows } = await db.query("select whatsapp_phone from public.students where id = $1", [
      ids.amara,
    ]);
    expect(rows).toEqual([{ whatsapp_phone: null }]);
  });

  it("is recorded in the audit log", async () => {
    const { rows } = await db.query<{ n: number }>(
      `select count(*)::int as n from public.audit_logs
       where table_name = 'profiles' and record_id = $1 and new_data ->> 'phone' = '0775550000'`,
      [ids.amara],
    );
    expect(rows[0]!.n).toBeGreaterThan(0);
  });

  it("rejects bad numbers, staff accounts and signed-out callers, changing nothing", async () => {
    expect(await errorOf(call(ids.amara, "abc", "", "0715550002"))).toMatch(/invalid phone/);
    expect(await errorOf(call(ids.amara, "0775550000", "12", "0715550002"))).toMatch(
      /invalid phone/,
    );
    expect(await errorOf(call(ids.amara, "0775550000", "", ""))).toMatch(/invalid phone/);
    expect(await errorOf(call(ids.staff, "0775550000", "", "0715550002"))).toMatch(
      /only student accounts/,
    );
    expect(await errorOf(call(null, "0775550000", "", "0715550002"))).toMatch(/permission denied/);
    const { rows } = await db.query("select phone from public.profiles where id = $1", [ids.amara]);
    expect(rows).toEqual([{ phone: "0775550000" }]);
  });

  it("cannot be used to change grade, batch, status or consent", async () => {
    const before = await db.query(
      "select grade_id, academic_year_id, status, guardian_consent_at from public.students where id = $1",
      [ids.amara],
    );
    await call(ids.amara, "0775550000", "", "0715550002");
    const after = await db.query(
      "select grade_id, academic_year_id, status, guardian_consent_at from public.students where id = $1",
      [ids.amara],
    );
    expect(after.rows).toEqual(before.rows);
  });
});
