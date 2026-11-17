# Supun Karunarathne Mathematics

Website and learning management system for a Sri Lankan Grade 6–11 Mathematics class:
a public site, a student portal and an admin portal.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript 6 · Tailwind CSS 4 · shadcn/ui conventions · Supabase (Postgres, Auth, Storage).

- [docs/architecture.md](docs/architecture.md) — routes, public site, access control, design tokens, typography
- [docs/database.md](docs/database.md) — schema, RLS policies, storage, how to verify
- [docs/staging.md](docs/staging.md) — connecting a Supabase staging project, Google sign-in, checks

## Status

Phase 1 built the architecture and security foundation; Phase 2 built the public website;
Phase 3 built the admin screens that manage the website's content; Phase 4 built student
onboarding, class browsing and enrolment requests, and admin student and enrolment management.
Lessons, papers, payments and the rest are still placeholders. Be clear about what exists:

| Area                                                                                                                                                    | State                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Database schema, constraints, triggers (35 tables, 10 migrations)                                                                                       | **Written and tested** against in-process Postgres (PGlite). **Not yet applied to a real Supabase project.**                                                                                                                                                                         |
| Row Level Security, role model, storage policies                                                                                                        | **Written.** 55 behavioural database tests run as the real `anon` / `authenticated` roles. Storage policies apply cleanly but are **not behaviour-tested**.                                                                                                                          |
| Route structure for all three portals (51 routes + 2 auth handlers)                                                                                     | **Built.** Every portal route is access-controlled.                                                                                                                                                                                                                                  |
| Public website: 14 pages incl. 6 grade pages                                                                                                            | **Built.** Reads published classes, schedules, FAQs, testimonials, gallery and settings from Supabase under RLS; shows empty states until content exists. **The data queries have not run against a real database.**                                                                 |
| Contact form                                                                                                                                            | **Built**: server-validated, honeypot, in-memory rate limit, inserts with the service role. Shows a notice until `SUPABASE_SECRET_KEY` is set. **Never submitted to a real database.**                                                                                               |
| SEO: metadata, Open Graph image, sitemap, robots                                                                                                        | **Built.**                                                                                                                                                                                                                                                                           |
| Portal shells                                                                                                                                           | **Built**, with placeholder copy.                                                                                                                                                                                                                                                    |
| Admin content screens: classes, timetable, venues, fee plans, FAQs, testimonials, gallery, settings, messages                                           | **Built.** Every write goes through a server action that re-checks the role, validates input, and runs under RLS as the signed-in user. **Never run against a real database or clicked through in a browser** — they need a signed-in staff account, which needs a Supabase project. |
| Student onboarding, dashboard, class browsing, enrolment requests, My classes, profile (Sinhala and English)                                            | **Built.** Registration is one database transaction that records privacy acceptance and guardian consent. Requests can only ever create a _pending_ enrolment. **Not run against Supabase or clicked through in a browser** (needs sign-in).                                         |
| Admin students (search, filters, pagination, profile, status, batch, notes, audit trail) and enrolment review (approve, reject, pause, expiry, history) | **Built**, same caveat.                                                                                                                                                                                                                                                              |
| Google sign-in                                                                                                                                          | **Code written, never exercised** — it needs a Supabase project with the Google provider configured. See docs/staging.md.                                                                                                                                                            |
| The other 17 portal screens (lessons, live sessions, papers, results, attendance, payments, notices, staff, audit log)                                  | **Placeholders.** Each renders a "Not built yet" notice.                                                                                                                                                                                                                             |
| Payment gateway, video hosting/DRM, SMS/WhatsApp/email notifications                                                                                    | **Not started.** The schema has room for them; no provider is chosen.                                                                                                                                                                                                                |
| CI workflow                                                                                                                                             | **Written, never run** (this repo has no remote yet). The same commands pass locally.                                                                                                                                                                                                |

### Assumptions to confirm

- **The "26 core entities".** No project specification was available when this was built, so the
  26 entities were chosen to fit a Grade 6–11 tuition class. They are listed in
  [docs/database.md](docs/database.md). If your specification names different entities, the
  migrations need to change before anything is deployed.
- **Roles:** `student`, `staff` (assistants) and `admin` (the teacher). No separate parent login;
  guardians are contact records.
- **Billing:** a monthly fee per class; paying for a month unlocks that month's lessons, live
  sessions and papers. Students upload a bank slip; staff verify it.
- **Sign-in:** Google only, as on the reference site.

### Placeholders to replace

Nothing about the teacher or the business was invented. Search for `PLACEHOLDER`:

- `src/lib/site.ts` — teacher portrait, logo, qualifications, and fallback contact/social values
- `supabase/seed.sql` — `site_settings` rows for the teacher bio, contact details, social links and
  bank details. Values left as `PLACEHOLDER` are treated as missing and never displayed.
- `GRADE_TRACKS` in `src/lib/site.ts` — which grades offer theory / revision / paper classes is an
  assumption (paper classes for Grades 10–11 only). Confirm with the teacher.
- `src/i18n/dictionaries.ts` — the teaching-method and values copy is a **draft** (marked as such
  on the page). The privacy policy and terms are **drafts** for the business owner or a legal
  adviser to review (also marked on the page).
- **Sinhala text** was written without a native-speaker review and must be proofread
- The ∑ wordmark tile stands in for a logo; the framed silhouette stands in for the portrait

### Managing public content

Sign in as staff or admin and use the admin portal. Only published rows appear on the website.
The admin screens are in English only.

