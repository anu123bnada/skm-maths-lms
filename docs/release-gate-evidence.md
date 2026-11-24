# Release gate evidence (24 Nov 2026)

Companion to `production-release-gate.md` (backup, dry run, recovery) and `release-candidate-final.md`.
Everything here ran against **staging** (`guppmkgohsmzgcyefzti`) or in isolated test databases, with synthetic
data that was removed afterwards. Nothing touched production except read-only queries and the dry run.

## 1. Acceptance steps 19-26 (fresh students, new evidence, real browser, database checked)

| #   | Step                        | Result | Evidence                                                                                                                                                                                                                                                       |
| --- | --------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 19  | Student requests enrolment  | PASS   | Student A (fresh, claimed, profile completed) sent a request from the class page; row `pending` in `enrollments`; admin approved it in the browser; row `active`                                                                                               |
| 20  | Test payment slip           | PASS   | Issued the November invoice (Rs 100, `unpaid`); student uploaded a PNG slip; `payments` row `pending`, invoice `pending_review`                                                                                                                                |
| 21  | Admin approves payment      | PASS   | Admin opened the signed slip URL (`image/png`, 70 bytes) and verified; payment `verified`, invoice `paid`                                                                                                                                                      |
| 22  | Lesson and private PDF      | PASS   | Before payment: lesson locked and PDF route 404. After: PDF streams as `application/pdf` (`%PDF-`) through a signed redirect; December (unpaid) stays locked and its PDF is 404; progress saved in `lesson_progress`                                           |
| 23  | Student quiz                | PASS   | Practice Hub quick quiz (the live quiz system): 5 questions answered, submitted, auto-marked 4/6 (66.7 %), written answer waits for the teacher; `practice_attempts` `submitted`, `auto_score` 4, 5 answers stored                                             |
| 24  | Teacher attendance          | PASS   | Admin saved the sheet; `attendance` row `late` with the note                                                                                                                                                                                                   |
| 25  | Sinhala and English         | PASS   | Student pages in both languages (6 pages checked, Sinhala characters present everywhere); admin and public flows checked in Sinhala during the mobile run                                                                                                      |
| 26  | Cross-student access denied | PASS   | As student B against student A: 13 tables returned 0 rows, A's slip could not be signed, listed or downloaded, `practice_attempt_review` denied, updating A's profile changed 0 rows; in the browser A's attempt page and PDF were 404 and `/admin` redirected |

**Important finding (not a regression):** the class-level "papers and quizzes" screens (`/student/assessments`,
`/admin/assessments`) are still **placeholders** ("Not built yet"). Quizzes today are the O/L Practice Hub, which is
live and was tested above. Class assessments are a post-launch item.

## 2. Mobile, tablet and desktop acceptance (real Chromium via Playwright, explicit viewports)

For each of 360 px, 390 px, 768 px and 1280 px, a fresh admin and student ran the whole journey: sign in, student
creation, XLSX import (upload, preview), marks import page, paper marks entry and publish, notification history and
settings, sidebar or mobile menu, guardian report with OTP, account claim, profile completion, student results with
analytics, password reset. **All four completed; 83 layout checks, 0 failures** (no horizontal overflow on any
screen; the mobile menu opened with all 17 items; Sinhala wrapped correctly in the screenshots reviewed).

Defects found and fixed: (1) every admin page overflowed sideways at 360 px (a decorative layer extended 28 px past a
16 px gutter); (2) the student import left the academic year empty in Sinhala because it looked for the English word
"current". Both are fixed in this branch.

## 3. Session revocation (Phase 4)

Migration 10 closes the old-access-token gap at the database boundary: `credential_resets` records the reset; a
restrictive RLS policy on every public table and on `storage.objects`, and `private.current_app_role()`, refuse a token
whose `iat` is older than the reset. Tested on **real PostgREST** (`tests/staging/token-revocation.test.ts`): after a
reset the old access token is refused by the Auth server, its refresh token fails, its direct REST reads return nothing
and its writes change nothing; a new sign-in works immediately; an unrelated user's token is unaffected. PGlite tests
cover reads, writes, staff rights, tokens without `iat`, new sign-ins, other users and the "every table has the policy"
guard. Old password rejected / new accepted: browser. No Auth internals are modified.

**Remaining exposure:** a stolen token issued _after_ a reset is of course valid (that is a new sign-in); a token
cannot be revoked for a user with no reset on record (sign-out alone does not mark one). Signed Storage URLs already
handed out stay valid until their own short expiry. JWT lifetime was **not** changed.

## 4. Notification release safety (Phase 5)

- Live delivery needs `NOTIFY_LIVE=1` and every credential of a channel; credentials alone do nothing; with none the
  provider status screen shows NOT CONFIGURED and every message is recorded as skipped (tests).
- `NOTIFY_MODE` is read only on staging; the release plan forbids setting it in production. The settings screen shows
  TEST when it is on. The Vercel environment itself could not be read from here (no Vercel login): **the owner must
  confirm in Vercel that `NOTIFY_MODE`, `NOTIFY_LIVE` and any provider keys are absent** (the settings page shows the
  truth after deployment).
- Worker endpoint: 404 unless `Authorization: Bearer $CRON_SECRET` matches (16+ characters, constant-time compare);
  webhooks: 401 without a valid signature (WhatsApp HMAC, Resend Svix with time window, generic HMAC), nothing written
  (`tests/security/notify-endpoints.test.ts`).
- Idempotency, retry/backoff, quiet hours, consent re-check, rate limit, ambiguity and resend: 9 staging tests
  (`notify-worker`).
- **Scheduling:** Vercel's own cron in `vercel.json` runs once a day (the only frequency every plan accepts), which is
  enough for daily and weekly result notifications sent at publish time but too slow for retries. A supported
  complement is added: `.github/workflows/notification-worker.yml` calls the endpoint every 15 minutes once the owner
  sets two repository secrets (`NOTIFY_WORKER_URL`, `CRON_SECRET`). Until then it does nothing.
- No real guardian can receive a staging message: staging runs in mock mode, all staging phone numbers are synthetic,
  and no provider credentials exist anywhere.

## 5. Full test results (separate processes)

| Suite                                                                                               | Result                                                       |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Typecheck, lint                                                                                     | clean, 0 errors                                              |
| Unit (`src`)                                                                                        | 338 passed                                                   |
| Security (`tests/security`)                                                                         | 248 passed                                                   |
| Student and ops                                                                                     | 21 passed (+ rehearsal skipped without a backup)             |
| Database, each file in its own process (18 files)                                                   | all pass, including the 10-migration reverse rollback chain  |
| Staging, real services (`claim-flow` 7, `guardian-flow` 4, `notify-worker` 9, `token-revocation` 1) | 21 passed                                                    |
| Production restore rehearsal (real backup, 10 migrations)                                           | 5 passed                                                     |
| Production build (`next build`, Turbopack)                                                          | passes (rebuilt after the last change, see the final report) |

Not run: the Playwright end-to-end suite `tests/e2e` (needs a signed-in staging fixture), live provider calls.
