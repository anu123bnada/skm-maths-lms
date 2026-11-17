# Architecture

## 1. Overview

One Next.js application serves three portals. Supabase provides Postgres, authentication and
file storage. There is no separate API server: Server Components and Server Actions talk to
Supabase with the signed-in user's session, and **Postgres Row Level Security is the security
boundary**.

```
Browser
  │
  ▼
src/proxy.ts ── refreshes the session cookie; signed-out users leave /student and /admin
  │
  ▼
App Router
  ├─ (public)/…   public site        anyone
  ├─ student/…    student portal     role = student
  ├─ admin/…      admin portal       role = staff | admin
  └─ auth/…       OAuth callback, sign-out
  │
  ▼
Supabase client (user session) ──► Postgres + RLS ──► tables, RPCs, storage policies
```

### Principles

1. **RLS decides, the app only routes.** Layout guards exist for user experience and defence in
   depth. If one were bypassed, queries would still return only what the user may see.
2. **Roles live in the database.** `profiles.role` is the single source of truth. It is never
   read from JWT user metadata, which a user can edit.
3. **Server first.** Pages are Server Components; client JavaScript is used only where needed
   (currently one component: the Google sign-in button). Language switching and sign-out are
   plain HTML forms.
4. **No invented content.** Missing facts render as explicit placeholders.

### Reference site

The public homepage of `upulweerasinghe.lk` was reviewed once (November 2026). What was observed:
a single long landing page with a hero, result statistics, a "why this class" section, a
step-by-step method, a class timetable by venue, a teaching demo video, publications, a gallery,
student testimonials, an FAQ and a closing call to action; a header with a "Dashboard" button;
and copy stating that students register with a Google account and then choose a class from a
"Lessons Store". Its logged-in dashboard was not accessible and nothing is assumed about it.

That informed the public route list and the Google-only sign-in. No text, imagery, colours or
layout were copied; the visual design here is original.

## 2. Directory layout

```
src/
  app/
    layout.tsx            root layout: fonts, <html lang>
    globals.css           design tokens + typography rules
    (public)/             public site (route group: no URL segment)
    student/              student portal
    admin/                admin portal
    auth/callback         OAuth code exchange
    auth/sign-out         POST-only sign-out
  components/
    ui/                   shadcn-style primitives (button, card, badge)
    site/                 header, footer, sections, class/content blocks, portal shell
  i18n/                   locale config, dictionaries, server helpers, setLocale action
  lib/
    auth/roles.ts         pure role and portal rules (unit tested)
    auth/session.ts       getSessionProfile, requirePortal, requireAdmin
    supabase/             browser, server and service-role clients; session refresh
    routes.ts             the route registry
    site.ts               static site facts, grade tracks and placeholders
    public-data.ts        read-only loaders for the public site (RLS; empty on failure)
    public-content.ts     pure helpers: language pick, formatting, settings parsing
    contact.ts            contact-form validation and rate limiter
    env.ts                environment access
  proxy.ts                request proxy (Next.js 16 name for middleware)
supabase/
  migrations/             9 ordered SQL migrations
  seed.sql                reference data
tests/db/                 migration and RLS tests on PGlite
scripts/                  placeholder page generator
```

## 3. Routes

`src/lib/routes.ts` is the single registry. Navigation, placeholder screens and tests derive
from it. **Status** is `live` (real UI) or `placeholder` (routed and guarded; feature not built).

### Public — anyone

All public routes are `live`. Main navigation: Home, About, Classes, Results, Timetable,
Resources, Contact. The others are linked from the footer and page content.

