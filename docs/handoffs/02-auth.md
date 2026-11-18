# Hand-off: Agent 02, Authentication

Status: **in progress**. Code, migration and tests are done and green; real Google sign-in is
**not yet proven** because the Google provider is disabled on the staging project (needs the
owner, docs/staging.md section 4).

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
- **Migration `20261118115959_a02_admin_guards.sql`** (touches only `public.profiles`, which is
  the auth module's table):
  - trigger `profiles_guard_last_admin`: the last active admin can never be demoted, deactivated
    or deleted (including a cascade from `auth.users`). Serialised with an advisory lock so two
    admins cannot demote each other concurrently.
  - `private.bootstrap_first_admin(email)`: the documented first-admin path. SQL editor only
    (execute revoked from `public`, `anon`, `authenticated`), refuses once an active admin exists.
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

- `npm run verify` green on 18 Nov 2026 (format, migration check: 1 pending a02, lint, types,
  175 tests, build).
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

## Not verified

- **Real Google sign-in**: the staging project reports `external.google = false`. Blocked on the
  owner doing docs/staging.md section 4. Then: sign in at 3002, land on onboarding, sign out,
  sign in again, cancel on Google's screen (→ "cancelled").
- **First admin and `/admin/staff` signed in**: needs the migration applied by 01 and a Google
  sign-in first.
- Deactivated-account flow end to end in a browser (DB side is tested).

## Requests for other agents

- **01 (schema)**: apply `20261118115959_a02_admin_guards.sql` after merge, then lock.
- **01 (schema), security**: a deactivated **student** (`profiles.is_active = false`) is refused
  by every app guard, but at the database level `private.student_is_enrolled()` checks only
  `students.status` and `enrollments.status`, so a still-valid JWT could read paid lessons through
  the API until it expires (≤ 1 hour). Proposed fix in a 01-owned migration:
  `join public.profiles p on p.id = s.id ... and p.is_active` inside `student_is_enrolled`, and
  `p.is_active` in the students/own-row policies if wanted. Not done here because it alters
  01's access functions.
- **01 (staging)**: disable Email sign-ups on the staging and production projects.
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
