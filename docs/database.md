# Database

Postgres on Supabase. The schema is defined by the ordered migrations in `supabase/migrations/`.

> **Verification status.** Every migration applies cleanly and the policies behave as described
> below when tested on PGlite (in-process Postgres) with a shim for Supabase's `auth` and
> `storage` schemas. The migrations have **not** been applied to a real Supabase project yet.
> Do that on a staging project before production.

> **Assumption.** The "26 core entities" were not available from a specification document, so
> they were chosen to fit the product. Confirm the list in section 2 against your specification.

## 1. Migrations

| File                                       | Contents                                                                                                                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `20261117000100_foundation.sql`            | `private` schema, enums, `profiles`, role helpers, column guard, new-user trigger                                                                                              |
| `20261117000200_academics.sql`             | Academic years, grades, venues, classes, schedules, students, guardians, enrollments                                                                                           |
| `20261117000300_learning.sql`              | Units, lessons, resources, progress, live sessions, attendance                                                                                                                 |
| `20261117000400_billing.sql`               | Fee plans, invoices, payments, payment → invoice trigger                                                                                                                       |
| `20261117000500_assessments.sql`           | Assessments, questions, options, answer keys, attempts, answers, results                                                                                                       |
| `20261117000600_communication_cms.sql`     | Announcements, notifications, site content, settings, audit log                                                                                                                |
| `20261117000700_access_functions.sql`      | Access helpers for RLS; `start_attempt` / `submit_attempt` RPCs                                                                                                                |
| `20261117000800_rls.sql`                   | Grants, RLS enablement, all table policies                                                                                                                                     |
| `20261117000900_storage.sql`               | Buckets and storage object policies                                                                                                                                            |
| `20261118000100_onboarding_enrollment.sql` | Student batch and consent columns, profile email, onboarding and enrolment RPCs, enrolment review columns and expiry, `enrollment_events`, `search_students()`, audit triggers |

`supabase/seed.sql` adds grades 6–11, one academic year and placeholder site settings.

## 2. Entities

### Core (26)

| #   | Table                 | Purpose                                                  |
| --- | --------------------- | -------------------------------------------------------- |
| 1   | `profiles`            | One row per auth user; holds the **role**                |
| 2   | `students`            | Student details; `students.id = profiles.id`             |
| 3   | `guardians`           | Parent/guardian contacts (no login)                      |
| 4   | `academic_years`      | Year labels; exactly one may be current                  |
| 5   | `grades`              | Grades 6–11                                              |
| 6   | `classes`             | A teachable group: grade + year + mode (+ venue)         |
| 7   | `class_schedules`     | Recurring weekly timetable                               |
| 8   | `enrollments`         | Student ↔ class, with status                             |
| 9   | `units`               | Syllabus units per grade                                 |
| 10  | `lessons`             | A lesson in a class, tied to a billing month             |
| 11  | `lesson_resources`    | Videos, PDFs, worksheets, links                          |
| 12  | `lesson_progress`     | Per-student watch progress                               |
| 13  | `live_sessions`       | A dated session with a join link                         |
| 14  | `attendance`          | Per student, per class, per date                         |
| 15  | `fee_plans`           | Monthly and admission fees per class                     |
| 16  | `invoices`            | One per enrollment per month                             |
| 17  | `payments`            | Bank slip / cash / gateway payments against an invoice   |
| 18  | `assessments`         | Online quizzes, papers, homework                         |
| 19  | `questions`           | MCQ, short-answer or structured                          |
| 20  | `question_options`    | MCQ choices (no "correct" flag — see below)              |
| 21  | `assessment_attempts` | A student's sitting of an assessment                     |
| 22  | `attempt_answers`     | Answers within an attempt                                |
| 23  | `results`             | Marks for papers held outside the online engine          |
| 24  | `announcements`       | Notices for the public, all students, a grade or a class |
| 25  | `notifications`       | Per-user in-app inbox                                    |
| 26  | `testimonials`        | Student testimonials for the public site                 |

### Supporting (9)