| Content                            | Screen                      | Who   |
| ---------------------------------- | --------------------------- | ----- |
| Classes, weekly sessions, venues   | Admin → Classes & timetable | staff |
| Monthly fees                       | Admin → Fee plans           | admin |
| FAQs, testimonials, gallery photos | Admin → Website content     | staff |
| Teacher bio, contact, social links | Admin → Settings            | admin |
| Results figures (verified only)    | Admin → Settings            | admin |
| Free resources (links)             | Admin → Settings            | admin |
| Contact-form messages              | Admin → Messages            | staff |

Academic years and grades have no screen; they come from `supabase/seed.sql`. To start a new
academic year, add a row to `academic_years` in the Supabase table editor.

### Students and enrolment

- **Batch** means grade + academic year (e.g. Grade 10 / 2027). Students choose both when they
  register; afterwards only staff can change them.
- **Guardian contact and consent are always required**, because every Grade 6–11 student is under 18.
- **Enrolment never unlocks paid content by itself.** Lessons, live sessions and papers also need
  a paid or waived invoice for the month, and access stops after an enrolment's end date.
- Students request a class; staff approve, reject, pause, complete or cancel it under
  Admin → Enrolments. Every change is kept in the enrolment history.

## Getting started

Requires Node.js 22.18 or newer (CI uses 24).

```bash
npm install
```

```bash
cp .env.example .env.local
```

```bash
npm run dev
```

Without Supabase credentials the public site still runs; sign-in shows a "not configured" notice
and `/student` and `/admin` redirect to `/login`.

### Connecting Supabase

1. Create a Supabase project and put its URL and publishable key in `.env.local`.
2. Apply the schema with the Supabase CLI:
   ```bash
   npx supabase link --project-ref <your-project-ref>
   ```
   ```bash
   npx supabase db push
   ```
3. Load reference data (grades 6–11, an academic year, placeholder settings) by running
   `supabase/seed.sql` in the SQL editor.
4. In **Authentication → Providers**, enable Google and add
   `<site-url>/auth/callback` to the allowed redirect URLs.
5. Sign in once, then make yourself the first admin from the SQL editor:
   ```sql
   update public.profiles set role = 'admin' where id = '<your-auth-user-id>';
   ```
   This only works from the SQL editor or with the service role. Through the API, only an
   existing admin can change a role.
6. Generate typed database definitions (not done yet — the client is currently untyped):
   ```bash
   npx supabase gen types typescript --linked > src/types/database.ts
   ```

`supabase/config.toml` is not included; `npx supabase init` creates it if you want the local
Docker stack.

## Scripts

| Command                | What it does                                                |
| ---------------------- | ----------------------------------------------------------- |
| `npm run dev`          | Development server                                          |
| `npm run build`        | Production build                                            |
| `npm run lint`         | ESLint (Next.js core-web-vitals + TypeScript rules)         |
| `npm run typecheck`    | `tsc --noEmit`, strict mode with `noUncheckedIndexedAccess` |
| `npm test`             | Vitest: unit tests + migration and RLS tests                |
| `npm run test:db`      | Only the database tests                                     |
| `npm run format`       | Prettier (with Tailwind class sorting)                      |
| `npm run format:check` | Prettier in check mode                                      |
| `npm run check`        | lint → typecheck → test → build                             |

### What the tests cover

- **Unit** — role ordering, portal access rules, open-redirect protection, route registry
  integrity (every route has a page, a role and both languages), dictionary parity, contact-form
  validation and rate limiting, parsing of admin-entered settings (unsafe links and placeholders
  rejected), time and currency formatting.
- **Admin forms** — every content form's validation: required fields in both languages, unsafe
  links, forged ids, impossible dates and times, the consent rule for testimonials, the
  "verified" confirmation for results, upload type and size.
- **Content permissions (database)** — staff can edit content; students and visitors cannot;
  only admins can change fees and settings; a used class cannot be deleted; drafts stay hidden.
- **Rendering** — class cards, grade cards and the timetable rendered with sample data, so the
  "data published" path is covered even without a database.
- **Migrations** — every migration applies in order; the table list matches the documentation;
  RLS is enabled with at least one policy on every table; every foreign key is indexed; every
  `SECURITY DEFINER` function pins `search_path`; `anon` holds nothing beyond `SELECT`.
- **RLS behaviour** — as real `anon` / `authenticated` database roles: privilege escalation,
  cross-student isolation, pay-to-unlock lesson access, forged payments, hidden answer keys,
  attempt grading.

The database tests use [PGlite](https://pglite.dev) with a small shim for Supabase's `auth` and
`storage` schemas (`tests/db/harness.ts`). They prove the SQL and policies behave as intended in
Postgres. They do **not** exercise Supabase Auth, PostgREST or the Storage API — run the suite's
scenarios against a real project before launch.

There are no end-to-end browser tests yet; the public pages were checked by hand in a browser
(see "Manual QA" in docs/architecture.md).

## Continuous integration

`.github/workflows/ci.yml` runs on pushes to `main` and on pull requests: format check, lint,
type check, tests, build. It needs no secrets; the build uses dummy Supabase values.

## Adding to the project

- **A route:** add it to `src/lib/routes.ts`, then run
  `node scripts/generate-placeholder-pages.mjs` to create its page. Navigation updates itself.
- **A table:** new migration file in `supabase/migrations/`. Enable RLS, add policies, add
  explicit `grant`s, index foreign keys. The migration tests fail if you forget.
- **A UI component:** `components.json` is configured for the shadcn CLI
  (`npx shadcn@latest add dialog`). The existing `button`, `card` and `badge` were written by
  hand in the same style.

## Dependency notes

Versions are the newest stable releases that the toolchain accepts as of November 2026.
Two are deliberately behind the latest major:

- **ESLint 9** rather than 10 — several plugins bundled with `eslint-config-next` do not yet
  declare ESLint 10 support.
- **TypeScript 6** rather than 7 — `typescript-eslint` supports TypeScript below 6.1.
