# Release candidate: student identity, paper marks, account claiming, notification queue

Status (22 Nov 2026): **verified on staging only. NOT approved for production.** Branch
`integration/identity-paper-marks` (worktree `C:\Users\vehiv\Desktop\skm-worktrees\01-identity`). Production
is still `35471ec` and does not contain any of this.

## 1. What this release contains

| Area                    | Built and verified on staging                                                                                                                                                                                 | Not built                                                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Student without a login | `admin_create_student` (staff only), "Add student" screen, duplicate detection, unclaimed students with a permanent id                                                                                        | bulk CSV/Excel import of students                                                                                                                                                       |
| Account claim           | Staff create an activation link; guardian opens it, receives a one-time code, sets an email and password; the login is created **with the student's existing id**; sign-in with email + password              | forgot-password / account recovery, claiming through Google linking, phone-number login (needs an SMS provider)                                                                         |
| Paper marks             | Assessment type (daily/weekly/monthly/term/custom), pass mark, topic, absent / not-submitted / zero, revision trail for edits to published marks, analytics helper (from the other session, commit `2eff0be`) | CSV marks import, guardian-facing report page, class rank                                                                                                                               |
| Notifications           | Durable outbox with idempotency keys, per-guardian consent table, mock adapter, "skipped, provider not configured" default                                                                                    | **WhatsApp, SMS and email live adapters** (need owner-chosen providers and approved templates), automatic send on publish, retries worker, notification history screen, settings screen |

Live message delivery is **BLOCKED** until providers exist. In production the adapter resolves to
"skipped: provider_not_configured" and never reports a message as sent.

## 2. Migrations, in order

| #   | File                                          | What it does                                                                                                                                          | Rollback script                                                       |
| --- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | `20261122013900_a01_paper_marks.sql`          | extends `results`: assessment type, pass mark, topic, `mark_status`, publish stamps; `result_revisions`; students see graded rows only                | `supabase/rollbacks/20261122013900_a01_paper_marks.down.sql`          |
| 2   | `20261122014700_a01_student_identity.sql`     | `claim_status`, unclaimed students, drops `profiles_id_fkey` and replaces it with guards, `admin_create_student`, claim functions (service role only) | `supabase/rollbacks/20261122014700_a01_student_identity.down.sql`     |
| 3   | `20261122090000_a01_claims_notifications.sql` | `student_claims`, `notification_outbox`, `guardian_notification_prefs` (server-only, column-level secrecy)                                            | `supabase/rollbacks/20261122090000_a01_claims_notifications.down.sql` |

All four are additive except the foreign-key replacement in #2, which is the one change to a core
table. Each rollback refuses to run when it would lose data (unclaimed students, absent marks, revision
history, delivered notifications). Rollback order is **4, 3, 2, 1**. A test applies the whole chain in
reverse on a fresh database (`tests/db/student-identity.test.ts`, "full rollback chain").

**The migrations are backward compatible with the code now in production** (checked by reading the old
queries: defaults cover the new columns, students' results policy hides non-graded rows, onboarding is
unchanged), so the database can be migrated first and the code deployed after.

## 3. Evidence (staging project `guppmkgohsmzgcyefzti`)

- All three migrations applied to staging; lock file updated.
- Database tests: 14 identity + 5 claims/outbox + 10 paper-marks, plus every existing database test file
  (197), each run in its own process.
- Security tests: schema audit (new tables have policies, new RPCs reviewed), source audit (public actions
  and service-role users allow-listed with reasons), isolation, payments, storage.
- Real-service test against staging Auth and database (`tests/staging/claim-flow.test.ts`, 4 tests): full
  journey on one id with marks kept, link alone proves nothing, token not stored, five wrong codes lock
  the invitation, expired link refused, siblings sharing a guardian phone get independent invitations,
  no duplicate student.
