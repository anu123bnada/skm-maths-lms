# Release blocker register

Owner: Agent 01. Target: Sunday 22 November 2026, 08:00 Asia/Colombo.
Updated: Friday 20 November 2026, ~06:00 Sri Lanka time. `main` passes `npm run verify` (629 tests) and 238/238 browser tests.

Status values: **OPEN** (blocks release), **WAITING** (blocked on a named person), **ACCEPTED**
(known limitation, release may proceed), **CLOSED** (done, evidence linked).

## Release gates

| Gate                                                                                    | State                                  | Evidence                                                                                                                                     |
| --------------------------------------------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Format, lint, types                                                                     | PASS                                   | `npm run verify` steps, 19 Nov                                                                                                               |
| Unit, DB and security tests                                                             | PASS: 629/629 (38 files)               | `npm run verify` (maxWorkers 2), 20 Nov                                                                                                      |
| Production build                                                                        | PASS                                   | `npm run verify`, 20 Nov                                                                                                                     |
| Migrations                                                                              | PASS: 18 applied to staging and locked | each pushed after a dry run; latest `20261119234012_a01_slip_orphan_cleanup.sql`                                                             |
| Staging verification                                                                    | PASS: 31 checks, 0 failed              | `npm run verify:staging` (anon RLS on all private tables and new RPCs, buckets, Google provider)                                             |
| Browser: public site, access control, i18n, a11y (axe), phone                           | PASS: 238/238                          | Playwright on a production build with staging data (incl. the published TEST class), desktop Chrome + Pixel 7, 20 Nov                        |
| Secret scanning                                                                         | PASS                                   | `deploy-secret-scan.mjs` with the real staging secret: not in the browser bundle                                                             |
| Runtime dependency audit                                                                | PASS: 0 vulnerabilities                | `npm audit --omit=dev`                                                                                                                       |
| Real Google login and onboarding                                                        | PASS (Agent 02)                        | Agent 02 hand-off 4b233f0: Google sign-in, Grade 10 onboarding, session persistence and logout on staging. Staging shows that student record |
| Student/admin browser flows, payments, protected content, practice scoring in a browser | PASS on staging (see acceptance run)   | Real Google sign-in for both accounts in the built-in browser; every step confirmed in the database                                          |
| Production HTTPS and smoke tests                                                        | NOT RUN                                | No production deployment yet (B6, B7)                                                                                                        |

**The application is not production-ready until every row above is PASS.**

## Security defects (docs/security-review.md)

| ID                                                          | Severity | State                                | Fix                                                                                             | Proof                                                                    |
| ----------------------------------------------------------- | -------- | ------------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| DEFECT-001 deactivated account keeps paid access            | Medium   | CLOSED                               | `20261119131536_a01_security_hardening.sql`: `student_is_enrolled()` requires an active profile | `tests/security/isolation.test.ts`; confirmed on staging (function body) |
| DEFECT-002 duplicate bank references                        | Medium   | CLOSED                               | a06: unique live bank reference (case-insensitive)                                              | `tests/security/payments.test.ts`; index present on staging              |
| DEFECT-003 unlimited pending slips                          | Low      | CLOSED                               | a06: one pending payment per invoice                                                            | same                                                                     |
| DEFECT-004 slip path in another student's folder            | Medium   | CLOSED                               | a06: insert guard requires `<own id>/<file>`                                                    | same (incl. `..` and sub-folder attempts)                                |
| DEFECT-005 CSP/HSTS                                         | Low      | CLOSED (with accepted residual, B12) | CSP in `next.config.ts`; HSTS in `vercel.json`                                                  | `tests/security/source-audit.test.ts`; header seen on the running build  |
| DEFECT-006 open redirect                                    | Medium   | CLOSED                               | `safeRedirectPath` re-checks after normalising                                                  | `source-audit.test.ts` fuzz cases; E2E callback test                     |
| DEFECT-007 server-only marker                               | Low      | CLOSED                               | `import "server-only"` in `supabase/server.ts`                                                  | `source-audit.test.ts`                                                   |
| Integration finding: 5 private functions executable by anon | Low      | CLOSED                               | same a01 migration                                                                              | `schema-audit.test.ts`; confirmed on staging                             |
| Over-payment / double verification                          | Low      | CLOSED                               | a06: amount ≤ outstanding balance; verification only on open invoices                           | `payments.test.ts` "over-approval is impossible"                         |

No open critical or high findings.

