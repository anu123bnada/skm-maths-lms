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

All three are additive except the foreign-key replacement in #2, which is the one change to a core
table. Each rollback refuses to run when it would lose data (unclaimed students, absent marks, revision
history, delivered notifications). Rollback order is **3, 2, 1**. A test applies the whole chain in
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
2. **Dry run.** `supabase db push --remote=ctvnujodzwxbbtjwcogg --dry-run` must list exactly the three files
   above and nothing else.
3. **Apply** the three migrations to production (`--yes` confirmation from the owner), then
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
