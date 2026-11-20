# AGENTS.md: rules for every Claude Code session on this repository

Ten sessions work on this codebase at the same time, each in its own Git worktree. Read this
whole file before changing anything, then read your brief in `docs/agents/`. The audit,
dependency plan and release gates are in [docs/release-plan.md](docs/release-plan.md).

Release target: **Sunday 22 November 2026, 08:00 Sri Lanka time (02:30 UTC).**

## 1. The project in one paragraph

Website and LMS for Supun Karunarathne Mathematics (Grades 6–11, Sri Lanka). Next.js 16 App
Router, React 19, TypeScript, Tailwind 4, Supabase (Postgres + RLS, Auth with Google, Storage).
Sinhala is the default language, English the second. Three portals: public (`/`), student
(`/student`), admin (`/admin`, roles `staff` and `admin`). The database is the security
boundary: every rule is enforced by RLS, column guards or SECURITY DEFINER functions, never only
in the UI. Read `docs/architecture.md` and `docs/database.md` for the details.

## 2. Agents, worktrees and ownership

| Agent | Role                              | Branch                      | Folder (Windows)                                           | Dev port |
| ----- | --------------------------------- | --------------------------- | ---------------------------------------------------------- | -------- |
| 01    | Release lead, integration, schema | `main`                      | `C:\Users\vehiv\Desktop\supun-karunarathne-maths-lms`      | 3000     |
| 02    | Authentication                    | `agent/02-auth`             | `C:\Users\vehiv\Desktop\skm-worktrees\02-auth`             | 3002     |
| 03    | Student LMS                       | `agent/03-student-lms`      | `C:\Users\vehiv\Desktop\skm-worktrees\03-student-lms`      | 3003     |
| 04    | Teacher admin                     | `agent/04-teacher-admin`    | `C:\Users\vehiv\Desktop\skm-worktrees\04-teacher-admin`    | 3004     |
| 05    | Learning content                  | `agent/05-learning-content` | `C:\Users\vehiv\Desktop\skm-worktrees\05-learning-content` | 3005     |
| 06    | Payments                          | `agent/06-payments`         | `C:\Users\vehiv\Desktop\skm-worktrees\06-payments`         | 3006     |
| 07    | O/L Practice Hub                  | `agent/07-practice-hub`     | `C:\Users\vehiv\Desktop\skm-worktrees\07-practice-hub`     | 3007     |
| 08    | Public website                    | `agent/08-public-website`   | `C:\Users\vehiv\Desktop\skm-worktrees\08-public-website`   | 3008     |
| 09    | Security and QA                   | `agent/09-security-qa`      | `C:\Users\vehiv\Desktop\skm-worktrees\09-security-qa`      | 3009     |
| 10    | DevOps and deployment             | `agent/10-devops`           | `C:\Users\vehiv\Desktop\skm-worktrees\10-devops`           | 3010     |

Run your dev server on your port: `npm run dev -- -p 30NN`.

### File ownership

You may edit only the files your agent owns, plus new files inside your own folders. If you need
a change in someone else's file, write it up in your hand-off note (section 6) and tell the user;
do not make it yourself.

