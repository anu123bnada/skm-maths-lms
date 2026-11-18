# Release plan: audit, dependencies and gates

Owner: Agent 01. Target: **Sunday 22 November 2026, 08:00 Sri Lanka time.** Last updated
18 November 2026.

## 1. Audit of the repository (18 November 2026)

Evidence: `git log`, the route registry, `npm run verify` locally, and
`npm run verify:staging` against project `guppmkgohsmzgcyefzti`.

### Built and tested locally

| Area                                                                                                                                                                                                     | State                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Public website: 14 routes (home, about, classes, grade pages, timetable, results, resources, contact, FAQ, gallery, register, login, privacy, terms)                                                     | Built. Contents come from the database; empty states when there is none |
| Admin: classes and timetable, fee plans, website content (FAQs, testimonials, gallery), messages, settings, students (search, profile, status, notes, audit trail), enrolments (review, expiry, history) | Built                                                                   |
| Student: onboarding with guardian consent, dashboard, my classes, browse classes, enrolment requests, profile (read-only)                                                                                | Built                                                                   |
| Database: 35 tables, RLS on all, column guards, audit triggers, access functions, attempt scoring RPCs, storage buckets and policies                                                                     | Written; 63 behavioural DB tests on PGlite                              |
| Checks                                                                                                                                                                                                   | 145 tests, lint, types, format and build pass locally                   |

### Verified on staging (`guppmkgohsmzgcyefzti`)

- All 10 migrations applied (latest one detected).
- Anonymous visitors are refused on profiles, students, guardians, enrolments, invoices,
  payments, contact messages, audit logs and `search_students()`; drafts are hidden.

### Staging problems found

| Problem                                                                                  | Status                                                                                       |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL` in `.env.local` ended in `/rest/v1/`, so every request failed | **Fixed** in `.env.local`; the app now also reduces the URL to its origin (`src/lib/env.ts`) |
| Seed data not applied: no grades, no academic year, so onboarding cannot work            | **Open (user)**: run `supabase/seed.sql` in the SQL Editor                                   |
| Google sign-in provider disabled                                                         | **Open (user + 02)**: docs/staging.md section 4                                              |
| Email sign-up provider enabled; the app offers Google only                               | **Open (user)**: disable it                                                                  |
| `SUPABASE_SECRET_KEY` not in `.env.local`: contact form disabled, storage not checkable  | **Open (user)**                                                                              |
| No admin account yet                                                                     | **Open (user)**: docs/staging.md section 5, after Google works                               |

### Never verified anywhere

Google sign-in, every signed-in screen, uploads, any deployment. Nothing has been hosted.

### Missing functionality

| Module              | Missing                                                                                                                         | Schema exists?                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 02 Auth             | Google sign-in proven end to end; staff and roles screen; last-admin protection; session/expiry edge cases                      | Yes (`profiles.role`, admin-only column guard). Last-admin rule needs a migration     |
| 03 Student LMS      | Live classes, attendance, results, notices screens; editable contact details; billing and lessons on dashboard                  | Yes                                                                                   |
| 04 Teacher admin    | Attendance marking, results entry, live sessions, announcements (and notifications), audit log, dashboard figures               | Yes                                                                                   |
| 05 Learning content | Units, lessons, resources, file uploads (`lesson-files`), lesson viewer with progress, assessment builder, student paper-taking | Yes, including `start_attempt` / `submit_attempt`                                     |
| 06 Payments         | Monthly invoice generation, bank-slip upload, verification, waivers, receipts, student payments screen                          | Tables yes; invoice generation function no. Online gateway: no merchant account known |
| 07 O/L Practice Hub | Everything                                                                                                                      | **No**: new tables needed                                                             |
| 08 Public website   | Real content (owner), Sinhala proofreading, SEO/performance/accessibility pass                                                  | n/a                                                                                   |
| 09 Security & QA    | End-to-end tests (none exist), security review of RLS and server actions, staging test run                                      | n/a                                                                                   |
| 10 DevOps           | Git remote, hosting, production Supabase project, domain, backups, monitoring                                                   | n/a                                                                                   |

Other findings: `npm audit` reports 16 high-severity advisories in development tools only
(vitest/vite/typescript-eslint via `picomatch`); runtime dependencies have none.

## 2. Decisions needed from the owner (blocking dates in brackets)

1. **Payments**: manual bank transfer with slip upload only (assumed), or an online gateway such
   as PayHere (needs a merchant account and keys from the owner) [Thu 19, 18:00].
2. **Practice Hub access**: free for every registered student, or only for enrolled
   Grade 10–11 students (assumed: registered Grade 10–11 students, no payment) [Thu 19, 18:00].
3. **Hosting**: Vercel (recommended) and a GitHub repository [Thu 19, 12:00].
4. **Production Supabase project**: separate from staging (required) [Fri 20].
5. **Domain name** and who controls DNS [Fri 20].
6. **Real content**: teacher bio, contact details, fees, class times; Sinhala proofreader [Sat 21].

## 3. Dependency-aware plan

```
G1 staging foundation (seed, Google, admin)  ─┬─► 02 auth E2E ─► everyone's signed-in testing
                                               │