| Table                  | Why it exists                                                                     |
| ---------------------- | --------------------------------------------------------------------------------- |
| `venues`               | Physical class locations                                                          |
| `student_notes`        | Staff-only notes. Separate table because RLS cannot hide one column of `students` |
| `question_answer_keys` | Correct answers, staff-only, kept out of the student-readable options table       |
| `faqs`                 | Public FAQ                                                                        |
| `gallery_items`        | Public gallery                                                                    |
| `contact_messages`     | Contact-form inbox                                                                |
| `site_settings`        | Key/value settings (teacher bio, contact details, bank details)                   |
| `audit_logs`           | Append-only trail of sensitive changes                                            |
| `enrollment_events`    | Enrolment history: every request, status change and end-date change, with actor   |

### Relationships

```
auth.users ─1:1─ profiles ─1:1─ students ─┬─< guardians
                                          ├─< student_notes
                                          ├─< enrollments >── classes ──< class_schedules
                                          ├─< attendance                 │
                                          ├─< lesson_progress >─ lessons ┤──< lesson_resources
                                          ├─< invoices ──< payments      ├──< live_sessions
                                          ├─< assessment_attempts ─┐     ├──< fee_plans
                                          └─< results              │     └──< assessments ──< questions ─┬─< question_options
                                                attempt_answers >──┘                                     └─1 question_answer_keys
grades ──< classes, units, students        academic_years ──< classes        venues ──< classes
```

## 3. Integrity rules worth knowing

- **Bilingual content** is stored as `*_en` / `*_si` column pairs.
- **Money** is `numeric(10,2)` in LKR, never floating point.
- **Billing months** are dates constrained to the first day of the month.
- **`classes`**: a physical or hybrid class must have a venue.
- **`invoices`**: unique per enrollment and month; `student_id` and `class_id` are copied from
  the enrollment by a trigger so they cannot disagree; `paid_at` is set exactly when status is `paid`.
- **`payments`**: `reviewed_at` is set exactly when a payment is verified, rejected or refunded;
  a gateway reference can be recorded only once.
- **Payment → invoice**: a trigger recalculates the invoice status whenever a payment is added
  or changes: verified total ≥ amount → `paid`; otherwise any pending slip → `pending_review`;
  otherwise `unpaid`. Waived and void invoices are left alone.
- **`assessment_attempts`**: at most one open attempt per student per assessment.
- **`attempt_answers`**: a selected option must belong to the question being answered
  (composite foreign key).
- **`testimonials`**: cannot be published unless consent is recorded.
- **`announcements`**: a class-audience notice must name a class, a grade-audience notice a grade.
- **`updated_at`** is maintained by trigger on every table that has it.
- **Audit**: inserts, updates and deletes on `profiles`, `enrollments`, `fee_plans`, `invoices`,
  `payments`, `results` and `site_settings` are written to `audit_logs`.
- Every foreign key has a covering index (enforced by a test).

## 4. Role-based access

### How a role is determined

`profiles.role` (`student` | `staff` | `admin`). Policies call three helpers in the unexposed
`private` schema — `private.is_staff()`, `private.is_admin()`, `private.current_app_role()` —
which are `SECURITY DEFINER` so they can read `profiles` without recursing into its own policies.
A deactivated profile (`is_active = false`) has no role.

New accounts are created by a trigger on `auth.users` and are always `student`. Sign-up
metadata is used only for the display name.

### Column guards

RLS works on rows, not columns. Where a user may update a row but not every column in it, a
`BEFORE UPDATE` trigger (`private.protect_columns`) rejects the change:

| Table             | Protected columns                                                       | Who may change them |
| ----------------- | ----------------------------------------------------------------------- | ------------------- |
| `profiles`        | `role`, `is_active`                                                     | admin               |
| `students`        | `admission_no`, `status`                                                | staff               |
| `attempt_answers` | `attempt_id`, `question_id`, `is_correct`, `marks_awarded`, `graded_by` | staff               |
| `notifications`   | everything except `read_at`                                             | staff               |

The guard applies to API callers (`anon`, `authenticated`). Migrations, the service role and
`SECURITY DEFINER` functions pass through, which is how grading and the first-admin bootstrap work.

### Privileges

Grants are explicit rather than relying on project defaults:

- `anon`: `SELECT` on the public catalogue tables only. No access at all to any other table.
- `authenticated`: `SELECT/INSERT/UPDATE/DELETE` on all tables (then narrowed by RLS), except
  `audit_logs`, which is read-only.
- `service_role`: everything; bypasses RLS. Server-side only.