- Real-browser run on a local server connected to staging (Sinhala UI): claim page, wrong code refused,
  correct code accepted, password mismatch refused, activation, wrong password refused with a generic
  message, correct sign-in reaches the student dashboard showing the same admission number and batch, the
  session survives a refresh, `/admin` is denied. All synthetic data was removed afterwards.

## 4. New uses of the service-role key (for Agent 09's review)

- `src/lib/claims/service.ts`: invitation rows, one-time codes (hashes), Auth Admin `createUser` with the
  student's existing id, claim RPCs. Every entry point validates the token and, where required, the verified
  code before writing.
- `src/lib/notify/outbox.ts`: writes and updates `notification_outbox`.
- Callers: staff action `createClaimInvitation` (checks `actionContext("staff")`) and the public claim
  actions (authorised by the secret link plus the one-time code; they cannot touch the database except through
  the service).

## 5. Production approval request (exact)

To release this to production the owner must approve **all** of the following, in this order:

1. **Backup.** A verified backup of production project `ctvnujodzwxbbtjwcogg` taken immediately before the
   change: either the dashboard backup/point-in-time restore point (note its timestamp), or
   `supabase db dump --remote=ctvnujodzwxbbtjwcogg` saved off the machine and test-restored into a scratch
   database. **No production backup has been taken or verified yet.**
2. **Dry run.** `supabase db push --remote=ctvnujodzwxbbtjwcogg --dry-run` must list exactly the four files
   above and nothing else.
3. **Apply** the four migrations to production (`--yes` confirmation from the owner), then
   `npm run check:migrations -- --lock`.
4. **Code.** Merge `integration/identity-paper-marks` into `main` (resolving conflicts with other sessions'
   uncommitted work first), run the checks, push `main`, wait for Vercel, run `scripts/deploy-smoke.mjs`.
5. **Environment.** Do **not** set `NOTIFY_MODE` in production (it must stay unset; `mock` is for staging).
   No new variable is required. `SUPABASE_SECRET_KEY` is already configured.
6. **Verification on production** with no synthetic data: admin opens Students and "Add student" renders;
   creating a real student is the owner's decision; the claim page shows "link not valid" for a bad token;
   `/login` shows both sign-in options.

## 6. Rollback

Code first (`git revert` of the merge, push, wait for Vercel), then the database down scripts in the order
3, 2, 1 inside a transaction, restoring from the backup if any script refuses. Because the migrations are
backward compatible, reverting only the code is safe on its own.

## 7. Known gaps before this should be called finished

- No live WhatsApp / SMS / email; no provider has been chosen. Guardians cannot receive anything today.
- No forgot-password flow; staff cannot re-issue a login for an already claimed student.
- No guardian report page and no automatic "marks published" notification.
- No CSV/Excel import (students or marks) and no notification history or settings screens.
- Mobile and English layouts of the new screens were not checked in a browser (Sinhala at desktop width was).
- Sinhala text is unreviewed by a native speaker.
- The full local `next build` was not run for this branch (memory); Vercel's build is the evidence once merged.

## 8. Update (22 Nov, evening): final integration state

- `origin/main` (`8919dfc`, production) merged into the branch; the one conflict (a Sinhala catalogue
  key) kept both sides. Scratch files committed by mistake were removed in a later commit (no keys in them).
- **Added since section 1:** marks CSV import (`/admin/results/import`: header + paste or upload, preview,
  all-or-nothing save as DRAFT, matched by admission number only, never publishes, never notifies), email +
  password sign-in on `/login`, staff "Student login" panel with a one-time activation link.