06 invoices + verification ───────────────────┼─► paid access works ─► 05 lesson viewer E2E ─► 03 dashboard
05 lessons/assessments authoring ─────────────┘
04 attendance/results/announcements ──────────────► 03 attendance/results/notices
07 practice schema ─► 07 admin bank ─► 07 student practice
10 hosting + CI ─► staging deployment ─► 09 E2E on the deployed URL ─► production
09 security review runs on every branch touching auth, RLS, payments or storage
```

Merge order (each one only after its gate in section 4): 10 (CI) → 02 → 06 → 05 → 04 → 03 →
07 → 08 continuously → 09 tests continuously.

### Timeline (Sri Lanka time)

| When           | Milestone                                                                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wed 18 evening | Worktrees ready; agents start. Owner completes staging setup (seed, Google, secret key, admin)                                                                                                                                  |
| Thu 19         | Wave 1: 02 auth E2E + staff screen; 06 schema and invoice generation; 05 authoring; 04 admin screens; 07 schema; 08 polish; 09 E2E harness and review of existing code; 10 remote, CI and staging deploy. First merges by 22:00 |
| Fri 20         | Wave 2: student-facing screens (03, 05 viewer, 06 student payments, 07 student practice). Continuous merges; staging deploy after each                                                                                          |
| Sat 21, 12:00  | **Feature freeze.** Only fixes after this. Full E2E on staging (09)                                                                                                                                                             |
| Sat 21, 20:00  | Production project, environment, migrations, seed, OAuth consent published                                                                                                                                                      |
| Sun 22, 06:00  | Go / no-go on the gate evidence                                                                                                                                                                                                 |
| Sun 22, 08:00  | Launch, or launch with the unfinished modules hidden                                                                                                                                                                            |

If time runs short, cut in this order (last first): P2 Practice Hub, live sessions, audit-log
screen → P1 online assessments, attendance, results, announcements → never cut P0: sign-in,
onboarding, enrolment, payments verification, lesson access, public site, security review.
Unfinished modules stay as their "not built yet" placeholder and are removed from navigation.

## 4. Release gates

| Gate                    | Passes when                                                                                                                                                                                   | Evidence                                        |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| G0 Infrastructure       | AGENTS.md, worktrees, migration lock, CI check on `main`                                                                                                                                      | This commit                                     |
| G1 Staging foundation   | `npm run verify:staging` has no FAIL; first admin exists; one Google sign-in done                                                                                                             | Script output in `docs/qa/`                     |
| G2 Merge (every branch) | `npm run verify` green on the branch **and** on `main` after merge; migrations applied to staging and locked; `verify:staging` still green; 09 sign-off for auth/RLS/payments/storage changes | Hand-off note + 01 merge commit                 |
| G3 Feature complete     | Every P0 and shipped P1 flow run on the **deployed staging URL** by 09, signed in as student, staff and admin                                                                                 | `docs/qa/e2e-staging.md` with dates and results |
| G4 Security             | No open critical/high finding; RLS tests for every table; secret key absent from browser bundles; storage access tested                                                                       | `docs/security-review.md`                       |
| G5 Production           | Separate prod project, migrations + seed applied, env vars set, OAuth consent published, domain on HTTPS, backups on, smoke test passed on the production URL, rollback steps written         | `docs/deployment.md` checklist, ticked          |

Nobody calls the system production-ready until G3, G4 and G5 have evidence.
