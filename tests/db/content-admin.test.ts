import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

import { asUser, createDatabase, createUser, errorOf } from "./harness";

/**
 * The admin content screens write through the signed-in user's session, so
 * RLS is what actually decides who may change public content. These tests run
 * the same kinds of statements the screens send, as each role.
 */

let db: PGlite;
const ids = { admin: "", staff: "", student: "", year: "", grade: "" };

beforeAll(async () => {
  db = await createDatabase();
  ids.admin = await createUser(db, "admin", "admin");
  ids.staff = await createUser(db, "staff", "staff");
  ids.student = await createUser(db, "student");
  ids.year = (
    await db.query<{ id: string }>("select id from public.academic_years limit 1")
  ).rows[0]!.id;
  ids.grade = (
    await db.query<{ id: string }>("select id from public.grades where level = 10")
  ).rows[0]!.id;
});

async function staffCreatesClass(slug: string, status = "published"): Promise<string> {
  return asUser(db, ids.staff, async (tx) => {
    const venue = await tx.query<{ id: string }>(
      "insert into public.venues (name, town) values ('Hall', 'Town') returning id",
    );
    const cls = await tx.query<{ id: string }>(
      `insert into public.classes (academic_year_id, grade_id, venue_id, slug, title_en, title_si, mode, status)
       values ($1, $2, $3, $4, 'Grade 10', '10 ශ්‍රේණිය', 'physical', $5) returning id`,
      [ids.year, ids.grade, venue.rows[0]!.id, slug, status],
    );
    return cls.rows[0]!.id;
  });
}

describe("staff", () => {
  it("can create classes, timetables and venues, and visitors then see them", async () => {
    const classId = await staffCreatesClass("g10-staff");
    await asUser(db, ids.staff, (tx) =>
      tx.query(
        "insert into public.class_schedules (class_id, day_of_week, starts_at, ends_at) values ($1, 6, '14:00', '16:00')",
        [classId],
      ),
    );
    const seen = await asUser(
      db,
      null,
      async (tx) =>
        (
          await tx.query("select day_of_week from public.class_schedules where class_id = $1", [
            classId,
          ])
        ).rows,
    );
    expect(seen).toEqual([{ day_of_week: 6 }]);
  });

  it("can edit FAQs, testimonials and gallery items", async () => {
    await asUser(db, ids.staff, async (tx) => {
      await tx.query(
        "insert into public.faqs (question_en, question_si, answer_en, answer_si, is_published) values ('Q', 'ප්‍ර', 'A', 'පි', true)",
      );
      await tx.query(
        "insert into public.testimonials (student_name, quote_si, consent_recorded, is_published) values ('S', 'හොඳයි', true, true)",
      );
      await tx.query(
        "insert into public.gallery_items (image_path, is_published) values ('gallery/x.jpg', false)",
      );
      const updated = await tx.query(
        "update public.gallery_items set is_published = true returning id",
      );
      expect(updated.rows).toHaveLength(1);
    });
  });

  it("cannot publish a testimonial without consent, even bypassing the form", async () => {
    const error = await errorOf(
      asUser(db, ids.staff, (tx) =>
        tx.query(
          "insert into public.testimonials (student_name, quote_en, is_published) values ('S', 'Q', true)",
        ),
      ),
    );
    expect(error).toMatch(/check constraint/);
  });

  it("cannot change fees or site settings (admin only)", async () => {
    const classId = await staffCreatesClass("g10-fee");

    const feeError = await errorOf(
      asUser(db, ids.staff, (tx) =>
        tx.query(
          "insert into public.fee_plans (class_id, name, monthly_fee_lkr, valid_from) values ($1, 'X', 2500, '2027-01-01')",
          [classId],
        ),
      ),
    );
    expect(feeError).toMatch(/row-level security/);

    const settingError = await errorOf(
      asUser(db, ids.staff, (tx) =>
        tx.query(
          `insert into public.site_settings (key, value, is_public) values ('contact.phone', '"0770000000"', true)
           on conflict (key) do update set value = excluded.value`,
        ),
      ),
    );
    expect(settingError).toMatch(/row-level security/);
  });

  it("can read contact messages and mark them handled", async () => {
    await db.query(
      "insert into public.contact_messages (full_name, phone, message) values ('Parent', '0771234567', 'Is there a Grade 7 class?')",
    );
    const rows = await asUser(
      db,
      ids.staff,
      async (tx) =>
        (
          await tx.query(
            "update public.contact_messages set is_handled = true, handled_by = $1 returning is_handled",
            [ids.staff],
          )
        ).rows,
    );
    expect(rows).toEqual([{ is_handled: true }]);
  });

  it("cannot delete a class that has an enrolment", async () => {
    const classId = await staffCreatesClass("g10-enrolled");
    await db.query(
      "insert into public.students (id, status) values ($1, 'active') on conflict do nothing",
      [ids.student],
    );
    await db.query(
      "insert into public.enrollments (student_id, class_id, status) values ($1, $2, 'active')",
      [ids.student, classId],
    );

    const error = await errorOf(
      asUser(db, ids.staff, (tx) =>
        tx.query("delete from public.classes where id = $1", [classId]),
      ),
    );
    expect(error).toMatch(/foreign key/);
  });
});

describe("admins", () => {
  it("can upsert and delete site settings and manage fee plans", async () => {
    const classId = await staffCreatesClass("g10-admin");
    await asUser(db, ids.admin, async (tx) => {
      await tx.query(
        `insert into public.site_settings (key, value, is_public, updated_by)
         values ('results.highlights', $1, true, $2)
         on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by`,
        [JSON.stringify([{ value: "42", label_en: "A passes", label_si: null }]), ids.admin],
      );
      await tx.query(
        "insert into public.fee_plans (class_id, name, monthly_fee_lkr, valid_from) values ($1, 'Standard', 2500, '2027-01-01')",
        [classId],
      );
      const deleted = await tx.query(
        "delete from public.site_settings where key = 'contact.phone' returning key",
      );
      expect(deleted.rows).toEqual([{ key: "contact.phone" }]);
    });

    const visible = await asUser(
      db,
      null,
      async (tx) =>
        (await tx.query("select value from public.site_settings where key = 'results.highlights'"))
          .rows,
    );
    expect(visible).toHaveLength(1);
  });
});

describe("students and visitors", () => {
  it("cannot write any public content", async () => {
    const statements = [
      "insert into public.faqs (question_en, question_si, answer_en, answer_si) values ('Q', 'Q', 'A', 'A')",
      "insert into public.testimonials (student_name, quote_en) values ('Me', 'Great')",
      "insert into public.gallery_items (image_path) values ('gallery/me.jpg')",
      "insert into public.venues (name, town) values ('X', 'Y')",
    ];
    for (const sql of statements) {
      expect(await errorOf(asUser(db, ids.student, (tx) => tx.query(sql))), sql).toMatch(
        /row-level security/,
      );
      expect(await errorOf(asUser(db, null, (tx) => tx.query(sql))), sql).toMatch(
        /permission denied/,
      );
    }
  });

  it("cannot read contact messages or unpublished content", async () => {
    await staffCreatesClass("g10-draft", "draft");
    const result = await asUser(db, ids.student, async (tx) => ({
      messages: (await tx.query("select id from public.contact_messages")).rows.length,
      drafts: (await tx.query("select id from public.classes where status <> 'published'")).rows
        .length,
      hiddenPhotos: (await tx.query("select id from public.gallery_items where not is_published"))
        .rows.length,
    }));
    expect(result).toEqual({ messages: 0, drafts: 0, hiddenPhotos: 0 });
  });
});