| Path                 | Purpose                                                        | Data                                             |
| -------------------- | -------------------------------------------------------------- | ------------------------------------------------ |
| `/`                  | Home (sections listed in section 7)                            | classes, schedules, FAQs, testimonials, settings |
| `/about`             | Teacher bio, qualifications, values                            | `site_settings`                                  |
| `/classes`           | Six grade cards + every published class                        | classes, venues, fee plans                       |
| `/classes/[grade]`   | One grade (6–11 only; anything else is a 404)                  | same, filtered                                   |
| `/results`           | Verified result figures and testimonials                       | `site_settings`, `testimonials`                  |
| `/timetable`         | All sessions; `?grade=` filter (plain links, works without JS) | `class_schedules`                                |
| `/resources`         | Free papers, notes, videos                                     | `site_settings` `resources.free`                 |
| `/contact`           | Contact details and message form                               | `site_settings`; writes `contact_messages`       |
| `/faq`               | All FAQs                                                       | `faqs`                                           |
| `/gallery`           | Photos                                                         | `gallery_items`                                  |
| `/register`          | Three-step registration explainer + Google sign-in             | —                                                |
| `/login`             | Google sign-in                                                 | —                                                |
| `/privacy`, `/terms` | Draft legal text, flagged as draft on the page                 | —                                                |

Generated: `/sitemap.xml`, `/robots.txt` (disallows portals and auth), `/opengraph-image`, `/icon.svg`.

### Student — `role = student`

| Path                                  | Purpose                                                | Status      |
| ------------------------------------- | ------------------------------------------------------ | ----------- |
| `/student`                            | Dashboard: status, batch, classes, weekly timetable    | live        |
| `/student/onboarding`                 | Registration: details, grade, batch, guardian, consent | live        |
| `/student/classes`                    | My classes: status, access end date, history           | live        |
| `/student/courses`                    | Browse published classes (own grade first)             | live        |
| `/student/courses/[classId]`          | Class details; request or cancel a place               | live        |
| `/student/lessons/[lessonId]`         | Lesson player and files                                | placeholder |
| `/student/live`                       | Upcoming live sessions and join links                  | placeholder |
| `/student/assessments`                | Papers and quizzes                                     | placeholder |
| `/student/assessments/[assessmentId]` | Take a paper                                           | placeholder |
| `/student/results`                    | Marks                                                  | placeholder |
| `/student/attendance`                 | Attendance record                                      | placeholder |
| `/student/payments`                   | Invoices and bank-slip upload                          | placeholder |
| `/student/notices`                    | Announcements and notifications                        | placeholder |
| `/student/profile`                    | Registered details and consent record (read-only)      | live        |

### Admin — `role = staff` or `admin`

| Path                               | Purpose                                                      | Min role | Status      |
| ---------------------------------- | ------------------------------------------------------------ | -------- | ----------- |
| `/admin`                           | Overview (links; no live figures)                            | staff    | live        |
| `/admin/students`                  | Search, filter (grade, batch, status), paginate              | staff    | live        |
| `/admin/students/[studentId]`      | Status, batch, admission no., notes, enrolments, audit trail | staff    | live        |
| `/admin/classes`                   | Classes, venues; links to each class                         | staff    | live        |
| `/admin/classes/new`               | Create a class                                               | staff    | live        |
| `/admin/classes/[classId]`         | Edit a class, its weekly sessions; delete                    | staff    | live        |
| `/admin/enrollments`               | Review requests; manage enrolments and access end dates      | staff    | live        |
| `/admin/lessons`                   | Units, lessons, resources                                    | staff    | placeholder |
| `/admin/live-sessions`             | Schedule live sessions                                       | staff    | placeholder |
| `/admin/attendance`                | Mark attendance                                              | staff    | placeholder |
| `/admin/assessments`               | Build papers, mark structured answers                        | staff    | placeholder |
| `/admin/results`                   | Enter marks for offline papers                               | staff    | placeholder |
| `/admin/payments`                  | Verify bank slips, invoices                                  | staff    | placeholder |
| `/admin/announcements`             | Announcements                                                | staff    | placeholder |
| `/admin/site-content`              | Hub for FAQs, testimonials, gallery                          | staff    | live        |
| `/admin/site-content/faqs`         | FAQs                                                         | staff    | live        |
| `/admin/site-content/testimonials` | Testimonials (consent rule)                                  | staff    | live        |
| `/admin/site-content/gallery`      | Photo upload and captions                                    | staff    | live        |
| `/admin/messages`                  | Contact-form inbox                                           | staff    | live        |
| `/admin/fee-plans`                 | Fees                                                         | admin    | live        |
| `/admin/staff`                     | Staff accounts and roles                                     | admin    | placeholder |
| `/admin/settings`                  | Bio, contact, social, results, resources                     | admin    | live        |
| `/admin/audit-log`                 | Audit trail                                                  | admin    | placeholder |