## Blockers

| #   | Blocker                                                                                                                                                      | Owner                                 | State                                 | Next action                                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | No admin account exists                                                                                                                                      | **User** + 01                         | WAITING                               | User confirms which Google account becomes the first admin; 01 promotes it on staging (audited) and verifies `/admin`                                                                               |
| B2  | Signed-in flows untested in a browser (onboarding, enrolment, payment + approval, paid/unpaid lessons, PDF access, practice scoring, marking, admin screens) | **User** decision, then 01/09         | WAITING                               | Either the user signs in with a test Google account in the built-in browser, or approves creating `test-…` password accounts on **staging only** for Agent 09's signed-in E2E helper                |
| B3  | Agent 02 (auth) branch not merged: staff & roles screen, refused-session handling, last-admin guard                                                          | Agent 02                              | WAITING                               | Agent 02 delivers a final tested commit. Its migration `20261118115959_a02_admin_guards.sql` now sorts **before** applied migrations and must be renamed to a current UTC timestamp (AGENTS.md 4.1) |
| B4  | Bank details not entered: students are shown no account to pay into                                                                                          | **User** (admin)                      | WAITING on B1                         | Admin → Payments → "Bank details for students" (screen added 19 Nov)                                                                                                                                |
| B5  | Public content: teacher bio, contact details, social links, classes, fees, timetable                                                                         | **User**                              | WAITING on B1                         | Enter through Admin. The site shows empty states, never invented content                                                                                                                            |
| B6  | No GitHub repository or Vercel project                                                                                                                       | **User** (accounts) + Agent 10        | OPEN                                  | docs/deployment.md §2                                                                                                                                                                               |
| B7  | No production Supabase project, production Google OAuth client or domain                                                                                     | **User** (accounts) + 01 (migrations) | OPEN                                  | docs/deployment.md §4–6. Production migrations follow §7, separately from staging Production migration steps: docs/production-migration-runbook.md.                                                 |
| B8  | Online papers/quizzes (assessments) not built                                                                                                                | 05                                    | ACCEPTED for launch                   | Routes stay guarded placeholders, hidden from navigation. Practice Hub covers self-study                                                                                                            |
| B9  | Sinhala text not proofread by a native speaker                                                                                                               | **User**                              | OPEN (non-blocking for function)      | Review list to be produced by 08                                                                                                                                                                    |
| B10 | Email sign-ups enabled on staging                                                                                                                            | **User**                              | OPEN                                  | Supabase → Authentication → Providers → Email: disable sign-ups (keep enabled only if B2 uses password test accounts)                                                                               |
| B11 | Lesson videos: YouTube/Vimeo links are viewable by anyone holding the link                                                                                   | **User** decision                     | ACCEPTED unless a paid host is chosen | See docs/handoffs/05-learning-content.md                                                                                                                                                            |
| B12 | CSP allows inline scripts (`'unsafe-inline'`) because the App Router emits inline bootstrap scripts                                                          | 01                                    | ACCEPTED (low)                        | Nonce-based CSP would force every page dynamic; revisit after launch                                                                                                                                |
| B13 | No online payment gateway                                                                                                                                    | **User** decision                     | ACCEPTED                              | Bank transfer + slip verification is complete; a gateway needs a merchant account                                                                                                                   |

## Merge log (19 Nov)

| Branch                                                              | Agent | Merge commit | Result                                                   |
| ------------------------------------------------------------------- | ----- | ------------ | -------------------------------------------------------- |
| `claude/production-release-prep-b7ab7c` (2285b4c)                   | 10    | c49f20c      | clean                                                    |
| `claude/security-qa-tests-cab5ca` (8d6dc42)                         | 09    | 7987a1e      | clean; 13 tests updated after later merges (see 2a2b4aa) |
| `claude/learning-content-storage-3e07f0` (6ddb020)                  | 05    | f4f83a7      | clean                                                    |
| `claude/payments-billing-system-70da2d` (fed8f96, includes e962fcb) | 06    | 66779d0      | clean                                                    |
| `claude/teacher-admin-features-1cbd10` (7065f6d)                    | 04    | 25a336c      | `routes.ts` conflict resolved (route status flips)       |
| `claude/student-lms-pages-369ec9` (a46cf64)                         | 03    | 44248c2      | `routes.ts` conflict resolved                            |
| `claude/math-practice-hub-cfeb60` (4a3c438)                         | 07    | 236c22f      | `routes.ts` conflict resolved                            |
| `claude/math-academy-website-309da8` (980b2b5)                      | 08    | 37792e1      | clean                                                    |
| `claude/agent-02-auth-identity-cef02a`                              | 02    | not merged   | waiting (B3)                                             |