- **Staging browser evidence (Sinhala, 22 Nov):** signed in with the new password form as a synthetic admin
  (routed to `/admin`); "Add student" created a student and opened its profile; "Create activation link"
  produced a link and a mock SMS (status shown as sent by the mock provider); CSV import preview listed an
  over-maximum mark and an unknown admission number with translated messages and kept Save disabled; the
  valid sheet previewed 18 / absent / 0, saved as three drafts (18 graded, 0 graded, absent with no mark, all
  `is_published = false`, `assessment_type = weekly`, no notification queued); the claim journey was run end to
  end earlier. Add student and the import page had no horizontal overflow at 390 px. All synthetic rows were
  removed (the only remaining TEST profile on staging, "TEST Student Agent02", is from 18 Nov and not ours).
- **Local build:** `next build --webpack` of this branch succeeds (63 pages). The default Turbopack build in a
  worktree fails only because `node_modules` is a junction to the main checkout; Vercel builds from a normal
  checkout.
- **Tests on the branch:** unit 289, source-audit 93, schema-audit 14, identity 14, migrations 8; every
  database, security, ops and student file passed in its own process earlier.

### Environment notes for production

- `NEXT_PUBLIC_SITE_URL` must be the canonical URL (`https://skm-maths-lms.vercel.app`); activation links are
  built from it (locally they showed `http://localhost:3000`).
- `NOTIFY_MODE` must stay UNSET in production. With it unset every message is recorded as
  "skipped: provider_not_configured" and the staff panel says nothing was sent. In `mock` mode the panel
  reports "sent" for the mock provider; do not use mock mode where real guardians' numbers exist.

### Still not built (unchanged blockers)

Guardian report page with its own verification, automatic notifications when marks are published, live
WhatsApp / SMS / email, forgot-password, notification history and settings screens, student CSV import, a
verified production backup, and a native-speaker review of the Sinhala.

## 9. Update (22 Nov, night): guardian report and publish announcements

Migration 4 (`20261122120000_a01_guardian_reports.sql`) is applied to staging and locked. Production still
has none of the four migrations.

- **Guardian report** (`/report/<token>`): the link alone shows nothing private. The guardian asks for a one-time
  code sent by SMS to the phone registered for that guardian, enters it (5 tries, then the link is revoked),
  and receives a server session (random token in an HttpOnly cookie scoped to `/report`, stored hashed, 2 h).
  The report is read with the student id taken from the session, never from the request. Unpublishing results,
  revoking or expiring the link ends an open session. Page headers: `no-store`, `noindex`, `no-referrer`.
- **Publish announcements:** publishing an exam queues, through the outbox, a message to each guardian who
  consented to a channel, with a private link and no marks in the text; a guardian with no consent is recorded as
  "skipped: no_consent" and gets no link; publishing twice never sends twice; a failure never blocks the publish.
- **Staff:** a "Guardian report" panel on each student profile sends a link on demand.
- **Evidence (staging, real database):** `tests/staging/guardian-flow.test.ts` (3 tests) and a browser run in
  Sinhala: gate shows no name or mark; wrong code refused; correct code shows only that child (analytics 85 / 72.5
  / 85 / 60, +25, an absent row without a score); the other child's link with the first child's session shows the
  gate only; invalid token message; cookie not readable by JavaScript; no horizontal overflow at 390 px.
  Synthetic data removed.
- **Still not built:** marks-corrected notifications, retries, notification history and settings screens,
  consent capture screens (consent rows exist but staff cannot record them in the UI yet; until then every
  guardian is "skipped: no_consent" and only the manual "Send report link" panel sends), live providers.

## 10. Update (23 Nov): student CSV import and notification history (Agent 01)

- **Student CSV import** (`/admin/students/import`, staff): header `full_name, grade, guardian_name,
guardian_phone` plus optional `admission_no, school, student_phone, guardian_relationship,
guardian_whatsapp, guardian_email`; academic year chosen once. Preview validates every row with the same
  rules as Add student, rejects unknown grades, bad phones, duplicate admission numbers (in the file or
  already used) and likely duplicates (same name, grade and guardian phone). Save is refused unless the
  whole file is clean, re-validates on the server, then calls `admin_create_student` per row (no login, no
  message sent). Each row is its own database call, so a failure midway leaves earlier rows created; the
  screen says how many and at which line, and a re-run reports them as duplicates. No new migration.
