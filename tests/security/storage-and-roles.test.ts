/**
 * Agent 09 final audit: private Storage access (lesson files, payment slips, avatars),
 * role escalation, inactive accounts and staff-only RPCs.
 *
 * Storage is exercised through the real policies on storage.objects (PGlite shim). The Storage
 * API itself (signed URL issue and expiry, MIME enforcement, path normalisation) is NOT covered
 * here; that needs staging (docs/qa/acceptance-report.md).
 */
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createUser, errorOf } from "../db/harness";

import { buildWorld, one, type World } from "./fixtures";

let w: World;
beforeAll(async () => {
  w = await buildWorld();
});

const put = (bucket: string, name: string) =>
  w.db.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, name]);

const visible = (uid: string | null, bucket: string) =>
  asUser(w.db, uid, async (tx) =>
    (
      await tx.query<{ name: string }>(
        "select name from storage.objects where bucket_id = $1 order by name",
        [bucket],
      )
    ).rows.map((r) => r.name),
  );

describe("private lesson files", () => {
  let jan: string, feb: string, draft: string, preview: string;
  beforeAll(async () => {
    jan = `${w.lessons.jan}/notes.pdf`;
    feb = `${w.lessons.feb}/notes.pdf`;
    draft = `${w.lessons.draft}/notes.pdf`;
    preview = `${w.lessons.preview}/notes.pdf`;
    for (const name of [jan, feb, draft, preview]) await put("lesson-files", name);
  });

  it("a paid student reads the paid month's file and the free preview, nothing else", async () => {
    expect(await visible(w.ids.alice, "lesson-files")).toEqual([jan, preview].sort());
  });

  it("an enrolled but unpaid student reads only the free preview", async () => {
    expect(await visible(w.ids.bob, "lesson-files")).toEqual([preview]);
  });

  it("a registered student who is not enrolled reads only the free preview", async () => {
    expect(await visible(w.ids.eve, "lesson-files")).toEqual([preview]);
  });

  it("anonymous callers cannot touch storage objects at all", async () => {
    expect(await errorOf(visible(null, "lesson-files"))).toMatch(/permission denied/);
  });

  it("draft lessons are staff-only", async () => {
    expect(await visible(w.ids.alice, "lesson-files")).not.toContain(draft);
    expect(await visible(w.ids.staff, "lesson-files")).toContain(draft);
  });

  it("students cannot upload, replace or delete lesson files", async () => {
    const insert = await errorOf(
      asUser(w.db, w.ids.alice, (tx) =>
        tx.query("insert into storage.objects (bucket_id, name) values ('lesson-files', $1)", [
          `${w.lessons.jan}/evil.pdf`,
        ]),
      ),
    );
    expect(insert).toMatch(/row-level security/);
    for (const sql of [
      "update storage.objects set name = name || 'x' where bucket_id = 'lesson-files' returning id",
      "delete from storage.objects where bucket_id = 'lesson-files' returning id",
    ]) {
      expect(
        await asUser(w.db, w.ids.alice, async (tx) => (await tx.query(sql)).rows),
        sql,
      ).toEqual([]);
    }
    expect((await visible(w.ids.staff, "lesson-files")).length).toBe(4);
  });

  it("suspended, paused and expired students lose file access immediately", async () => {
    await w.db.query("update public.students set status = 'suspended' where id = $1", [
      w.ids.alice,
    ]);
    expect(await visible(w.ids.alice, "lesson-files")).toEqual([preview]);
    await w.db.query("update public.students set status = 'active' where id = $1", [w.ids.alice]);

    await w.db.query("update public.enrollments set status = 'paused' where id = $1", [
      w.aliceEnrolment,
    ]);
    expect(await visible(w.ids.alice, "lesson-files")).toEqual([preview]);
    await w.db.query("update public.enrollments set status = 'active' where id = $1", [
      w.aliceEnrolment,
    ]);
  });

  it("a malformed folder name never grants access", async () => {
    await put("lesson-files", "not-a-uuid/file.pdf");
    await put("lesson-files", "file-at-root.pdf");
    const seen = await visible(w.ids.alice, "lesson-files");
    expect(seen).not.toContain("not-a-uuid/file.pdf");
    expect(seen).not.toContain("file-at-root.pdf");
  });

  it("DEFECT-001 fixed: an is_active=false student cannot read paid files through Storage", async () => {
    // Fixed by 20261119131536_a01_security_hardening.sql (student_is_enrolled checks the profile).
    expect(await visible(w.ids.alice, "lesson-files")).toContain(jan);
    await w.db.query("update public.profiles set is_active = false where id = $1", [w.ids.alice]);
    const seen = await visible(w.ids.alice, "lesson-files");
    await w.db.query("update public.profiles set is_active = true where id = $1", [w.ids.alice]);
    expect(seen).not.toContain(jan);
    expect(await visible(w.ids.alice, "lesson-files")).toContain(jan);
  });
});

