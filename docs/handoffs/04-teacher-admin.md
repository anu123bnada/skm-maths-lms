# Hand-off: Agent 04, Teacher admin

Status: **ready to merge**, with the browser checks listed under "Not verified" still to do.

## What was built

Previously placeholders, now live (all staff-guarded in the page and again in each action; RLS is the third check):

| Route                  | What it does                                                                                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/admin` (dashboard)   | Real counts: pending registrations, enrolment requests, payments to verify (count only, 06 owns the screen), messages, unpublished results, active students/enrolments, published classes, unpaid invoices, attendance marked today, upcoming live sessions. |
| `/admin/attendance`    | Pick class and date, mark present/late/absent/excused with a note for each actively enrolled student, one save (upsert on class+student+date). Re-saving edits.                                                                                              |
| `/admin/results`       | Per class: exam list (average, published state, publish/hide), and a marks grid. Marks validated against the maximum in the parser and by the `marks <= max_marks` check.                                                                                    |
| `/admin/announcements` | Create, edit, pin, delete. Audience public/students/class/grade, status, scheduled publish and expiry (Sri Lanka time).                                                                                                                                      |
| `/admin/live-sessions` | Schedule, edit, delete. https-only join link, status, optional recording lesson (must belong to the same class).                                                                                                                                             |
| `/admin/audit-log`     | Admin only, read-only, filter by table and action, 50 per page. Shows changed field names, never values.                                                                                                                                                     |

Already working and left untouched: students (search, detail), classes and timetable, enrolments, website content, messages, settings, fee plans.

Code: `src/lib/admin/teaching.ts` (pure parsers, Sri Lanka time helpers), `src/lib/admin/teaching-data.ts` (read models), `actions.ts` next to each page. New routes were not needed: edit and create use `?edit=<id>` / `?new=1` on the same page.

## Migrations added

None. Existing RLS (`*_staff_all`, `audit_logs_admin_select`, student select policies) already covers every table touched. No new `service_role` use.

## Tests

- `src/lib/admin/teaching.test.ts`: parsers, time conversion, audit filters.
- `tests/db/teaching-admin.test.ts` (PGlite): staff can write and students cannot; students see only their own attendance and only published, non-scheduled content; marks above the maximum, http/javascript join links and reversed times are rejected; the audit log is readable by admins only and not writable through the API.

## Not verified

Ran and passing: `npm run verify` (format, migration check, lint, types, 171 tests including the new PGlite tests, production build). Pages have not been opened in a browser against staging (no admin sign-in available to this session), in Sinhala or at phone width.

## Known gaps and requests

- Admin strings are English inline, matching the existing admin pages; they are not yet in `t.teacherAdmin`.
- No `notifications` fan-out when an announcement is published (marked optional in the brief). Would be a SECURITY DEFINER function in an `a04` migration.
- Attendance and results are not yet shown on the student detail page; `/admin/payments`, `/admin/lessons`, `/admin/fee-plans` are owned by 06 and 05.
- Results: `grade_letter` and `class_rank` are not computed.
- 01: please merge the five route status flips in `src/lib/routes.ts` (placeholder to live).

## Update 2026-11-19: handover round

Merged `main` (my first round was already merged there). Added:

- **Bank details form** in `/admin/settings` (admin only). Settings previously had no way to enter `payments.bank_details`, so the teacher would have needed SQL. Every field is required, "placeholder" is refused, the account number must be 6 to 20 digits. Saved with `is_public = false`, so the public `site_settings_public_select` policy can never return it. Unit tested (`parseBankForm`).
- **"Finish setting up" checklist** on the dashboard: grades 6 to 11, current academic year, contact phone and email, biography, bank details, a published class, an active fee plan. It is derived from the database and treats the seed's `PLACEHOLDER` values as missing. It never fills anything in.

### Review findings

- **Seed**: safe (see the earlier review). Public placeholders are already hidden by `cleanText`, and `parseBankDetails` (06) refuses placeholder bank details, so students are never shown a placeholder account.
- **Admin role enforcement**: settings and fee-plan actions require `admin`; everything else requires `staff`; the audit log page requires `admin` and RLS allows only admins to read `audit_logs`. 09's source audit covers every server action.
- **Public settings and secrets**: the settings screen only writes the listed public keys with `is_public = true`; the bank row is the only non-public key it writes. The audit log shows column names only.
- **DEFECT-001 (deactivated profile keeps paid access at database level)**: no admin screen can set `profiles.is_active` today (admin-only trigger, no UI), so it is reachable only through SQL. Suspending a student (`students.status = 'suspended'`) already locks paid access. The database fix touches 01-owned functions, so it is **proposed, not applied**: in a new `a01` migration, add `and exists (select 1 from public.profiles p where p.id = student and p.is_active)` to `private.student_is_enrolled` and `private.student_has_class_access`, then flip 09's DEFECT-001 test. Needs 01's agreement.

### Not verified (honest list)

- **Nothing was checked against real staging.** This worktree has no `.env.local`, and I did not look for another agent's keys. Staging checks (grades 6 to 11 and the academic year exist, the admin screens work with real data and a real admin session) are still to do by someone with staging access and an admin account, after Agent 02 confirms a real Google session.
- **Sinhala UI and phone width were not tested.** Admin strings are English inline (as the existing admin pages are); only navigation labels are bilingual. Converting the admin to `t.teacherAdmin` is a separate, larger piece of work.
- Real teacher contact and bank details cannot be validated by me: only the owner has them. The checklist and the form refuse placeholders and malformed values; they cannot confirm that a number is the right one.
- Seed and migrations: not applied by me (01 only).

### Request for Agent 09

On merged `main`, `npx vitest run tests/security` fails 13 tests (isolation.test.ts: invoice self-pay and verified-then-rejected re-lock; payments.test.ts: verification, DEFECT-002/003/004 and double-verification; schema-audit.test.ts: hook timeout at 120 s). The errors (`permission denied for table invoices`, `invalid_transition`, `admin_only`) look like the tests predate the a06 payments migration. Agent 04 changed no SQL or security tests. Please re-run on current `main` and update or flip them.

## Update 2026-11-20: command-centre upgrade (release-safe subset)

Scope chosen against `docs/admin-upgrade-plan.md` (no migration, no new dependency, every query bounded). Agent 01 had already added Student 360 and the month finance figures.

Added:

- **Dashboard "Waiting for your approval"**: the oldest five pending registrations and five pending class requests, each linking to the student's 360 page, plus "all N" links. Real rows, `limit 5`, under staff RLS.
- **Student directory**: status quick filters with real head counts per status (pending, active, suspended, archived); phone-width card list below 768 px (table from 768 px up). Search, grade, batch and status filters and server-side pagination are unchanged (`search_students`).
- **Qualifications CMS** in Settings (admin only): English and Sinhala boxes, one entry per line, paired by line, saved to `teacher.qualifications` as `{en, si}` which the public About page already reads. Blank lines dropped, "placeholder" refused, max 12 entries of 160 characters. Unit tested.

Deliberately not done (needs a migration, a reviewed export route, or a decision by the owner): directory sorting, enrolment/class filters and guardian-phone search (G2/G3, `search_students` has a fixed order and no such parameters); teacher photo upload (needs a storage upload path and a reviewed `public-media` policy; the public page already reads a media path setting, so this can follow); CSV export; Sinhala admin strings (G11).

Verification: `tsc`, `eslint` and the 47 admin unit tests pass. The full `npm run verify` is run before commit (see commit message). **Not checked in a browser at 360/390/768/1280 px**: this worktree has no staging keys and no admin session, so the responsive layout is untested visually. Please check `/admin`, `/admin/students` and `/admin/settings` at those widths with a real admin.

## Update 2026-11-21: after the freeze (docs only)

The feature freeze (Saturday 12:00 Sri Lanka) has passed, so no further feature code was committed. A small "overdue invoices" dashboard count was written and **discarded unmerged**. Post-launch backlog for Agent 04, in order:

1. Overdue invoices KPI: head count of `invoices` with `status = 'unpaid'` and `due_on < today`, shown with a link to `/admin/payments` (the column `due_on` exists; no migration needed).
2. Directory sorting, enrolment/class and payment-status filters, and guardian-phone search: need a reviewed change to `search_students` (Agent 01 schema review).
3. Teacher photo upload with a reviewed `public-media` policy.
4. Filtered CSV export (admin-only route, audited, reviewed by 09).
5. Admin strings in Sinhala (`t.teacherAdmin`).
6. Student 360 panels exist (Agent 01); nothing further was added by Agent 04.

Still unverified by me: the 360/390/768/1280 px layouts and everything against staging with TEST data (no keys or admin session in this worktree).

## Update 2026-11-21 (late): Sinhala/English admin, production polish

Bug fixed: the admin showed Sinhala nav labels over English pages. The admin was written in English with no translation path. Language already persisted (cookie `locale`, one year, set by the existing switcher); it was the pages that ignored it.

How it works (no rewrite): `src/lib/admin/catalogue.ts` and `catalogue-more.ts` map exact English strings to Sinhala, plus patterns for sentences with numbers. `translate()` is in `catalogue-core.ts`. Shared components (`AdminHeader`, `Panel`, `EmptyNote`, `StatusBadge`, `Pagination`, and the client form components `ActionForm`, fields, `Select`, `Checkbox`, `SubmitButton`, `ConfirmSubmit`) translate titles, descriptions, labels, hints, placeholders, options, button text, confirm prompts and every server-action result and validation message. The admin layout supplies the locale to client components through `AdminLocaleProvider`. Pages wrap their plain text with `tr()` (`adminTr()` on the server). Unknown text falls back to English.

Covered routes (translated, structure unchanged): `/admin`, students, student profile, classes (list, new, edit), enrolments, attendance, results, announcements, live sessions, messages, site content (FAQs, testimonials, gallery), settings, audit log, plus all shared messages.

Not covered (other agents' files; this agent may not edit them): `/admin/lessons` (05), `/admin/payments` and `/admin/fee-plans` (06), `/admin/practice/**` (07), `/admin/staff` (02), and `src/components/admin/student-360.tsx` panels (Agent 01 wrote them; they use `Panel`/`EmptyNote` so headings translate, inline text does not). Those pages will still show English under Sinhala. Easiest fix: each owner wraps text with `adminTr()` and adds strings to the catalogue (ask 04), or Agent 01 approves 04 doing it.

Tests: `src/lib/admin/catalogue.test.ts` fails if any `tr("...")` literal, or any label/title/hint/placeholder/confirm/message string in the covered admin files, lacks a Sinhala entry; it also rejects stray non-Sinhala scripts. `npm run verify`: 681 tests pass, build compiles.

**Needs a native-speaker read**: all Sinhala here was written by the engineering agent. The teacher should read each line once.

Not done / not verified:

- No browser check at 360/390/768/1280 px in either language (no staging keys or admin session in this worktree). Layout, long Sinhala strings wrapping, and the card/table breakpoints are untested visually.
- Dates and numbers on pages still use `en-GB` formatting.
- Visual redesign (charts, richer KPI cards) was not attempted: it cannot be checked without a browser, and the freeze has passed. Existing dashboard figures are all real database values.
- Text inside template strings and some inline fragments (for example in student 360 and a few table cells) remain English; add them to the catalogue as found.
