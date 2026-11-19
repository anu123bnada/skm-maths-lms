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
