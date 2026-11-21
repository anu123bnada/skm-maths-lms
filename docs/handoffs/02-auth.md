# Hand-off: Agent 02, Authentication

Status: **ready to merge** (19 Nov 2026; release pass 20 Nov 2026, see below). Real Google sign-in, onboarding, sign-out and sign-in
again are proven against the staging project on port 3002. Still open, and needing 01 and the
owner: applying the a02 migration, then the first-admin bootstrap and a signed-in check of
`/admin/staff` (see "Not verified").

Branch: `agent/02-auth` (work done in worktree `claude/agent-02-auth-identity-cef02a`, then
fast-forwarded onto `agent/02-auth`).

## What was built

- **Session states.** `getAuthState()` in `src/lib/auth/session.ts` returns `anonymous`,
  `refused` (deactivated, or no profile row) or `active`. `getSessionProfile()` keeps its exact
  signature and behaviour (null unless active). `requirePortal()` now sends a refused session to
  `/auth/refused` instead of `/login`, which used to loop (portal → login → Google → portal…).
- **`/auth/refused`** (GET route): signs out a session that is actually refused and shows
  `/login?error=deactivated|profile`. Anyone else is just sent to `/login`, so a cross-site link
  to it is harmless.
- **Callback** (`/auth/callback`): handles provider errors (`access_denied` → "cancelled"),
  refuses and signs out deactivated accounts, keeps `next` same-site only (unchanged
  `safeRedirectPath`), logs only error codes.
- **Proxy**: when a portal URL is opened with a Supabase session cookie that no longer verifies,
  the login page says "session expired". Cookie changes from the refresh are now copied onto the
  redirect (they were dropped before).
- **Sign-out** (`POST /auth/sign-out`): also refuses cross-site POSTs (`Origin` must match).
- **Login page**: specific, bilingual messages for `auth`, `cancelled`, `expired`,
  `deactivated`, `profile` (`t.auth.errors`); a signed-in user is sent to `next` if safe.
- **Staff & roles** (`/admin/staff`, admin only, route flipped to `live`): list staff and
  admins; change role (staff / admin / student = remove access); deactivate / reactivate; give
  access to a signed-up account by email; list deactivated accounts with reactivate. You cannot
  change your own account. All writes use the admin's own session (RLS + column guard + last-admin
  trigger apply); the existing `profiles_audit` trigger records each change with the actor.
  Bilingual (`t.auth.staff`).
