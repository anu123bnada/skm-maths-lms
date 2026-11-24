# Technical handover

For the developer who takes over. Read `AGENTS.md`, `docs/architecture.md`, `docs/database.md` too. Status words follow the README legend.

## 1. Stack and shape

Next.js 16 (App Router, Turbopack, `proxy.ts` instead of middleware), React 19, TypeScript, Tailwind 4, Supabase (Postgres + RLS,
Auth with Google, Storage), Vercel hosting (region sin1). **Read `node_modules/next/dist/docs/` before changing framework behaviour: this Next
version differs from older tutorials.** Three portals: public `/`, student `/student`, admin `/admin` (roles `student`, `staff`, `admin`).
The **database is the security boundary**: every rule lives in RLS, column guards or SECURITY DEFINER functions, never only in the UI.

| Folder                | Contents                                                                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app`             | Routes (`(public)`, `student`, `admin`, `claim`, `report`, `api`)                                                                      |
| `src/lib`             | Server logic: `auth`, `supabase`, `admin`, `student`, `billing`, `content`, `practice`, `claims`, `guardian`, `notify`, `spreadsheet`  |
| `src/i18n`            | Sinhala/English dictionaries; admin text catalogue in `src/lib/admin/catalogue*.ts`                                                    |
| `supabase/migrations` | 28 hash-locked migrations; `supabase/rollbacks` down scripts (not part of the chain); `seed.sql` (staging only), `seed.production.sql` |
| `tests`               | `db` (PGlite), `security`, `ops`, `student`, `staging` (real project), `e2e` (Playwright)                                              |
| `scripts`             | `check-migrations`, `check-linked-project`, `deploy-smoke`, `prod-backup`, `verify-staging`, others                                    |
| `docs`                | Architecture, database, security review, runbooks, notifications, release evidence, this pack                                          |

## 2. Environments

|                  | Production                                              | Staging                                    |
| ---------------- | ------------------------------------------------------- | ------------------------------------------ |
| Supabase project | `ctvnujodzwxbbtjwcogg` (`sk-maths-lms`, ap-northeast-1) | `guppmkgohsmzgcyefzti`                     |
| App              | https://skm-maths-lms.vercel.app (auto-deploys `main`)  | none hosted; run locally with `.env.local` |
| Data             | real (1 admin, 1 student)                               | synthetic only (names start `TEST`)        |
| Messaging        | off (`NOTIFY_MODE`, `NOTIFY_LIVE` unset)                | `NOTIFY_MODE=mock` for tests               |

**Never** point a preview deployment at production; never run `supabase/seed.sql` on production. Check the target before any database command:
`node scripts/check-linked-project.mjs --expect <ref> --not <other ref>` or use `--remote=<ref>` explicitly. Staging's dashboard labels itself "production"
in CLI output; trust the project **ref**.

## 3. Everyday commands

```powershell
npm run dev                      # local server (set NEXT_PUBLIC_SITE_URL if not :3000)
npm run verify                   # format, migration check, lint, types, tests, production build
node node_modules/vitest/vitest.mjs run tests/db/<file>.test.ts   # database tests, one file per process (memory)
STAGING_E2E=1 NOTIFY_MODE=mock node --env-file=.env.local node_modules/vitest/vitest.mjs run tests/staging
node scripts/deploy-smoke.mjs https://skm-maths-lms.vercel.app --expect-commit <sha>
```

Memory note: PGlite and `next build` are memory hungry; run database test files one per process and close other heavy apps.

## 4. Database and migrations

Naming: `<UTC timestamp>_a<NN>_<snake_case>.sql`. Applied migrations (28, all hash-locked) are never edited. New changes: add a file, give it a rollback in
`supabase/rollbacks`, add behavioural tests, apply to **staging** (`npx supabase db push --remote`), run `npm run check:migrations -- --lock`.
Production: dry-run first (`--remote=<ref> --dry-run`), backup (document 07), then apply; migrate **before** deploying code that needs it.
Every new table needs RLS, explicit revokes/grants, policies, `updated_at` trigger, audit trigger for personal/money data. The restrictive policy
`token_not_revoked` must exist on every public table (a test fails if a new table lacks it: copy the DO block pattern in migration 10).
Paid access = active student + active unexpired enrolment + a `paid` or `waived` invoice for the month; never grant it any other way.

## 5. Security model (summary; full text in `docs/security-review.md`)

- Roles live in `profiles.role`; helpers `private.is_staff()`, `private.is_admin()`, `private.current_app_role()`.
- Students read only their own rows; staff/admin by role; lesson files and slips via signed URLs after a database check.
- Service-role key is server-only and used in a short reviewed list: contact form, claim/guardian services, notification outbox and worker, delivery
  webhook, session revocation. `tests/security/source-audit.test.ts` fails if another file imports it.
- One-time codes and links are stored only as hashes; links shown once; the worker generates a fresh link at send time.
- **Token revocation:** after a guardian-verified password reset, `revoke_user_sessions` deletes Auth sessions and records `credential_resets`; the restrictive
  policy refuses older access tokens at PostgREST and Storage. Tested on real PostgREST.
- Spreadsheet uploads are untrusted: `src/lib/spreadsheet/xlsx.ts` (limits enforced while inflating; macros, external links, DTDs rejected; formulas never evaluated).

## 6. Identity, marks and notifications (the newest modules)

- Identity: `admin_create_student` makes a student with a permanent id and no login; the claim service creates the login with that same id
  (`begin_student_claim` → Auth admin `createUser({id})` → `complete_student_claim`); `complete_claimed_profile` records consent once.
- Marks: `results` has assessment type, status, pass mark, feedback, revision trail; ranks are stored for monthly/term only (`src/lib/admin/ranks.ts`).
- Notifications (`docs/notifications.md`): jobs in `notification_outbox`, worker `src/lib/notify/worker.ts`, endpoint `/api/cron/notifications`
  (Bearer `CRON_SECRET`), webhooks `/api/webhooks/notify/{whatsapp,email,sms}` (signature checked first), adapters in `live-adapters.ts`
  (**never run live**). Switch: `NOTIFY_LIVE=1` plus all of a channel's credentials.

## 7. Releasing

1. Branch from `main`; commit small; `npm run verify`.
2. If the database changes: staging first, tests, then the production procedure in `docs/production-migration-runbook.md` and `docs/production-release-gate.md`.
3. Merge to `main`; push (no force); wait for Vercel; `deploy-smoke --expect-commit`.
4. Roll back code first with `git revert`; database down scripts only if needed (document 07).

Release history for this handover: `8919dfc` (before) → `eb95a15` (identity, paper class, import, notification worker, token revocation, ten migrations).

## 8. Known issues and technical debt

See document 08 for features. Technical: `next build` and PGlite need ~1 GB free memory; tests under `tests/e2e` were not run in the final pass; page titles are
English in Sinhala mode; Agent-era hand-off notes in `docs/handoffs` and `docs/agents` are history, not instructions; some admin Sinhala strings are matched by
exact English text in `catalogue*.ts` (a new English string without an entry shows in English, and a test lists the labels the shared components render).

## 9. Accounts and ownership (fill in)

| Service                                         | Account holder | Recovery contact | Two-step on? |
| ----------------------------------------------- | -------------- | ---------------- | ------------ |
| GitHub `anu123bnada/skm-maths-lms`              |                |                  |              |
| Vercel project                                  |                |                  |              |
| Supabase org (production and staging projects)  |                |                  |              |
| Google Cloud OAuth client (sign-in)             |                |                  |              |
| Domain registrar (if any)                       |                |                  |              |
| SMS / WhatsApp / email providers (when created) |                |                  |              |

## 10. Where to start when something breaks

| Symptom                          | Look at                                                                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------- |
| Site down                        | Vercel deployments, `/api/health?deep=1`                                                     |
| Cannot sign in with Google       | Supabase Auth URL configuration, Google OAuth redirect list                                  |
| A student sees nothing           | Their status (`active`), enrolment, the month's invoice (`paid`/`waived`), `published` flags |
| Messages "skipped"               | Expected until providers exist: Admin → Notifications shows the reason                       |
| After a migration the app errors | Revert the code first; compare `docs/production-release-gate.md` recovery plan               |