Uncommitted work left untouched: `AGENTS.md` in the Agent 09 worktree (an auto-generated Next.js block).

## Second integration round (20 Nov)

| Source   | Commit           | Result                                                                                                                                                                         |
| -------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Agent 05 | d7735a9          | Merged. Its edit to the **applied** a05 migration not taken (already covered by a01)                                                                                           |
| Agent 02 | 4b233f0          | Merged. Migration renamed `20261118115959` → `20261119154501` (it sorted before applied ones)                                                                                  |
| Agent 06 | e9c2657          | Merged. Its edit to the **applied** a06 migration shipped instead as `20261119165738_a06_payment_review_guards.sql` (row lock on approval, overpayment refusal, rejection cap) |
| Agent 04 | 05b9348, c0ff3e9 | Merged. Its Settings bank-details form is the single one; Agent 01's duplicate on /admin/payments removed                                                                      |
| Agent 03 | 150a846          | Merged (adapter file deleted; pages call Agent 05/06 directly)                                                                                                                 |
| Agent 08 | 0e4d2ce          | Merged                                                                                                                                                                         |
| Agent 09 | e843e61, d5e7278 | Merged; DEFECT tests flipped to the fixed state; both payment suites kept                                                                                                      |
| Agent 01 | 102e84f          | Found in signed-in testing: CSP `upgrade-insecure-requests` broke streamed pages on http; now https-only, with a regression test                                               |

Note for testers: streamed portal pages stay on "Loading…" in a **hidden** browser pane because the
browser pauses animation frames there; this is not an application fault.

## Staging end-to-end acceptance run (20 Nov, `guppmkgohsmzgcyefzti`, production build of `main`)

Real Google sign-in for both accounts in the built-in browser. Admin: `vehiview@gmail.com`. Student:
the Grade 10 test student. Every result below was also confirmed by querying the staging database.

| #   | Check                                                                                                                       | Result                                   |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 1   | First-admin bootstrap through the audited function, for the account the user named                                          | PASS (1 audit row)                       |
| 2   | /admin dashboard and /admin/staff; self-change refused in the UI                                                            | PASS                                     |
| 3   | Last-admin guard: demote and deactivate the only admin (rolled-back block)                                                  | PASS: both refused (`last_active_admin`) |
| 4   | Student sent away from /admin                                                                                               | PASS                                     |
| 5   | Admin creates TEST class (published), fee plan Rs. 100, two lessons (Nov, Dec)                                              | PASS                                     |
| 6   | Private PDF upload (signed upload URL, %PDF check, lesson folder) for both lessons; publish (`published_at` set by trigger) | PASS                                     |
| 7   | Practice Hub: topic and two MCQs created and published with answer keys                                                     | PASS                                     |
| 8   | Student requests a place → `pending` with history event                                                                     | PASS                                     |
| 9   | Admin sets student Active, approves enrolment (reviewer recorded)                                                           | PASS                                     |
| 10  | Admin issues Nov and Dec invoices; re-running Nov creates 0 (idempotent)                                                    | PASS                                     |
| 11  | Student sees TEST bank details and Rs. 200 outstanding                                                                      | PASS                                     |
| 12  | Over-payment (Rs. 150 on Rs. 100) refused                                                                                   | PASS                                     |
| 13  | Duplicate bank reference refused                                                                                            | PASS                                     |
| 14  | Valid slips accepted: pending, own folder, content hash; invoices `pending_review`                                          | PASS                                     |
| 15  | Before approval: Nov lesson locked with reason; its PDF route 404                                                           | PASS                                     |
| 16  | Practice quiz: one right, one wrong → server scored 1/2 (50%); answers and explanations shown only after submit             | PASS                                     |
| 17  | Admin opens slip via signed URL (200 PNG); same object without signature refused (400)                                      | PASS                                     |
| 18  | Admin approves Nov → invoice `paid`, `paid_at` set, reviewer from session                                                   | PASS                                     |
| 19  | Admin rejects Dec with reason → invoice back to `unpaid`                                                                    | PASS                                     |
| 20  | Student: Nov "paid" with receipt link, Dec re-uploadable, history shows rejection reason                                    | PASS                                     |
| 21  | Receipt page (invoice, student, class, month, payment, total, print button)                                                 | PASS                                     |
| 22  | Receipt for the unpaid Dec invoice                                                                                          | PASS (shows not-found; see finding F3)   |
| 23  | Nov lesson unlocked; PDF served through a signed URL from the private bucket (real `%PDF-` bytes)                           | PASS                                     |
| 24  | Dec lesson still locked, no file link; Dec PDF route 404; plain storage path 400                                            | PASS                                     |
| 25  | Signed PDF URL expires (400 at 73 s)                                                                                        | PASS                                     |
| 26  | Student portal at 360 px, Sinhala and English, no sideways scroll                                                           | PASS after fix F1                        |
| 27  | Google sign-in always offers the account chooser                                                                            | PASS after fix F2                        |