### Route handlers

| Path             | Method | Purpose                                                        |
| ---------------- | ------ | -------------------------------------------------------------- |
| `/auth/callback` | GET    | Exchanges the OAuth code for a session, redirects by role      |
| `/auth/sign-out` | POST   | Signs out. POST-only so another site cannot trigger it by link |

## 4. Authentication and access control

### Roles

| Role      | Who                 | Portal     | Can                                                                  |
| --------- | ------------------- | ---------- | -------------------------------------------------------------------- |
| `student` | Default on sign-up  | `/student` | Read and write their own records only                                |
| `staff`   | Class assistants    | `/admin`   | Manage students, classes, content, attendance, payments              |
| `admin`   | The teacher / owner | `/admin`   | Everything staff can, plus fees, site settings, roles, the audit log |

Every new account is a `student`. The first admin is created with one SQL statement
(see README); after that only an admin can change roles.

### Three layers

| Layer            | Where                               | Checks                                          | Trust level           |
| ---------------- | ----------------------------------- | ----------------------------------------------- | --------------------- |
| 1. Proxy         | `src/proxy.ts`                      | Is there a valid session? (no database read)    | Convenience           |
| 2. Layout guards | `requirePortal()`, `requireAdmin()` | Does `profiles.role` permit this portal/screen? | Defence in depth      |
| 3. Database      | RLS policies, column guards, RPCs   | Does this user own or may they act on this row? | **Security boundary** |

Details that matter:

- The proxy calls `supabase.auth.getUser()`, which validates the token with the Auth server.
  `getSession()` is never used for authorisation.
- Layouts in Next.js do not re-run on every client navigation, so admin-only **pages** call
  `requireAdmin()` themselves instead of relying on a layout.
- Post-login redirects go through `safeRedirectPath()`, which only accepts same-site paths.
- The service-role key is used in exactly one place: the contact-form server action, through
  `src/lib/supabase/admin.ts`, which imports `server-only` so it cannot reach the browser. Only
  validated values are written. Future uses (payment webhooks, scheduled invoicing) must follow
  the same pattern.
- Response headers set in `next.config.ts`: `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`. A
  Content-Security-Policy is **not** set yet; add one when the video provider is chosen.

See [database.md](database.md) for the policy matrix.

## 5. Design tokens

All tokens live in `src/app/globals.css`, in two layers:

1. **Raw values** on `:root` and `.dark` — the only place a colour is written.
2. **`@theme inline`** — maps them to Tailwind utilities (`bg-primary`, `text-muted-foreground`,
   `rounded-lg`, `shadow-card`, `text-display`).

Names follow shadcn/ui (`background`, `foreground`, `primary`, `muted`, `border`, `ring` …), so
components added with the shadcn CLI work unchanged.