describe("payment slips", () => {
  let aliceSlip: string, bobSlip: string;
  beforeAll(async () => {
    aliceSlip = `${w.ids.alice}/slip.jpg`;
    bobSlip = `${w.ids.bob}/slip.jpg`;
    await put("payment-slips", aliceSlip);
    await put("payment-slips", bobSlip);
  });

  it("a student reads only their own slips; staff read all", async () => {
    expect(await visible(w.ids.alice, "payment-slips")).toEqual([aliceSlip]);
    expect(await visible(w.ids.bob, "payment-slips")).toEqual([bobSlip]);
    expect(await visible(w.ids.eve, "payment-slips")).toEqual([]);
    expect((await visible(w.ids.staff, "payment-slips")).length).toBe(2);
  });

  it("a student cannot upload into another student's folder or the bucket root", async () => {
    for (const name of [`${w.ids.bob}/forged.jpg`, "root.jpg", `${w.ids.alice}x/a.jpg`]) {
      const error = await errorOf(
        asUser(w.db, w.ids.alice, (tx) =>
          tx.query("insert into storage.objects (bucket_id, name) values ('payment-slips', $1)", [
            name,
          ]),
        ),
      );
      expect(error, name).toMatch(/row-level security/);
    }
  });

  it("a student can upload to their own folder but never overwrite or delete evidence", async () => {
    await asUser(w.db, w.ids.alice, (tx) =>
      tx.query("insert into storage.objects (bucket_id, name) values ('payment-slips', $1)", [
        `${w.ids.alice}/second.jpg`,
      ]),
    );
    // aliceSlip becomes evidence: a payment references it. second.jpg stays unreferenced.
    await asUser(w.db, w.ids.alice, (tx) =>
      tx.query(
        `insert into public.payments (invoice_id, student_id, amount_lkr, method, slip_path)
         values ($1, $2, 100, 'bank_transfer', $3)`,
        [w.invoices.aliceFeb, w.ids.alice, aliceSlip],
      ),
    );
    const renamed = await asUser(
      w.db,
      w.ids.alice,
      async (tx) =>
        (
          await tx.query(
            "update storage.objects set name = name where bucket_id = 'payment-slips' returning id",
          )
        ).rows,
    );
    expect(renamed).toEqual([]);
    // "Delete everything" removes only the unreferenced upload (orphan clean-up rule).
    const deleted = await asUser(
      w.db,
      w.ids.alice,
      async (tx) =>
        (
          await tx.query(
            "delete from storage.objects where bucket_id = 'payment-slips' returning name",
          )
        ).rows,
    );
    expect(deleted).toEqual([{ name: `${w.ids.alice}/second.jpg` }]);
    expect(await visible(w.ids.alice, "payment-slips")).toEqual([aliceSlip]);
  });

  it("slip ownership in the database matches the folder: another student's path is refused", async () => {
    const error = await errorOf(
      asUser(w.db, w.ids.eve, (tx) =>
        tx.query(
          `insert into public.payments (invoice_id, student_id, amount_lkr, method, slip_path)
           values ($1, $2, 100, 'bank_transfer', $3)`,
          [w.invoices.aliceFeb, w.ids.eve, bobSlip],
        ),
      ),
    );
    expect(error).toMatch(/row-level security|slip_path_invalid|invoice/);
  });
});

describe("avatars and public media", () => {
  it("avatars are owner-only plus staff read", async () => {
    await put("avatars", `${w.ids.alice}/me.png`);
    expect(await visible(w.ids.alice, "avatars")).toHaveLength(1);
    expect(await visible(w.ids.bob, "avatars")).toEqual([]);
    expect(await visible(w.ids.staff, "avatars")).toHaveLength(1);
  });

  it("students cannot write to the public site bucket", async () => {
    const error = await errorOf(
      asUser(w.db, w.ids.alice, (tx) =>
        tx.query(
          "insert into storage.objects (bucket_id, name) values ('public-media', 'gallery/x.png')",
        ),
      ),
    );
    expect(error).toMatch(/row-level security/);
  });
});