| Owner | Files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01    | `AGENTS.md`, `CLAUDE.md`, `docs/release-plan.md`, `docs/agents/**`, `supabase/migrations.lock.json`, `supabase/seed.sql`, `src/i18n/dictionaries.ts`, `src/i18n/modules/index.ts`, `src/i18n/modules/define.ts`, `src/lib/routes.ts` (structure; see 4.2), `src/components/site/portal-shell.tsx`, `src/components/site/placeholder-page.tsx`, `src/components/ui/**`, `src/app/layout.tsx`, `src/app/globals.css`, `package.json`, `package-lock.json`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.mts`, `scripts/check-migrations.mjs`, `scripts/verify-staging.mjs`, `scripts/generate-placeholder-pages.mjs`, `src/lib/env.ts`, `docs/architecture.md`, `docs/database.md` |
| 02    | `src/app/auth/**`, `src/app/(public)/login/**`, `src/app/(public)/register/**`, `src/lib/auth/**`, `src/lib/supabase/**`, `src/proxy.ts`, `src/app/admin/staff/**`, `src/i18n/modules/auth.ts`, `docs/staging.md` sections 4–5                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 03    | `src/app/student/(portal)/**` except `lessons`, `assessments`, `payments`, `practice`; `src/app/student/onboarding/**`; `src/components/student/**`; `src/lib/student/**`; `src/i18n/modules/student-lms.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 04    | `src/app/admin/**` except `lessons`, `assessments`, `payments`, `fee-plans`, `practice`, `staff`; `src/components/admin/**`; `src/lib/admin/**`; `src/i18n/modules/teacher-admin.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 05    | `src/app/admin/lessons/**`, `src/app/admin/assessments/**`, `src/app/student/(portal)/lessons/**`, `src/app/student/(portal)/assessments/**`, `src/lib/content/**`, `src/components/content/**`, `src/i18n/modules/content.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 06    | `src/app/admin/payments/**`, `src/app/admin/fee-plans/**`, `src/app/student/(portal)/payments/**`, `src/lib/billing/**`, `src/components/billing/**`, `src/i18n/modules/payments.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 07    | `src/app/student/(portal)/practice/**`, `src/app/admin/practice/**`, `src/app/(public)/practice/**` (if built), `src/lib/practice/**`, `src/components/practice/**`, `src/i18n/modules/practice.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 08    | `src/app/(public)/**` except `login`, `register`, `practice`; `src/components/site/**` except `portal-shell.tsx` and `placeholder-page.tsx`; `src/lib/public-*.ts`, `src/lib/contact.ts`, `src/lib/site.ts`; `src/app/{sitemap,robots,opengraph-image,not-found}.*`; `public/**`; `src/i18n/modules/website.ts`                                                                                                                                                                                                                                                                                                                                                                          |
| 09    | `tests/e2e/**`, `tests/security/**`, `docs/security-review.md`, `docs/qa/**`. New tests for any module go under `tests/`, never into another agent's source folder                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 10    | `.github/**`, `docs/deployment.md`, deployment config files (`vercel.json` etc.), `scripts/deploy-*`, `.nvmrc`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

Existing strings in `src/i18n/dictionaries.ts` belong to 01. Add new UI strings to your module
file in `src/i18n/modules/` (`t.auth`, `t.studentLms`, `t.teacherAdmin`, `t.content`,
`t.payments`, `t.practice`, `t.website`). If you must change an existing string, ask 01.

Shared helpers owned by someone else (for example `src/lib/admin/form.ts`) may be **used** by
anyone. Changing their signature needs the owner and 01.

## 3. Git rules

- Work only in your own worktree folder and on your own branch. Never open another agent's folder.
- Commit small, focused commits with clear messages. Commit before you finish a turn.
- **Forbidden:** `git push --force`, `git reset --hard`, `git clean`, `git checkout -- <path>` or
  `git restore` on files you did not change in this session, `git rebase` of anything already
  committed, `git branch -D`, `git worktree remove`, `git stash drop/clear`, deleting other
  agents' branches, editing `.git` by hand, `--no-verify`.
- To pick up integrated work, merge main into your branch: `git merge main`. Resolve conflicts
  only in files you own; for anything else stop and tell the user.
- Only Agent 01 commits to `main`, by merging agent branches (`git merge --no-ff`).
- There is no remote yet. Do not add one or push anywhere; Agent 10 sets that up with the user.

## 4. Shared interfaces

### 4.1 Database and schema changes

- The 10 migrations listed in `supabase/migrations.lock.json` are **applied to the shared
  Supabase project** (ref `guppmkgohsmzgcyefzti`). Never edit, rename or delete them.
- New migration files are named `<UTC timestamp YYYYMMDDHHMMSS>_a<NN>_<snake_case>.sql`, for
  example `20261119103000_a06_invoice_generation.sql`. Use the real current UTC time.
- A migration may only create or alter objects your module owns. Altering a table owned by
  another module (see the release plan) needs 01's agreement in writing in your hand-off.
- Every new table needs: RLS enabled, explicit `revoke ... from anon, authenticated` then the
  minimum `grant`, policies, `updated_at` trigger, audit trigger if it holds personal or money
  data, and behavioural tests in `tests/db/` using the PGlite harness. Follow the style of
  `20261118000100_onboarding_enrollment.sql` and `tests/db/onboarding.test.ts`.
- **Only Agent 01 applies migrations to Supabase** (`supabase db push`), after merging, and then
  runs `npm run check:migrations -- --lock`. Agents never run `supabase db push`,
  `supabase db reset`, `supabase migration repair`, or SQL that writes to the shared project.
- If `npm run check:migrations` says your migration sorts before an applied one, rename your
  (not yet applied) file to the current UTC time.

Existing access functions to reuse, not rewrite (see `docs/database.md`):
`private.is_staff()`, `private.is_admin()`, `private.student_is_enrolled(student, class)`,
`private.student_has_class_access(student, class, month)`, `private.can_access_lesson(lesson)`,
`public.start_attempt`, `public.submit_attempt`, `public.request_enrollment`,
`public.search_students`. Paid access requires an active student, an active and unexpired
enrolment, and a `paid` or `waived` invoice for that month. **Never grant paid access any
other way.**

### 4.2 Routes

`src/lib/routes.ts` is the single route registry. You may change only the lines of routes your
module owns (for example flip `status: "placeholder"` to `"live"`, adjust `tables`). Need a new
route? Ask 01; routes for the Practice Hub (`student.practice`, `admin.practice`) already exist.
A test checks every route has a `page.tsx`.

### 4.3 Server code

- Server-only modules start with `import "server-only"`.
- Read data with the per-request client from `src/lib/supabase/server.ts`, under RLS. The
  service-role client (`src/lib/supabase/admin.ts`) is for narrowly reviewed cases only, and
  any new use must be listed in your hand-off for 09 to review.
- Guards: `requireStudent()` in `src/lib/student/session.ts`; `requirePortal("admin")` and
  `requireAdmin()` in `src/lib/auth/session.ts`; `actionContext()` in `src/lib/admin/guard.ts`
  for admin server actions. Call them in every page **and** every server action.
- Validate all input on the server (see `src/lib/admin/validation.ts`), return error codes, and
  translate them for the user.

### 4.4 Cross-module data

| Provided by | Interface                                                                                              | Used by                         |
| ----------- | ------------------------------------------------------------------------------------------------------ | ------------------------------- |
| 06          | `src/lib/billing/summary.ts`: `getStudentBillingSummary()` (outstanding invoices, this month's status) | 03 dashboard                    |
| 05          | `src/lib/content/student.ts`: `listLessonsForClass(classId)` with access flags                         | 03 class pages                  |
| 04          | announcements, attendance, results tables filled through admin screens                                 | 03 notices, attendance, results |
| 02          | `getSessionProfile()`, role helpers in `src/lib/auth/**`                                               | everyone                        |

Until the provider merges, consumers code against the function name and type above and show an
empty state. Agree type changes in the hand-off notes.

## 5. Definition of done for a branch

1. `npm run verify` passes in your worktree (format, migration check, lint, types, tests, build).
2. New database behaviour has PGlite tests; new pure logic has unit tests.
3. You have opened every screen you changed in the browser at your port, in Sinhala and English,
   at phone width, signed in as the right role when that was possible. Say exactly what you
   could and could not check; never claim a flow works if you did not run it.
4. No secrets in code, logs, commits or screenshots. `.env.local` is never committed.
5. Docs updated where behaviour changed (your module's section in `docs/architecture.md` is
   proposed in your hand-off; 01 merges it).
6. Hand-off note written (section 6) and committed.

## 6. Hand-off note

Keep `docs/handoffs/<NN>-<slug>.md` in your branch up to date with:
status (in progress / ready to merge), what was built, how it was verified (commands, screens,
accounts used), what was **not** verified, migrations added, interfaces provided or changed,
requests for other agents, known issues. When it says **ready to merge**, tell the user, who
relays it to Agent 01.

## 8. Feature freeze (release week)

- **Saturday 21 November 2026, 12:00 Sri Lanka time: feature freeze.** After it, a branch may
  contain only: critical bug fixes, security fixes, tests, documentation, content, and
  deployment configuration. Anything else waits until after launch (list it in your hand-off).
- Every post-freeze change needs a hand-off note saying why it is critical and what it was
  tested against. Agent 01 refuses merges that add features after the freeze.
- Production is separate from staging: never run `supabase/seed.sql` on production (use
  `supabase/seed.production.sql`), never put TEST data in production
  (`npm run verify:no-test-data` must pass against it), and never point a preview deployment
  at the production project. Procedure: docs/production-migration-runbook.md.

## 7. Credentials and data

- `.env.local` in each worktree holds the staging keys. Never print, paste, commit or log a key,
  and never put the secret key in a `NEXT_PUBLIC_` variable.
- The staging project is shared. Create test data only through the app's own screens, with
  names starting `TEST `, and never delete data you did not create.
- Do not enter real student data. Do not invent results, testimonials, fees or credentials for
  the public site.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