| Group    | Tokens                                                                                                                                        |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Brand    | `midnight` #101D38 (+ `midnight-deep`, `midnight-soft`), `royal` #2563EB (+ `royal-deep`), `sky` #38BDF8, `cloud` #F5F7FB                     |
| Semantic | `background`, `foreground`, `card`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `success`, `warning`, `border`, `input`, `ring` |
| Shape    | `--radius` → `rounded-sm/md/lg/xl/2xl`; `--elevation-card` → `shadow-card`, `--elevation-lift` → `shadow-lift`                                |
| Surfaces | `surface-midnight` (navy with royal/sky light), `grid-paper`, `glass`, `text-gradient-sky`                                                    |
| Motion   | `animate-fade-up`, `animate-float(-slow)`, `animate-draw` (SVG curves), `animate-pulse-soft`; `reveal` (scroll-driven, CSS only); `delay-1…4` |
| Layout   | `--container-max` (`container-page` utility), `--header-height`                                                                               |
| Type     | `text-display`, `text-title`, `text-lead`; `eyebrow` and `tabular` utilities                                                                  |

A `.dark` theme is defined, but there is no theme toggle yet. Contrast has not been measured
with a tool; text on the midnight surface uses white at 65% opacity or more.

**Motion rules.** Animations use only `transform` and `opacity`. Scroll reveals use CSS
scroll-driven animations, so browsers without support simply show the content: nothing is ever
hidden waiting for JavaScript. All motion stops under `prefers-reduced-motion`. The drifting
symbols are hidden below `md`.

## 6. Sinhala and English typography

**Fonts.** Inter for Latin and Noto Sans Sinhala for Sinhala, both self-hosted at build time by
`next/font`. They are combined in one stack (`--font-sans`): the browser picks a font per
character, so mixed text such as "Grade 10 ගණිතය" renders correctly in either language.

**Language.** `si` is the default; the choice is stored in a `locale` cookie and applied as
`<html lang>`. Strings live in `src/i18n/dictionaries.ts`, and a test fails if the two
languages drift apart in shape. Database content is stored in paired `*_en` / `*_si` columns.

**Rules for Sinhala** (applied through `:lang(si)`, so they also work for a Sinhala phrase
inside an English page):

| Rule                                    | Why                                                                    |
| --------------------------------------- | ---------------------------------------------------------------------- |
| `line-height: 1.75` for body text       | Vowel signs above and below the line collide at Latin leading          |
| `letter-spacing: 0`, no uppercase       | Tracking breaks conjuncts; Sinhala has no letter case                  |
| Root font size 106.25%                  | Matches the perceived size of Latin text                               |
| Headings one step smaller, leading 1.4+ | Sinhala glyphs are wider and taller (`--display-size`, `--title-size`) |
| No mid-word breaking                    | A break can separate a consonant from its vowel sign                   |
| Navigation labels never wrap            | Same reason; the desktop nav appears at `xl` because labels are longer |

Latin runs inside Sinhala text can be marked `lang="en"` to restore Latin metrics. Use the
`tabular` utility for marks, fees and times so digits align.

Trade-off: reading the locale from a cookie makes every page dynamically rendered. If public
pages need static generation or per-language URLs for SEO, move to a `/[locale]/…` segment.

## 7. Public website

### Homepage sections

1. **Navigation** — fixed header, transparent over the hero and solid after scrolling;
   active-page underline; mobile menu (`aria-expanded`, closes on Escape and on navigation);
   skip link.
2. **Hero** — Sinhala-first headline, framed portrait placeholder, drawn parabola and sine
   curves, drifting symbols, Explore Classes and Student Login buttons.
3. **Grades 6–11** — six cards with class-type chips and the number of published weekly
   sessions (or "to be announced"), each linking to `/classes/[grade]`.
4. **Teaching method** — four feature cards and a four-step learning journey (draft copy).
5. **Results** — verified figures from `site_settings`, otherwise an empty state.
6. **Timetable** — the first six published sessions, otherwise an empty state.
7. **Student portal preview** — a drawn dashboard mock-up captioned as a design preview with
   sample data; every feature carries an "In development" badge.
8. **Testimonials** — the section is omitted entirely until a consented testimonial exists.
9. **FAQ** — `<details>` accordion, so keyboard and screen-reader support come from the browser.
10. **Final CTA and footer** — register / contact, navigation, legal links, contact details (or
    a placeholder line), social links only when supplied.

### Honesty rules built into the code

