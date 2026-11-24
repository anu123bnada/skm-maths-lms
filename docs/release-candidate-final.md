# Final release candidate (24 Nov 2026): identity, paper class, notifications

Branch `integration/identity-paper-marks` (worktree `skm-worktrees\01-identity`). Production is still
`8919dfc` and contains **none** of this. Everything below was verified on the **staging** project
(`guppmkgohsmzgcyefzti`) only. This supersedes the "not built" lists in
`release-candidate-identity-paper-marks.md` (read that file for the first four migrations).

## 1. What is built (all staging-verified)

| Area                         | State                                                                                                                                                                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Student without Gmail        | Add student screen, CSV/XLSX bulk import (transactional, all rows or none), duplicate detection, permanent id, marks without a login                                                                                                                                                  |
| Account claim                | Staff link + guardian SMS code, login created on the existing id, single-use, concurrent claims create exactly one login, links are per student                                                                                                                                       |
| Complete profile after claim | `/student/onboarding/complete`: privacy notice, guardian-consent confirmation, optional details; the student area is blocked until done (migration 9)                                                                                                                                 |
| Password reset               | Guardian-verified link for students with an email login (button hidden for Google-only); email can never change; all sessions revoked (migration 6); security events recorded                                                                                                         |
| Paper marks                  | Daily / weekly / monthly / term / custom, manual entry, CSV and XLSX import with column mapping, templates, history, absent / not submitted / zero, revision trail, teacher feedback (migration 8), class rank for monthly and term papers only, analytics for students and guardians |
| Guardian report              | Private link + SMS code, session scoped to one child, feedback and rank shown                                                                                                                                                                                                         |
| Notification worker          | Durable jobs, fresh link at dispatch, retry with exponential backoff, max attempts, ambiguity never retried, quiet hours, rate limit, resend, expiry of one-time-code messages, delivery webhooks with signature checks, daily cron (migration 7)                                     |
| Notification settings        | `/admin/notifications/settings`: channels, paper types, corrections, language, quiet hours, provider status (NOT CONFIGURED / TEST / LIVE), failed jobs with resend                                                                                                                   |
| Live providers               | Adapters for Notify.lk (SMS), WhatsApp Cloud API and Resend (email). **Written from documentation, never run against the real services.**                                                                                                                                             |

## 2. The nine migrations production needs, in order

Production has the first 18 of `supabase/migrations.lock.json`. The branch adds exactly these 9
(all applied to staging, all have a rollback script in `supabase/rollbacks/`):

1. `20261122013900_a01_paper_marks.sql`
2. `20261122014700_a01_student_identity.sql` (the one change to a core table: replaces `profiles_id_fkey` with guards)
3. `20261122090000_a01_claims_notifications.sql`
4. `20261122120000_a01_guardian_reports.sql`
5. `20261124090000_a01_import_history.sql`
6. `20261124091000_a01_session_security.sql`
7. `20261124092000_a01_notification_worker.sql` (adds three values to the `delivery_status` enum; enum values cannot be removed, so this one is forward-only in practice)
8. `20261124100000_a01_result_feedback.sql`
9. `20261124101000_a01_claimed_profile.sql`

All are additive except the foreign-key replacement in 2. They are backward compatible with the code now
in production (old code ignores the new columns and tables), so the database can be migrated first and
the new code deployed afterwards.

## 3. Evidence

**Database tests (PGlite):** every file passes in its own process, including the new
`import-worker-settings` (8), `claimed-profile` (2), teacher-feedback and full rollback chain tests.

**Unit and security tests:** 597 pass (`src`, `tests/security`, `tests/student`), source audit and schema
audit updated and passing. Includes 15 spreadsheet tests with malicious inputs (macros, external links,
DTD/entity bombs, decompression bomb, corrupt and oversize files, too many rows/columns, formulas never
evaluated) and 20 notification tests (policy, templates, adapters with a fake network, webhook signatures).

**Staging tests against the real project (real Auth and database, fake providers):**

- `claim-flow` (7): full claim, link alone proves nothing, five wrong codes lock, expiry, siblings sharing a
  phone, password reset (old password dead, new works, typed email ignored, **old access token rejected by
  the Auth server and refresh refused**, security events written, link single-use), three simultaneous
  claims create exactly one login, a link cannot be used for another student.
- `notify-worker` (9): success with fresh link and nothing secret stored, idempotency, retry with backoff,
  max attempts, permanent failure, ambiguous and timeout become "unconfirmed" and are never retried,
  crashed worker flagged, expired code message never sent, consent / settings / published state re-checked
  at send time, quiet hours and rate limit defer without using an attempt, resend rules.
- `guardian-flow` (4) still passes after the worker refactor.

**Real-browser acceptance on staging (local server on port 3011 against staging, Sinhala first, English
checked), synthetic data only, removed afterwards.** PASS means observed in the browser:

| #     | Step                                                         | Result                                                                                                                                                                           |
| ----- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Admin creates a student without Gmail                        | PASS (permanent id, unclaimed)                                                                                                                                                   |
| 2     | Teacher creates daily and weekly papers                      | PASS (daily by hand with feedback, weekly by import)                                                                                                                             |
| 3     | Teacher imports an XLSX marks sheet                          | PASS (uploaded `.xlsx` in the browser: preview, column-mapping choices, saved as draft, import history shows file, format, rows, who)                                            |
| 4     | Publish                                                      | PASS                                                                                                                                                                             |
| 5     | Analytics update                                             | PASS (latest 85 %, average 77.5 %, +15 after two papers; +25 and 83.3 % after a third)                                                                                           |
| 6     | Worker processes sandbox messages                            | PASS (jobs sent by the mock provider; job rows contain no link, code or mark)                                                                                                    |
| 7-8   | Guardian opens the report and verifies                       | PASS (gate shows nothing; wrong code refused; correct code shows only that child; session cookie not readable by JavaScript)                                                     |
| 9     | Student claims the existing account with a non-Gmail address | PASS                                                                                                                                                                             |
| 10    | Student completes profile details                            | PASS (sign-in lands on the completion page; refused without both consent boxes; accepted with them)                                                                              |
| 11    | Student sets a password                                      | PASS (at claim)                                                                                                                                                                  |
| 12    | Student signs in to the LMS                                  | PASS (wrong password refused with a generic message first)                                                                                                                       |
| 13    | Earlier marks still visible                                  | PASS (same record, same admission number, feedback shown)                                                                                                                        |
| 14    | Teacher publishes another paper                              | PASS (three notification jobs in total)                                                                                                                                          |
| 15    | Student sees the update                                      | PASS                                                                                                                                                                             |
| 16    | Guardian requests a password reset                           | PASS (staff link; no email field on the form)                                                                                                                                    |
| 17    | Student resets password                                      | PASS                                                                                                                                                                             |
| 18    | Old credentials refused, new accepted                        | PASS in the browser; old **sessions** proven dead by the staging test, not in the browser                                                                                        |
| 19    | Student enrols in a class                                    | NOT RE-RUN here (staging has one class; staff enrolled the student). Existing flow from earlier agents, see their hand-offs                                                      |
| 20-22 | Test payment, approval, lesson and private PDF               | NOT RE-RUN in this pass                                                                                                                                                          |
| 23    | Quiz                                                         | NOT RE-RUN in this pass                                                                                                                                                          |
| 24    | Attendance                                                   | NOT RE-RUN in this pass                                                                                                                                                          |
| 25    | Sinhala and English                                          | PASS for every screen above; English checked on student results; mobile width NOT checked (the browser pane had no viewport during this pass)                                    |
| 26    | Cross-student / cross-role access                            | PASS for a student requesting the admin area, notification settings, student import (redirected) and the template download (404); guardian session isolation by the staging test |

Defects found by this acceptance run and fixed in the branch: daily and weekly papers were labelled
"Monthly paper" on the student results page; the activation panel showed the password-reset note; the
guardian report header said "Account activation".

## 4. Security notes

- Spreadsheets are untrusted: 2 MB file, 100 entries, 8 MB per entry and 20 MB total inflated (enforced
  while inflating), 1000 rows, 40 columns, 500 characters per cell; macros, external links, embedded objects,
  DTD and entity declarations are rejected; formulas are never evaluated (only a stored value is read, as
  text). The only new dependency is `fflate` (MIT, no dependencies).
- New uses of the service-role key: `src/lib/notify/worker.ts`, the delivery webhook route (writes only
  after verifying the provider signature over the raw body) and `revoke_user_sessions` (service role only).
  All are in the source-audit allow-list with reasons.
- **Remaining exposure after a password reset:** the Auth server rejects the old access token immediately
  and the refresh token no longer works (tested). A holder of the old token could still call the database
  REST API directly until the token expires (the Supabase default is one hour), because row-level security
  trusts the signed token. The application itself always validates with the Auth server. Shortening the JWT
  expiry in Supabase (Authentication, Sessions) reduces this window; no code change can remove it.
- Live provider adapters have not been run: expect small corrections at first real use.

## 5. Not done

- Steps 19-24 above were not re-run in this pass.
- Mobile-width browser checks for the new screens (the earlier pass by the other session covered the student
  import and notification history at 390 px).
- Live WhatsApp, SMS and email (needs accounts, a registered sender ID and approved templates), per-guardian
  language, minute-level retries on the daily-cron free tier.
- A verified production backup, native-speaker Sinhala proofreading, `verify:no-test-data` against production.

## 6. Production release gate (nothing here has been done)

1. **Fetch and merge**: `git fetch`, merge `origin/main` into this branch (it was already contained on
   24 Nov), re-run `npm run verify`, then merge the branch into `main` with `--no-ff` only after step 4.
2. **Backup (owner)**: take a point-in-time restore point or `supabase db dump --remote` of project
   `ctvnujodzwxbbtjwcogg`, keep it off the machine, restore it once into a scratch database and run
   `select count(*)` on `profiles`, `students`, `results`, `payments`. Record the timestamp. **Not done.**
3. **Dry run**: `node scripts/check-linked-project.mjs --expect ctvnujodzwxbbtjwcogg`, then
   `npx supabase db push --remote --dry-run` must list exactly the nine files in section 2.
4. **Apply (needs the owner's explicit yes)**: `npx supabase db push --remote --yes`, then
   `npm run check:migrations -- --lock` and the production checks in `docs/production-migration-runbook.md`.
5. **Code**: merge, push `main` without force, wait for Vercel Ready, `node scripts/deploy-smoke.mjs <url>
--expect-commit <sha>`, check admin and student routes and sign-in.
6. **Environment**: do not set `NOTIFY_MODE`; set `CRON_SECRET` (16+ random characters) so the daily worker
   runs; leave `NOTIFY_LIVE` unset until providers exist; `NEXT_PUBLIC_SITE_URL` must be the canonical URL.
7. **Rollback**: revert the code first (the database is backward compatible), then the down scripts in the
   order 9, 8, 7 (forward-only enum values stay), 6, 5, 4, 3, 2, 1, or restore the backup. Each down script
   refuses to run if it would lose data.

Remaining risks: the foreign-key replacement in migration 2 (reviewed and tested, still the one change to a
core table), the unrun provider adapters, the token-expiry window above, and the Sinhala text.