**Any new table needs its own `grant` statements and policies.**

### Policy matrix

"Own" means rows belonging to the signed-in student. Staff have full access to every table
unless stated; that is one generated `<table>_staff_all` policy per table.

| Table                                   | Visitor (anon)               | Student                                                                   | Staff                     | Admin                   |
| --------------------------------------- | ---------------------------- | ------------------------------------------------------------------------- | ------------------------- | ----------------------- |
| `profiles`                              | —                            | Read own; update own (not role)                                           | Read all; update students | Update all, incl. roles |
| `students`                              | —                            | Read own; insert own as `pending`; update own (not status)                | Full                      | Full                    |
| `guardians`                             | —                            | Full on own                                                               | Full                      | Full                    |
| `student_notes`                         | —                            | —                                                                         | Full                      | Full                    |
| `academic_years`, `units`               | Read                         | Read                                                                      | Full                      | Full                    |
| `grades`, `venues`                      | Read active                  | Read active                                                               | Full                      | Full                    |
| `classes`, `class_schedules`            | Read published               | Read published                                                            | Full                      | Full                    |
| `enrollments`                           | —                            | Read own; request (`pending`) in a published class                        | Full                      | Full                    |
| `lessons`                               | —                            | Read published lessons of classes they are enrolled in, and free previews | Full                      | Full                    |
| `lesson_resources`                      | —                            | Read **only if the month is paid** (or the lesson is a free preview)      | Full                      | Full                    |
| `lesson_progress`                       | —                            | Read own; write own for lessons they can access                           | Full                      | Full                    |
| `live_sessions`                         | —                            | Read only if the session's month is paid (the row holds the join link)    | Full                      | Full                    |
| `attendance`                            | —                            | Read own                                                                  | Full                      | Full                    |
| `fee_plans`                             | Read active, published class | Same                                                                      | Read                      | Full                    |
| `invoices`                              | —                            | Read own                                                                  | Full                      | Full                    |
| `payments`                              | —                            | Read own; insert a `pending` bank-transfer slip against own open invoice  | Full                      | Full                    |
| `assessments`                           | —                            | Read published, enrolled                                                  | Full                      | Full                    |
| `questions`, `question_options`         | —                            | Read **only after starting an attempt**                                   | Full                      | Full                    |
| `question_answer_keys`                  | —                            | —                                                                         | Full                      | Full                    |
| `assessment_attempts`                   | —                            | Read own. Created and submitted only through RPCs                         | Full                      | Full                    |
| `attempt_answers`                       | —                            | Read own; write own while the attempt is open and not expired             | Full                      | Full                    |
| `results`                               | —                            | Read own, published only                                                  | Full                      | Full                    |
| `announcements`                         | Read published `public`      | Plus `students`, own grade, enrolled classes (within publish window)      | Full                      | Full                    |
| `notifications`                         | —                            | Read own; mark read; delete own                                           | Full                      | Full                    |
| `testimonials`, `faqs`, `gallery_items` | Read published               | Read published                                                            | Full                      | Full                    |
| `contact_messages`                      | — (see note)                 | —                                                                         | Full                      | Full                    |
| `site_settings`                         | Read `is_public`             | Read `is_public`                                                          | Read all                  | Full                    |
| `audit_logs`                            | —                            | —                                                                         | —                         | Read                    |

Notes:

- **Contact form.** There is deliberately no anonymous insert policy: an open insert endpoint
  invites spam. The form posts to a server action (`src/app/(public)/contact/actions.ts`) that
  validates, checks a honeypot and an in-memory rate limit, then inserts with the service role.
- **"Access" to a month** means: the student is `active`, has an `active` enrollment in the
  class, and has a `paid` or `waived` invoice for that class and month.
- A student who is not yet approved (`students.status = 'pending'`) sees no class content.

### RPCs

| Function                           | Caller  | Behaviour                                                                                                           |
| ---------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------- |
| `public.start_attempt(assessment)` | student | Checks publication, access, opening window and attempts used; resumes an open attempt or creates one with an expiry |
| `public.submit_attempt(attempt)`   | student | Grades MCQ and short-answer questions against the answer keys, totals the score, closes the attempt. Idempotent     |