- No result, credential, fee, venue or time is hard-coded; they render only from database rows.
- Settings still set to `PLACEHOLDER` are treated as missing (`cleanText`).
- Admin-entered links render only if they are `https://` (`safeHttpsUrl`).
- LMS features are labelled "In development"; the mock-up is labelled as sample data.
- Draft copy (method, values, legal pages) is labelled as draft on the page.

### Data loading

`src/lib/public-data.ts` runs each query with the visitor's session, so RLS returns only
published rows. If Supabase is not configured or a query fails, the loader logs the error and
returns an empty result, and the page shows its empty state instead of failing. Loaders are
wrapped in React `cache`, so a page and its layout share one query per request.

### Loading and error states

- `loading.tsx` skeletons on `/timetable`, `/results`, `/resources` and `/gallery` only. A
  skeleton makes a page stream, and a streamed page cannot change its HTTP status, so pages
  that can 404 (`/classes/[grade]`) deliberately have none.
- `(public)/error.tsx` — bilingual error boundary with a retry button.
- `not-found.tsx` — branded 404.

### Manual QA (Phase 2)

- Every public route returns 200; `/classes/5` and `/classes/abc` return 404; portals redirect
  to `/login` when signed out.
- No horizontal overflow at 375 px, 768 px and 1440 px on the main pages (one overflow in the
  portal-preview section was found and fixed).
- The mobile menu opens, marks the current page, and closes on Escape.
- Automated DOM checks on the main pages: one `h1`, no skipped heading levels (one was found
  and fixed), no unnamed links or buttons, no duplicate ids, every input labelled.
- Sinhala headings and navigation wrap between words, never inside them.
- Not done: screen-reader testing, a contrast tool, Lighthouse/performance measurement, real
  devices, and anything involving real data.

## 8. Admin content screens

### How a save works

```
form (client, ActionForm) ──► server action ──► actionContext(minRole)   role re-checked
                                    │                                    on every call
                                    ├─► parseX(values)                   src/lib/admin/validation.ts
                                    ├─► supabase (user's session) ──► Postgres RLS + constraints
                                    └─► FormState { status, message, errors, values }
```

- **Three checks.** The page guard (`requirePortal` / `requireAdmin`), the action guard
  (`actionContext`), and RLS. The service role is never used by admin screens.
- **Validation first.** Parsers mirror the database constraints, so staff get a message next to
  the field instead of a database error. Database errors that still occur are mapped to plain
  messages (`mapDbError`), e.g. deleting a class that has enrolments says to archive it.
- **Silent RLS refusals are caught.** An update or delete that RLS filters to zero rows returns
  no error, so every update/delete selects the affected ids and reports "nothing was changed".
- **Typed input survives errors.** React resets a form after its action runs, so a failed
  action echoes the submitted values back and the fields re-fill from them.
- **No JavaScript needed** for any form except the delete confirmation prompt.

### Rules carried into the screens

- Classes start as drafts; physical and hybrid classes require a venue.
- Venues are deactivated, not deleted, so existing classes keep their venue.
- A testimonial cannot be published until consent is recorded (form and database).
- A results figure cannot be added without ticking "verified against official results".
- Gallery uploads: JPEG/PNG/WebP/AVIF up to 5 MB, stored under a generated name; the file is
  removed if the database insert fails, and when the photo is deleted. Server actions accept
  up to 6 MB (`experimental.serverActions.bodySizeLimit`).
- Clearing a setting deletes its row, so the website goes back to its placeholder text.

### Not verified

None of these screens has been opened in a browser or run against Supabase: they sit behind
sign-in, and there is no project yet. What is verified: type checking, lint, the production
build, unit tests for every parser, and database tests that the statements these screens send
are allowed or refused for each role. Supabase-specific behaviour (PostgREST upsert, Storage
uploads, error codes as PostgREST reports them) is untested.

## 9. Students and enrolment

### Route group

