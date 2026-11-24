import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/** A claimed student finishes their own profile (privacy notice + guardian consent), once. */

let db: PGlite;
const ids = { staff: "", sid: "", other: "", grade: "", year: "" };

const complete = (user: string, over: Partial<Record<string, unknown>> = {}) =>
  asUser(db, user, (tx) =>
    tx.query(`select public.complete_claimed_profile($1,$2,$3,$4,$5,$6,$7)`, [
      over.phone ?? "0771234567",
      over.whatsapp ?? "",
      over.school ?? "TEST School",
      over.district ?? "Kurunegala",
      over.version ?? "2026-11-17-draft",
      over.privacy ?? true,
      over.consent ?? true,
    ]),
  );

beforeAll(async () => {
  db = await createDatabase();
  ids.staff = await createUser(db, "staff", "staff");
  ids.other = await createUser(db, "other");
  ids.grade = (await db.query<{ id: string }>("select id from public.grades limit 1")).rows[0]!.id;
  ids.year = (
    await db.query<{ id: string }>("select id from public.academic_years limit 1")
  ).rows[0]!.id;
  ids.sid = await asUser(
    db,
    ids.staff,
    async (tx) =>
      (
        await tx.query<{ id: string }>(
          `select public.admin_create_student('TEST Claimed','K-9',$1,$2,null,null,'TEST Guardian','mother','0771110009',null,null,false) as id`,
          [ids.grade, ids.year],
        )
      ).rows[0]!.id,
  );
  // The login arrives with the pre-assigned id and the claim completes (as the real service does).
  await db.query("select public.begin_student_claim($1)", [ids.sid]);
  await db.query(
    "insert into auth.users (id, email, raw_user_meta_data) values ($1, 'c@example.test', '{}')",
    [ids.sid],
  );
  await db.query("select public.complete_student_claim($1)", [ids.sid]);
});

describe("complete_claimed_profile", () => {
  it("is not available before the claim completes, to other users, or without consent", async () => {
    expect(await errorOf(complete(ids.other))).toMatch(/nothing to complete/);
    expect(await errorOf(complete(ids.sid, { consent: false }))).toMatch(/must both be accepted/);
    expect(await errorOf(complete(ids.sid, { privacy: false }))).toMatch(/must both be accepted/);
    expect(await errorOf(complete(ids.sid, { phone: "abc" }))).toMatch(/invalid phone/);
    expect(await errorOf(complete(ids.sid, { version: "" }))).toMatch(/privacy version/);
  });

  it("records consent and details once, and keeps grade, status and admission number staff-only", async () => {
    await complete(ids.sid, { phone: "0771234567", whatsapp: "0712345678" });
    const row = (
      await db.query<{
        onboarded_at: string | null;
        privacy_accepted_at: string | null;
        guardian_consent_at: string | null;
        whatsapp_phone: string | null;
        school: string | null;
        district: string | null;
        status: string;
        admission_no: string;
      }>("select * from public.students where id = $1", [ids.sid])
    ).rows[0]!;
    expect(row.onboarded_at).not.toBeNull();
    expect(row.privacy_accepted_at).not.toBeNull();
    expect(row.guardian_consent_at).not.toBeNull();
    expect(row.whatsapp_phone).toBe("0712345678");
    expect(row.school).toBe("TEST School");
    expect(row.district).toBe("Kurunegala");
    expect(row.status).toBe("active");
    expect(row.admission_no).toBe("K-9");
    // a second completion is refused: the record cannot be silently overwritten
    expect(await errorOf(complete(ids.sid))).toMatch(/nothing to complete/);
    // and the student still cannot edit staff-managed columns directly
    expect(
      await errorOf(
        asUser(db, ids.sid, (tx) =>
          tx.query(
            "update public.students set grade_id = grade_id, status = 'suspended' where id = $1",
            [ids.sid],
          ),
        ),
      ),
    ).toBeTruthy();
  });
});