### Findings from the run

| ID  | Finding                                                                                           | State                                                                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | Student portal 131 px wider than the screen on phones (header)                                    | FIXED, d46e0bd                                                                                                                                                                                                                                                            |
| F2  | Google sign-in silently reused the browser's Google account; a second account could not be chosen | FIXED, f1ebcbc (`prompt=select_account`)                                                                                                                                                                                                                                  |
| F3  | Not-found student pages answered HTTP 200 (soft 404)                                              | FIXED: portal-wide loading screen removed; unpaid receipt now 404 on staging; guard test `tests/security/not-found-status.test.ts`                                                                                                                                        |
| F4  | Refused slip submissions left their upload in the bucket                                          | FIXED: over-payment refused before upload; database-refused submissions delete their own upload (storage rule: own, unreferenced files only). Verified on staging: file count unchanged after both refusals. Tests: `slip-cleanup.test.ts`, updated storage/schema audits |
| F5  | Written-answer practice marking by a teacher not exercised in the browser (DB tests only)         | OPEN, low                                                                                                                                                                                                                                                                 |

TEST data left on staging (remove before any real use of this project): class "TEST Grade 10 Mathematics
(staging)" (published), fee plan, two lessons with PDFs, practice topic and two questions, two invoices,
two payments and four slip files (two orphaned by refused submissions, F4), one practice attempt, TEST bank details.

## Admin quality pass (20 Nov)

| Item                                                                                        | Status                  | Evidence                                                                                                                               |
| ------------------------------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Directory search: full name, partial and case-insensitive name, admission no., email, phone | PASS                    | Staging, as admin: each returns the TEST student; no-match returns none                                                                |
| Directory filters: grade, batch (academic year), student status, combined                   | PASS                    | Staging, as admin                                                                                                                      |
| Find students by enrolment status and class                                                 | PASS                    | Directory links to the Enrolments lists (Waiting / Active with class filter / Paused / Cancelled), all 200                             |
| Guardian-phone search, payment/attendance/exam filters, saved views, CSV export             | NOT BUILT (post-launch) | `docs/admin-upgrade-plan.md` G2–G4; needs a reviewed migration                                                                         |
| Student 360° figures correct                                                                | PASS                    | Staging: Rs. 100 outstanding (Dec), Nov paid, practice 1/2 (50%), matching the acceptance run                                          |
| Student 360° permission-protected                                                           | PASS                    | Staff-only page; `tests/security/student-360.test.ts` (staff read all six sections, students none, visitors refused)                   |
| Student 360° linked to source screens                                                       | PASS                    | Attendance, Payments, Results, Practice links                                                                                          |
| Destructive actions confirm first                                                           | PASS                    | All delete forms confirm; enrolment Reject / Pause / Complete / Cancel now confirm (Cancel at the prompt left the enrolment unchanged) |
| Form validation, success and error messages                                                 | PASS (spot-checked)     | Class, fee plan, lesson, bank details, invoices, slip upload, verify / reject each showed a success or a specific error on staging     |
| Audit trail wording                                                                         | PASS                    | "created / updated" instead of "insertd"                                                                                               |
| Admin screens in Sinhala                                                                    | NOT BUILT (post-launch) | Admin pages are English; student and public pages are bilingual                                                                        |

## Launch gates for Sunday 22 Nov 08:00 (Sri Lanka)

Feature freeze: **Sat 21 Nov 12:00** (AGENTS.md section 8). Launch-ready is claimed only when every
row below is PASS with evidence. State at 20 Nov, 15:00 Sri Lanka time:

| Gate                                                                                    | State                                | Evidence or what is missing                                                                          |
| --------------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Production on HTTPS (Vercel project, domain or `*.vercel.app`)                          | NOT TESTED                           | Vercel project not created (owner)                                                                   |
| Production Supabase project, 18 migrations applied, production seed                     | NOT TESTED                           | Production project not created (owner); procedure ready: docs/production-migration-runbook.md        |
| Google OAuth on the production URL, real sign-in and onboarding                         | NOT TESTED                           | Production OAuth client and redirect URLs (owner). Staging flow: PASS                                |
| Payment flow on production (slip, verify, reject, receipt)                              | NOT TESTED                           | Needs production admin and real bank details. Staging flow: PASS (27 checks)                         |
| Access control on production (student/admin split, signed-out redirects, private files) | NOT TESTED                           | `verify-staging.mjs` and E2E can run against the production URL once it exists. Staging: PASS        |
| Production smoke test (`deploy-smoke.mjs`)                                              | NOT TESTED                           | Fails by design while public settings hold PLACEHOLDER; passes after the teacher enters real content |
| No TEST data or placeholders in production (`npm run verify:no-test-data`)              | NOT TESTED                           | Gate built and proven on staging (correctly FAILS there). Run on production after content entry      |
| No staging link when touching production (`scripts/check-linked-project.mjs`)           | READY                                | Tested; run before every production command                                                          |
| Full verify on the release commit                                                       | PASS (at `207af3f` plus this commit) | `npm run verify`, 632+ tests                                                                         |
| Browser suites on the release commit                                                    | PASS (238/238 at `9a442f6`)          | Re-run on the final commit before launch                                                             |

## Production database (project `ctvnujodzwxbbtjwcogg`, "sk-maths-lms") — 20 Nov 2026

Every command was preceded by `scripts/check-linked-project.mjs --expect ctvnujodzwxbbtjwcogg
--not guppmkgohsmzgcyefzti` (PASS each time). The CLI is linked back to staging afterwards.

| Step                                        | Result                    | Evidence                                                                                                                                                                             |
| ------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Target verified; project was empty before   | PASS                      | 0 public tables, 0 auth users, 0 buckets                                                                                                                                             |
| Migration plan reviewed                     | PASS                      | 18 files, in order. Only `drop` statements: replacing triggers/policies inside `20261118000100` (re-created in the same file); no data-destructive SQL                               |
| Apply 18 migrations                         | PASS                      | `db push --remote --yes`: 18 "Applying" lines, no error; `migration list`: 18 of 18 local = remote                                                                                   |
| Migration lock                              | PASS                      | `npm run check:migrations`: 18 applied (locked), 0 pending (same files as staging)                                                                                                   |
| Seed: `seed.production.sql` only            | PASS                      | 6 grades, academic year 2027 (current), **0** site settings, 0 classes/profiles/users                                                                                                |
| Schema identical to staging                 | PASS                      | Fingerprints compared: 43 tables with RLS, 111 policies, 144 indexes, 82 triggers, 4 buckets, table and function grants, SECURITY DEFINER search_path pinning: all identical         |
| Only differences                            | ACCEPTED                  | `public.rls_auto_enable()` and event trigger `ensure_rls` exist on production only: Supabase platform helper (auto-enables RLS on new tables), event-trigger function, no API grants |
| RLS and permissions (read-only audit)       | PASS                      | All 43 public tables have RLS; anonymous can read only the 12 public-content tables (grades, classes, fee plans, FAQs, …); zero public functions callable by anon                    |
| Storage policies and buckets                | PASS                      | avatars, lesson-files, payment-slips private; public-media only public; 3 payment-slips policies plus the unreferenced-file delete rule (identical to staging)                       |
| Live API as an anonymous visitor            | PASS                      | grades 200; profiles, students, invoices and `search_students` 401; `private` schema not exposed (406)                                                                               |
| No TEST data or placeholders (SQL check)    | PASS                      | 0 rows across 22 content, identity and storage tables; only the seed exists                                                                                                          |
| `npm run verify:no-test-data` (formal gate) | NOT TESTED                | Needs `.env.production.local` with the production secret key (owner, git-ignored)                                                                                                    |
| `verify-staging.mjs` against production     | NOT TESTED                | Same prerequisite                                                                                                                                                                    |
| Google sign-in provider                     | **FAIL (not configured)** | `/auth/v1/settings`: Google disabled                                                                                                                                                 |
| Email sign-up                               | **FAIL (still enabled)**  | Email provider on, sign-ups allowed; the app only offers Google                                                                                                                      |