Student pages other than onboarding live in `src/app/student/(portal)/`. Its layout calls
`requireStudent()`, which sends anyone without a `students` row to `/student/onboarding`;
data-reading pages call it again because layouts do not re-run on client navigation. The URL
is unchanged (route groups add no path segment).

### Onboarding

```
Google sign-in ─► /auth/callback ─► /student ─► (no student row) ─► /student/onboarding
  form ─► completeOnboarding (server action: role check, parseOnboarding)
       ─► complete_student_onboarding() RPC   SECURITY INVOKER: one transaction, caller's RLS
            updates profile name/phone, inserts student (pending) + primary guardian,
            records privacy version, privacy acceptance and guardian consent timestamps
       ─► /student?welcome=1
```

Validation errors are returned as codes and translated in the action, so messages appear in
the student's language. The privacy version stored is `PRIVACY_VERSION` in
`src/lib/student/validation.ts`; bump it whenever the privacy text changes.

### Enrolment

| Step                                                                | Who     | How                        | Enforced by                                                                            |
| ------------------------------------------------------------------- | ------- | -------------------------- | -------------------------------------------------------------------------------------- |
| Request                                                             | student | `request_enrollment()` RPC | Registered, not suspended/archived, class published, no open request; always `pending` |
| Cancel own request                                                  | student | update to `cancelled`      | RLS policy allows only pending → cancelled on own rows; column guard                   |
| Approve / reject / pause / resume / complete / cancel / re-activate | staff   | `reviewEnrollment`         | `actionsFor()` transition table; optimistic status check                               |
| Direct enrol                                                        | staff   | `enrollStudent`            | Staff role; refuses if an open enrolment exists                                        |
| Access end date                                                     | staff   | `setEnrollmentExpiry`      | Database check: not before the start date                                              |

Access to paid content needs all of: student `active`, enrolment `active`, end date not passed
(Sri Lanka date), and a `paid` or `waived` invoice for the month. Nothing in this phase creates
invoices, so in practice no paid lesson unlocks until payments are built.

Every enrolment insert, status change and end-date change writes a row to `enrollment_events`
(trigger), which both the student and staff can read. Changes to students, guardians, staff
notes and profiles are also written to `audit_logs`, shown to admins on the student page.

### Not verified

Same as the admin screens: no Supabase project and no browser sign-in were available, so these
screens have not been opened. The database behaviour behind them is covered by
`tests/db/onboarding.test.ts`; the validation and transitions by `src/lib/student/student.test.ts`.

## 10. What is not built

Listed plainly so nobody assumes otherwise:

- The 17 portal placeholder screens above (student lessons, live sessions, papers, results,
  attendance, payments, notices; admin lessons, live sessions, attendance, papers, results,
  payments, announcements, staff, audit log).
- Students cannot edit their own details after registering (the profile page is read-only), and
  staff cannot edit guardian details yet.
- No notification to staff when a student registers or requests a class.
- Admin screens are English only, and there is no screen for academic years or grades.
- No editing history or undo for content changes (the audit log covers fees and settings only).
- Typed database client (`supabase gen types` has not been run).
- Monthly invoice generation (needs a scheduled job).
- Online payment gateway; only the manual bank-slip flow is modelled.
- Video hosting. `lesson_resources` can store a URL or a storage path, but there is no player,
  signed playback or download protection.
- Notification delivery (SMS, WhatsApp, email). The `notifications` table is an in-app inbox only.
- A production-grade contact rate limit. The current limiter lives in server memory, so on a
  serverless or multi-instance host it only slows abuse down. Add a shared store or a CAPTCHA.
- Notifying staff when a contact message arrives (messages are only stored).
- The real teacher portrait, logo, contact details and results.
- Answer review after a paper (`show_answers_after_submit` is stored but nothing reads it).
- Content-Security-Policy, rate limiting, error monitoring, analytics, backups policy.
- Component and end-to-end tests; accessibility audit; Sinhala proofreading.