- **Migration `20261119154501_a02_admin_guards.sql`** (touches only `public.profiles`, which is
  the auth module's table):
  - trigger `profiles_guard_last_admin`: the last active admin can never be demoted, deactivated
    or deleted (including a cascade from `auth.users`). Serialised with an advisory lock so two
    admins cannot demote each other concurrently.
  - `private.bootstrap_first_admin(email)`: the documented first-admin path. SQL editor only
    (execute revoked from `public`, `anon`, `authenticated`), refuses once an active admin exists.
- **DEFECT-006 fixed** (Agent 09's finding): `safeRedirectPath` in `src/lib/auth/roles.ts` now
  re-checks the path after URL normalisation, so `/..//evil.example` (which became
  `//evil.example`) and variants (`/./..//`, `/a/../..//`, `/%2e%2e//`) fall back to the home page.
  Regression cases in `src/lib/auth/roles.test.ts`.
- **Docs**: `docs/staging.md` sections 4–5 rewritten (redirect URLs for 3000 and 3002–3010,
  disabling email sign-up, error table, bootstrap function, staff screen).

### Email sign-in

Not added. The brief (`docs/agents/02-auth.md`) says Google only unless the owner asks, and the
whole architecture (login, register, staging doc) is Google-only. The staging project currently
has the **Email provider enabled with sign-ups allowed**, which lets anyone create an auth user
through the API (each becomes a `student` with access only to their own profile). Recommendation in staging.md section 4 step 5: turn it off.

### Already in place and reviewed (not changed)

- Registration / onboarding with grade selection 6–11: `/register` → Google →
  `/student/onboarding` (Agent 03's page; grades come from `public.grades`, seeded 6–11, and the
  `complete_student_onboarding` RPC validates the grade). Reviewed only.
- New users always get `role = 'student'` (`private.handle_new_user`), never from metadata.
- `profiles.role`, `is_active`, `email` changeable only by admins (`profiles_protect_columns`).
- `private.is_staff()` / `is_admin()` ignore inactive profiles.

## How it was verified

- `npm run verify` green on 19 Nov 2026 with the DEFECT-006 fix (format, migration check:
  1 pending a02, lint, types, 175 tests, build).
- Unit tests: `src/lib/auth/errors.test.ts`, `src/lib/auth/staff-rules.test.ts`,
  existing `roles.test.ts` (open-redirect cases).
- PGlite DB tests: `tests/db/auth-roles.test.ts` (self-promotion via every protected column,
  metadata role ignored, staff cannot promote/deactivate, last-admin guard on update and on
  `auth.users` delete, two-admin hand-over, deactivated admin loses `is_admin`/`is_staff` and
  cannot reactivate themselves, bootstrap not executable by API roles, unknown email, closes
  after first admin, audited).
- Dev server on 3002, signed out (no Google provider yet), checked with the browser pane and
  HTTP requests:
  - `/admin/staff`, `/student/payments?m=1` → `/login?next=…` (path and query kept).
  - Portal with a stale `sb-…-auth-token` cookie → `/login?next=/student&error=expired`.
  - `/auth/callback?error=access_denied…` → `/login?…&error=cancelled`; bogus code with
    `next=//evil.example` → `/login?error=auth` (evil `next` dropped); no code → `error=auth`.
  - `/auth/refused` when signed out → `/login`, nothing else happens.
  - `POST /auth/sign-out` with a foreign `Origin` → 403; same origin → 303 to `/`; GET → 405.
  - `/login?error=…` messages in Sinhala (default) and English (`locale=en` cookie); a tampered
    `error` value shows the generic message; 375 px width, no horizontal scroll.

### Real Google sign-in (19 Nov 2026, browser pane, port 3002, staging project)

The owner signed in with their own Google account (typed by them; no credentials passed through
the agent). Onboarding was filled with test values only (`TEST Student Agent02`, guardian
`TEST Guardian Agent02`, phones `0700000000/1`), Grade 10, year 2027. Evidence, from the dev
server log and the browser:

1. Google → Supabase → `GET /auth/callback?code=…` **307**, `sb-guppmkgohsmzgcyefzti-auth-token.0/.1`
   cookies set; `GET /student` 307 (no student row yet) → `GET /student/onboarding` 200.
2. Submitting without a relationship was refused by the server (form error). Corrected and
   submitted → `/student?welcome=1`: "welcome, TEST", status _pending approval_, "Grade 10 · 2027".
   This page and `/student/profile` read `profiles`, `students`, `guardians` under the user's
   own RLS, so the profile (role student), student row (Grade 10, 2027, privacy + consent
   timestamps, policy version `2026-11-17-draft`) and the primary guardian row exist.
3. Reload of `/student`, `/student/profile`: still signed in.
4. Signed in as a student: `/admin`, `/admin/staff` → `/student`; `/student/onboarding` (already
   done) → `/student`; `/login?next=/..//evil.example` → `/student` (not off-site).
5. Sign-out button → `POST /auth/sign-out` 303 → `/`, session cookies gone; `/student/profile` →
   `/login?next=%2Fstudent%2Fprofile`.
6. Sign in again → `GET /auth/callback?code=…&next=%2Fstudent%2Fprofile` 307 → back on
   `/student/profile`. No server errors in the log.

Before this, Google returned `Error 400: redirect_uri_mismatch` until the owner added
`https://guppmkgohsmzgcyefzti.supabase.co/auth/v1/callback` to the Google OAuth client.

### First admin (20 Nov 2026)

The owner reported the migration applied and the first admin promoted (done outside this
agent; the agent promoted no one). Checked in the browser pane at port 3002 with the owner's
Google session: `/admin` and `/admin/staff` load for that account, which is listed as admin and
marked "You" (own-account controls replaced by the note); `/student` redirects an admin to
`/admin`. Page fits without horizontal scroll at the pane's minimum width. Role changes
and deactivation were not exercised live (they would modify a real account); the same rules
are covered by `tests/db/auth-roles.test.ts`.

## Not verified

- **Live role change / deactivate on `/admin/staff`**: needs a second test account and the
  owner's go-ahead to change its role.
- **Supabase Auth → Users table**: not read directly (`SUPABASE_SECRET_KEY` is empty in this
  worktree's `.env.local`, and the agent did not ask for it). The account's existence is proven by
  the signed-in RLS reads above; the owner can confirm in the dashboard.
- **Live API role-escalation probe**: attempted from the browser with the user's session, but
  the app ships no Supabase key to the browser, so the requests were rejected (401) before
  reaching the database. Covered instead by `tests/db/auth-roles.test.ts` against the same
  migrations (column guard, metadata role ignored, bootstrap not executable by API roles).
- Cancelling on Google's consent screen in a real browser (callback handling is tested by HTTP).
- Deactivated-account flow end to end in a browser (DB side is tested).
- Staging still has Email sign-ups enabled (`disable_signup: false`).

## Release pass (20 Nov 2026): PASS / FAIL / NOT TESTED

Tested on the staging project, dev server on port 3002 (merged with `main`; migration renamed
and applied by 01 as `20261119154501_a02_admin_guards.sql`, not touched here).

| Area                                                                                                                        | Result                                                  |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Google sign-in, callback, session cookie, reload, sign-out, sign-in again (student)                                         | PASS (19 Nov, real account)                             |
| Role redirects: signed-out portal URLs → `/login?next=`; student → `/admin` bounced; admin → `/student` bounced to `/admin` | PASS (HTTP + pane)                                      |
| First admin sees `/admin` and `/admin/staff`, own row marked "You" with the self-change note                                | PASS (pane, owner's session)                            |
| Open redirect via `next` on callback and login (`/..//`, `//`, `%2e%2e//`, `https://`)                                      | PASS (HTTP; unit + DB tests)                            |
| Cross-site `POST /auth/sign-out` → 403; `GET` → 405; `/auth/refused` signed out → `/login`                                  | PASS (HTTP)                                             |
| Error messages `cancelled/expired/deactivated/profile/auth` + tampered value, Sinhala and English                           | PASS (HTTP, both locales)                               |
| `/admin/staff` at 375 px, Sinhala and English, no horizontal scroll                                                         | PASS (pane)                                             |
| Login page at phone width                                                                                                   | PASS 18 Nov (pane); not re-run 20 Nov (pane was hidden) |
| Last-admin protection, staff cannot promote, deactivated admin loses rights                                                 | PASS (PGlite tests); NOT TESTED live                    |
| No automatic privilege elevation (first user, metadata, look-alike names, bootstrap closed/revoked)                         | PASS (new `tests/db/auth-no-elevation.test.ts`)         |
| Google only: no password / OTP / sign-up call in `src`                                                                      | PASS (new source test)                                  |
| Reversible live role change (staff ↔ student) on a TEST account                                                             | **NOT TESTED**: no TEST account authorised              |
| `Secure` flag on the session cookie in a production build over HTTPS                                                        | NOT TESTED live (unit-tested; needs a deployed URL)     |
| Production Google/Supabase redirect configuration                                                                           | NOT TESTED (no production project yet, B7)              |

### Changes in this pass

- **Cookie hardening.** `@supabase/ssr` 0.12 sets session cookies `Path=/; SameSite=Lax` with
  **no `Secure` flag**. New `src/lib/supabase/cookie-options.ts` (`sessionCookieOptions()`) adds
  `Secure` when `NODE_ENV=production`, wired into the server, proxy and browser clients. `HttpOnly`
  stays off on purpose: the browser client writes and reads the PKCE verifier cookie around the
  Google redirect. Remaining risk: an XSS bug could read the session; the CSP (`script-src`
  allows `'unsafe-inline'`, release-blocker B12) is the compensating control.
- **Regression tests** (all new): `src/lib/supabase/cookie-options.test.ts`,
  `src/lib/auth/auth-source.test.ts` (Google-only, callback never redirects off-site, sign-out POST
  - origin check, every staff action calls `actionContext("admin")`, no service role in staff
    code, role read only from `profiles`, all three clients use the shared cookie options),
    `tests/db/auth-no-elevation.test.ts`.

### Audit notes

- **Bootstrap**: `private.bootstrap_first_admin(email)` is revoked from `public/anon/authenticated`,
  refuses once an active admin exists, matches the email exactly (case-insensitive), is audited.
  Nothing in the app calls it, and no code path promotes on sign-in. Production: run it once, in
  the SQL editor, only after the owner names the account.
- **Callback origin**: the redirect uses the request's own origin, and the button sends
  `window.location.origin` as `redirectTo`. The PKCE verifier cookie is per host, so a sign-in must
  finish on the same host it started on (apex vs `www`).

### Exact production OAuth requirements (for 01 and 10)

1. **Separate Google OAuth client for production** (Web application). Authorised redirect URI:
   `https://<prod-ref>.supabase.co/auth/v1/callback` (the Supabase project URL, **not** the app
   domain). Authorised JavaScript origin: `https://<domain>`. Publish the consent screen
   ("In production") or only listed test users can sign in. Scopes: default `email profile`.
2. **Supabase production → Auth → Providers → Google**: enable, paste that client's ID and secret.
   **Email provider: disable sign-ups** (blocker B10 on staging as well).
3. **Supabase → Auth → URL Configuration**: Site URL `https://<domain>`; Redirect URLs
   `https://<domain>/auth/callback` and, if `www` is served, `https://www.<domain>/auth/callback`.
   Remove every `http://localhost:*` entry from production. If `redirectTo` is not on this list
   Supabase falls back to the Site URL and the sign-in fails with `?error=auth`, because the PKCE
   verifier cookie belongs to the other host.
4. **One canonical host**: redirect apex ↔ `www` (308) at Vercel so users always start and finish on
   the same host. `NEXT_PUBLIC_SITE_URL` = that origin (no trailing slash), then redeploy.
5. **HTTPS only** (HSTS already in `vercel.json`). The session cookie is `Secure` in production, so
   a plain-HTTP preview will not keep a session.
6. **Tokens**: leave the Supabase JWT expiry at the default (1 h) with refresh-token rotation on.
7. **First admin**: after migrations, the owner names one Google account; 01 runs
   `select private.bootstrap_first_admin('<email>');` in the SQL editor; then check `/admin/staff`.
8. **Post-deploy smoke** (extends `scripts/deploy-smoke.mjs`, 10's file): `/admin`, `/student` →
   307 to `/login?next=`; `/auth/callback?error=access_denied&next=//evil.example` → `/login`
   without `next`; `POST /auth/sign-out` with a foreign `Origin` → 403; response `Set-Cookie` on a
   signed-in request carries `Secure`.

To finish the one NOT TESTED role check, the owner must name a TEST account (a Google account
that has signed in once) that may be promoted to staff and back to student.

## Requests for other agents

- **01 (schema)**: apply `20261119154501_a02_admin_guards.sql` after merge, then lock.
- **01 (schema), security**: a deactivated **student** (`profiles.is_active = false`) is refused
  by every app guard, but at the database level `private.student_is_enrolled()` checks only
  `students.status` and `enrollments.status`, so a still-valid JWT could read paid lessons through
  the API until it expires (≤ 1 hour). Proposed fix in a 01-owned migration:
  `join public.profiles p on p.id = s.id ... and p.is_active` inside `student_is_enrolled`, and
  `p.is_active` in the students/own-row policies if wanted. Not done here because it alters
  01's access functions.
- **01 (staging)**: disable Email sign-ups on the staging and production projects.
- **09**: DEFECT-006 is fixed here. After merge, `tests/security/source-audit.test.ts` on `main`
  will fail on purpose: its test "DEFECT-006: safeRedirectPath lets a dot-segment payload
  through" expects the old behaviour. Please delete that test and remove `/..//evil.example` from
  `KNOWN_BYPASS`. (09's file, not changed here.)
- **09**: review new routes `/auth/refused`, `/auth/callback` changes, the sign-out origin
  check, the migration, and the staff actions. No new service-role use.
- **04**: `/admin/staff` uses `actionContext("admin")`, `ActionForm`, `Field`, `Select`,
  `SubmitButton`, `Panel` etc. unchanged. If the admin nav shows admin-only routes to staff,
  `/admin/staff` redirects staff to `/admin`.

## Interfaces

- Unchanged: `getSessionProfile()`, `requirePortal()`, `requireAdmin()`, `SessionProfile`, all of
  `roles.ts`.
- New: `getAuthState()` (`src/lib/auth/session.ts`), `src/lib/auth/errors.ts`
  (`parseAuthError`, `loginPath`, …).