### Owner actions to finish production (with exact values)

1. **Supabase → Authentication → Providers → Email:** turn off sign-ups.
2. **Google Cloud:** a separate production OAuth client. Authorised redirect URI:
   `https://ctvnujodzwxbbtjwcogg.supabase.co/auth/v1/callback`. Authorised JavaScript origin:
   `https://<production domain>`. Consent screen published (In production).
3. **Supabase → Authentication → Providers → Google:** paste that client's ID and secret.
4. **Supabase → Authentication → URL Configuration:** Site URL `https://<domain>`; redirect URL
   `https://<domain>/auth/callback` only (no localhost, no `*.vercel.app`).
5. **Vercel → Environment Variables (Production scope):** `NEXT_PUBLIC_SUPABASE_URL` =
   `https://ctvnujodzwxbbtjwcogg.supabase.co`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SECRET_KEY` (Sensitive), `NEXT_PUBLIC_SITE_URL` = `https://<domain>`. Redeploy after
   any change (the CSP is built from the Supabase URL at build time).
6. **Local `.env.production.local`** (git-ignored) with the same three Supabase values, so the
   formal gates can run. Do not paste keys into chat.

## Production deployment — 21 Nov 2026 (Sat 18:50 → 19:00 Sri Lanka)

Site: `https://skm-maths-lms.vercel.app` (Vercel, production). Release commit `013bbe3`.
Freeze (Sat 12:00) was in force: only Agents 02, 05, 09 and 10 were merged (security,
validation hardening, tests, deployment). Feature branches are **held** (table below).

| Gate                                                       | State                          | Evidence                                                                                                                       |
| ---------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Verify on release commit                                   | PASS                           | format, migration lock (18), lint, types, build; 656/656 tests in 4 batches (231 + 5 + 226 + 194)                              |
| GitHub CI on `013bbe3`                                     | in progress at time of writing | check `gh run list`                                                                                                            |
| Production deploys the release commit                      | PASS                           | `/api/health?deep=1`: commit `013bbe3`, env production, Supabase configured, server secret configured, Supabase Auth reachable |
| HTTPS, HSTS, security headers, CSP                         | PASS                           | `deploy-smoke.mjs`: **21/21**; HSTS max-age 63072000; CSP `connect-src`/`img-src` name only the production Supabase origin     |
| Browser bundle: no staging or secrets                      | PASS                           | 19 files scanned: staging ref absent, production ref present, no `sb_secret_`, no localhost                                    |
| Signed-out access control on production                    | PASS                           | `/student` and `/admin` redirect to `/login`; unknown page 404; auth callback without a code does not 5xx                      |
| Production database                                        | PASS                           | See "Production database" section above (18/18 migrations, seed, RLS, API probes)                                              |
| Real Google sign-in on production                          | **NOT TESTED**                 | Google provider reported enabled; needs the owner to sign in on the live site                                                  |
| First admin on production                                  | **NOT TESTED**                 | Needs the owner's first sign-in, then `bootstrap_first_admin(<email>)`                                                         |
| Real teacher content, bank details, classes, fees entered  | **NOT TESTED**                 | Owner, in Admin on production                                                                                                  |
| Payment flow on production (slip, verify, reject, receipt) | **NOT TESTED**                 | Needs real bank details + a test student                                                                                       |
| Paid vs unpaid lesson access on production                 | **NOT TESTED**                 | Needs a class, lesson, PDF and invoice on production                                                                           |
| `npm run verify:no-test-data` on production                | **NOT TESTED**                 | Needs `.env.production.local` (owner; git-ignored)                                                                             |
| Email sign-up disabled on production                       | **NOT TESTED**                 | Owner (Supabase → Authentication → Providers → Email)                                                                          |

### Branches held after the freeze (post-launch)

| Branch   | Change                                                         | Reason held              | Migration                                   |
| -------- | -------------------------------------------------------------- | ------------------------ | ------------------------------------------- |
| Agent 04 | Pending approvals, directory quick filters, qualifications CMS | Feature                  | no                                          |
| Agent 06 | Client-side amount warning, finance metrics, per-panel errors  | Feature                  | `20261120090000_a06_billing_metrics.sql`    |
| Agent 07 | Practice analytics denominators fix                            | Non-critical correctness | `20261120093500_a07_practice_analytics.sql` |
| Agent 03 | Page skeletons, quick links                                    | Feature                  | no                                          |
| Agent 08 | Logo drop-in, Register in mobile menu                          | Feature                  | no                                          |