- **Notification history** (`/admin/notifications`, admin only, read-only): latest 100 outbox rows with kind,
  channel, masked recipient (phone keeps 3 digits, email keeps first letter and domain), status and reason.
  Reads under RLS with the staff session; no secrets exist in that table.
- Route `admin.notifications` added to the registry and navigation; Sinhala strings added (unreviewed).
- **Tests:** unit 298 (adds 5 student-import and 4 notification-helper tests), security and ops 246.
  tsc and eslint clean. **Not verified in a browser:** neither new screen has been opened yet (needs the
  synthetic staging admin used earlier); do that before approval. Mobile and English layouts of all new
  screens are still unchecked.
- Still not built: forgot-password / re-issuing a login for a claimed student, a retry worker, a settings
  screen, live providers, spreadsheet (.xlsx) import (CSV only), backup of production.

## 10. Verification of the student CSV import and Notifications screens (23 Nov, staging, browser)

Checked by Agent 01 on a local server connected to staging, signed in with the password form as a synthetic
admin (the sidebar still shows its original 17 items).

- **Navigation:** the Notifications screen had been added to the sidebar as an 18th item. The owner requires the
  original 17, so it is now `nav: false` and reached through a "Notification history" button on the Students page.
- **Import students (`/admin/students/import`)**
  - Sinhala: heading, hint, preview and result messages are Sinhala. Two validation messages ("Unknown grade",
    the field-prefixed phone message) and several others were English; fixed with new patterns and a rule for
    "field_name: message" (tests in `students-csv-si.test.ts`).
  - Preview listed both bad rows with line numbers and kept Save disabled; a valid sheet previewed and **saved**
    ("2 students created. They have no login yet, nobody was sent a message"); 1 more row saved the same way.
  - **Bug found and fixed (also in my marks import):** after a Preview, React reset the form's fields, so the
    year select went blank and the native `required` check silently blocked Save. Both import forms now submit
    through a transition (no reset), keep the select choices in hidden fields, and no longer rely on the
    browser's `required` for those selects. Re-tested: the year stays visible after Preview and Save works. The
    marks import was re-tested the same way (2 drafts saved).
  - 390 px: no horizontal overflow.
- **Notifications (`/admin/notifications`)**
  - Created two outbox rows through the staff panels (activation link, report link). The page shows them with
    the phone masked (`•••••••194`), status Sent, provider `mock`, and the privacy note; Sinhala and English
    both render. In Sinhala the time column is still in English date format.
  - 390 px: no horizontal overflow; the table scrolls inside its container.
- Synthetic rows were removed; all tests (unit 299, source-audit 97) pass after the changes.

## 11. Update (23 Nov): password reset for students with an email login (Agent 01)

- Staff open a claimed student's profile and press "Create password reset link" (same Student login panel).
  The guardian opens the link, receives the SMS code, enters it, and chooses a new password. The email
  address is read from the existing login and ignored in the form, so the link can never redirect the
  account to another address. The link works once, needs the verified code, and expires in 7 days.
- Only for students whose login has an email + password identity; a Google-only student is refused (the
  button then reports that no link could be made). No migration: the existing claim tables and functions are
  reused (`createInvitation`, `invitationStatus`, `completeClaim` in `src/lib/claims/service.ts`).
- Evidence: real-Auth staging test (claim-flow, 5 tests pass): reset link for a claimed student; link alone
  proves nothing; a typed attacker email is ignored; old password stops working, new one signs in; link is
  single use. Unit and security suites pass (525). Synthetic data removed by the test.
- **Known limitation:** changing the password does not end sessions that are already signed in on other
  devices (the Auth admin API needs the session token). Not verified in a browser (Sinhala/English/390px).
  Sinhala text is unreviewed.