| `public.complete_student_onboarding(...)` | student | One transaction: profile name/phone, `students` row (pending) with consent timestamps, primary guardian. SECURITY INVOKER, so the student's own RLS applies. Refuses staff, a second registration, or missing consent |
| `public.request_enrollment(class, note)` | student | Registered and not suspended/archived; class published; no open request. Creates or reopens a `pending` enrolment only. SECURITY DEFINER |
| `public.search_students(q, grade, year, status, limit, offset)` | staff | Paged search on name, email, phone, admission no. with a total count. SECURITY INVOKER: a student calling it only ever gets themself. `%` and `_` are matched literally |

All take the user from `auth.uid()`, never from an argument. Structured answers stay ungraded
until staff set `marks_awarded`; a trigger then re-totals the attempt and marks it `graded`
once nothing is outstanding.

## 5. Storage

| Bucket          | Public | Path convention      | Access                                                       |
| --------------- | ------ | -------------------- | ------------------------------------------------------------ |
| `public-media`  | yes    | any                  | Anyone reads; staff write                                    |
| `avatars`       | no     | `<user_id>/<file>`   | Owner manages own folder; staff read                         |
| `payment-slips` | no     | `<user_id>/<file>`   | Owner uploads and reads, cannot change or delete; staff full |
| `lesson-files`  | no     | `<lesson_id>/<file>` | Staff full; students read if they can access the lesson      |

Buckets have size limits and MIME allow-lists. These policies apply without error in the test
database, but the test shim does not emulate the Storage API, so their behaviour is **untested**.

## 6. Public-site content in `site_settings`

The public site reads only rows with `is_public = true`. Recognised keys:

| Key                                                                     | Shape                                                                                                         |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `teacher.bio`                                                           | `{"en": "…", "si": "…"}`                                                                                      |
| `contact.phone`, `contact.whatsapp`, `contact.email`, `contact.address` | string                                                                                                        |
| `social.youtube`, `social.facebook`                                     | `https://` URL string (anything else is ignored)                                                              |
| `results.highlights`                                                    | `[{"value": "…", "label_en": "…", "label_si": "…"}]`, max 8. Verified figures only.                           |
| `resources.free`                                                        | `[{"title_en": "…", "title_si": "…", "url": "https://…", "kind": "pdf" or "video" or "link", "grade": 6–11}]` |

Any value still set to `PLACEHOLDER` is treated as missing. Malformed entries are dropped,
never guessed. No migration was needed: these keys are data, not schema. Admins edit them on
Admin → Settings; clearing a field deletes its row.

## 7. Phase 4 changes to access rules

- `students` insert now requires grade, batch, privacy version and both consent timestamps,
  so a row can only be created through onboarding.
- After registration, `grade_id`, `academic_year_id` and the consent columns are staff-only
  (column guard). `profiles.email` is admin-only.
- Students can no longer insert enrolments directly; `request_enrollment()` is the only path.
  They may update their own enrolment only from `pending` to `cancelled`.
- `private.student_is_enrolled()` also requires the end date (`access_expires_on`, Sri Lanka
  date) not to have passed.
- New objects revoke Supabase's default grants explicitly; anon has no access to any of them.

Two Phase 1 tests were updated deliberately: the table list (one new table) and the
self-registration test, which now shows a bare `students` insert is refused.

## 8. Verifying

```bash
npm run test:db
```

runs `tests/db/migrations.test.ts` (structure) and `tests/db/rls.test.ts` (behaviour as real
database roles). Scenarios covered include: a student promoting themselves, reading another
student's invoices, recording a payment as already verified, paying against someone else's
invoice, activating their own registration, reading answer keys, inserting an attempt with a
score, awarding themselves marks, and changing answers after submission — each is rejected —
plus the full slip → review → unlock path.

## 9. Known gaps

- Not yet run against real Supabase (Auth, PostgREST, Storage API, real `auth.users` shape).
- `handle_new_user` reads `full_name` / `name` from OAuth metadata; confirm against Google's payload.
- No scheduled job creates monthly invoices or expires stale attempts.
- No refund workflow beyond the `refunded` status value.
- No rate limiting at the database level.
- `audit_logs` grows without a retention policy.
- An admin can demote themselves; nothing prevents removing the last admin.
- Short-answer grading is an exact, case-insensitive text match — too strict for many
  mathematical answers (`0.5` vs `1/2`).