None is merged, so no new migration is pending: production and staging both hold the 18 locked ones.

## Learning content (Agent 05 hand-off, commit 2df5e62) — 21 Nov 2026

`2df5e62` (tests + hand-off only, no source or migration change) merged as `fbe7ebd`.
Storage and paid-content authorization checks all PASS, so the feature is **not blocked**; the one
accepted limitation is video (below).

| Check                                                     | Result                      | Evidence                                                                                                                                                                                   |
| --------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Integrate 2df5e62                                         | PASS                        | Merged; progress-forgery tests included                                                                                                                                                    |
| Production `lesson-files` bucket private                  | PASS                        | `storage.buckets`: public=false (also avatars, payment-slips); only `public-media` public. Anonymous direct requests to `/object/public/…` and `/object/…` on production: HTTP 400         |
| Production storage policies: any unintended public access | PASS                        | Two `lesson-files` policies, both role `authenticated`: staff all; student read only through `private.can_access_lesson`. No `storage.objects` policy names `anon` or `public`             |
| Staging `.env.local` provisioned                          | PASS                        | Present; every staging flow ran with it                                                                                                                                                    |
| PDF upload by staff (signed upload URL, `%PDF-` check)    | PASS (staging)              | Acceptance run 20 Nov, checks 6 and 23                                                                                                                                                     |
| Signed download for a paid month; link expiry             | PASS (staging)              | Real `%PDF-` bytes via a signed URL; 400 after 73 s (checks 23, 25)                                                                                                                        |
| Denied: unpaid month                                      | PASS (staging)              | December lesson locked, no file link, file route 404, plain storage path 400 (checks 15, 24)                                                                                               |
| Denied: signed-out                                        | PASS (staging + production) | Lesson page and file route answer 307 to `/login?next=…` on production; direct storage URL with no token: 400 on both projects                                                             |
| Teacher publishes, student views, in a real browser       | PASS (staging)              | Lessons created and published through the admin screens; student saw November unlocked, December locked                                                                                    |
| Same flows on **production** with real content            | **NOT TESTED**              | No class, lesson or PDF exists on production yet (owner enters content); run after content entry                                                                                           |
| Paid video URLs not shown as securely protected           | PASS                        | UI and hand-off call PDFs "protected", never videos. Added a visible warning on the admin "Add a recording or link" form: videos are not access-controlled, anyone with the link can watch |
| No untested tokenized video system added during freeze    | PASS                        | None exists; only YouTube and Vimeo links are accepted                                                                                                                                     |
| Video access control                                      | **ACCEPTED LIMITATION**     | "Link secrecy" only; use Vimeo with embedding restricted to the site's domain for paid recordings. Tokenized hosting is post-launch                                                        |

## Production state at 22 Nov 2026, about 02:30 Sri Lanka time (commit aadcba2)

Verified on https://skm-maths-lms.vercel.app (built-in browser, admin signed in with Google):

| Item                                                              | Result                                               |
| ----------------------------------------------------------------- | ---------------------------------------------------- |
| Deployed commit = `main` = `aadcba2`; smoke 21/21; local build OK | PASS                                                 |
| Google sign-in on the canonical URL, `/admin` for the admin       | PASS (Supabase Site URL fixed by the owner)          |
| Admin session survives reloads and a new deployment               | PASS (not yet tested across a full browser restart)  |
| Homepage hero (Agent 08 component, owner's PNG), 1280 and 390 px  | PASS: image loads, aspect ratio 1.206, no overflow   |
| Sidebar: expanded by default, 17 items, toggle, tooltips, drawer  | PASS                                                 |
| Admin motion, KPI count-up, Sinhala/English admin screens         | PASS (English remains on a few untranslated strings) |
| Student sign-in, onboarding, slip upload, approval, PDF access    | NOT TESTED on production                             |
| Real class, fee plan, bank details, lesson/PDF                    | NOT CONFIGURED (owner must supply real data)         |
| Independent-device access over mobile data                        | NOT TESTED (owner)                                   |

Agent 08's other commits (live-feature badges on the homepage, logo drop-in, Register in the
mobile menu) were NOT merged: the badges would claim features are available that have not been
verified on production. Only the hero commit `e70e73c` was integrated (cherry-picked).