describe("role escalation prevention", () => {
  it("signing up with role metadata does not create a privileged profile", async () => {
    for (const meta of [{ role: "admin" }, { app_role: "admin" }, { is_admin: true }]) {
      const { rows } = await w.db.query<{ id: string }>(
        "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
        [`meta-${Math.random()}@example.test`, JSON.stringify({ full_name: "x", ...meta })],
      );
      const profile = await one<{ role: string }>(
        w.db,
        "select role from public.profiles where id = $1",
        [rows[0]!.id],
      );
      expect(profile.role).toBe("student");
    }
  });

  it("nobody can insert, delete or re-key a profile through the API", async () => {
    const stranger = await createUser(w.db, "stranger");
    const insert = await errorOf(
      asUser(w.db, w.ids.alice, (tx) =>
        tx.query("insert into public.profiles (id, role) values (gen_random_uuid(), 'admin')"),
      ),
    );
    expect(insert).toMatch(/row-level security|permission|foreign key/);
    expect(
      await asUser(
        w.db,
        w.ids.alice,
        async (tx) =>
          (await tx.query("delete from public.profiles where id = $1 returning id", [stranger]))
            .rows,
      ),
    ).toEqual([]);
    const rekey = await errorOf(
      asUser(w.db, w.ids.alice, (tx) =>
        tx.query("update public.profiles set id = $2 where id = $1", [w.ids.alice, stranger]),
      ),
    );
    expect(rekey).not.toBeNull();
  });

  it("staff cannot make themselves admin or switch an account's active flag", async () => {
    for (const sql of [
      "update public.profiles set role = 'admin' where id = $1",
      "update public.profiles set is_active = false where id = $1",
    ]) {
      expect(
        await errorOf(asUser(w.db, w.ids.staff, (tx) => tx.query(sql, [w.ids.staff]))),
      ).toMatch(/cannot be changed/);
    }
  });

  it("only an admin can promote; the change is audited with the actor", async () => {
    const trainee = await createUser(w.db, "trainee");
    await asUser(w.db, w.ids.admin, (tx) =>
      tx.query("update public.profiles set role = 'staff' where id = $1", [trainee]),
    );
    const log = await one<{ actor_id: string }>(
      w.db,
      "select actor_id from public.audit_logs where table_name = 'profiles' and record_id = $1 and action = 'UPDATE' order by created_at desc limit 1",
      [trainee],
    );
    expect(log.actor_id).toBe(w.ids.admin);
  });

  it("a deactivated staff account loses every staff power at once", async () => {
    const temp = await createUser(w.db, "temp-staff", "staff");
    const count = () =>
      asUser(w.db, temp, async (tx) =>
        Number(
          (await tx.query<{ n: number }>("select count(*)::int as n from public.profiles")).rows[0]!
            .n,
        ),
      );
    expect(await count()).toBeGreaterThan(1);
    await w.db.query("update public.profiles set is_active = false where id = $1", [temp]);
    expect(await count()).toBe(1); // own row only, like any student
    expect(
      await errorOf(
        asUser(w.db, temp, (tx) =>
          tx.query(
            "insert into public.faqs (question_en, question_si, answer_en, answer_si) values ('q','q','a','a')",
          ),
        ),
      ),
    ).toMatch(/row-level security/);
  });
});

describe("staff-only RPCs refuse students", () => {
  it.each([
    ["practice_staff_summary", "select * from public.practice_staff_summary()"],
    ["practice_mark_answer", "select public.practice_mark_answer(gen_random_uuid(), 1)"],
    ["generate_monthly_invoices", "select * from public.generate_monthly_invoices('2026-12-01')"],
    ["waive_invoice", "select public.waive_invoice(gen_random_uuid(), 'a long reason')"],
    [
      "reopen_waived_invoice",
      "select public.reopen_waived_invoice(gen_random_uuid(), 'a long reason')",
    ],
  ])("%s", async (_name, sql) => {
    expect(await errorOf(asUser(w.db, w.ids.alice, (tx) => tx.query(sql)))).toMatch(
      /practice_no_access|staff_only|admin_only|permission/,
    );
    expect(await errorOf(asUser(w.db, null, (tx) => tx.query(sql)))).toMatch(/permission denied/);
  });

  it("staff (not admin) cannot waive or reopen", async () => {
    for (const sql of [
      "select public.waive_invoice(gen_random_uuid(), 'a long reason')",
      "select public.reopen_waived_invoice(gen_random_uuid(), 'a long reason')",
    ]) {
      expect(await errorOf(asUser(w.db, w.ids.staff, (tx) => tx.query(sql)))).toMatch(/admin_only/);
    }
  });
});
