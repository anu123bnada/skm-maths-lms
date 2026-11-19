# Gate evidence (Agent 09)

Branch `claude/security-qa-tests-cab5ca`, based on `main` at `e17eb84`. Windows, Node 22+.

## Automated

| Command                                                               | Result                                                                 |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `npx vitest run`                                                      | 16 files, **264 tests passed** (119 of them new, in `tests/security/`) |
| `npm run verify` (format, migration check, lint, types, tests, build) | **passed**                                                             |
| `npx eslint tests`, `npx tsc --noEmit`                                | clean                                                                  |

New suites: `isolation`, `payments`, `assessments`, `schema-audit`, `source-audit`. The `DEFECT-nnn` tests pass by asserting the current weak behaviour; they are
listed in `docs/security-review.md`.

## Live smoke check (local dev server, port 3009, Supabase not configured, signed out)

| Request                                                            | Observed                                                                                                                  |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `GET /student`, `/admin`, `/admin/payments`, `/student/onboarding` | 307 to `/login?next=<path>`                                                                                               |
| `GET /auth/sign-out`                                               | 405 (sign-out is POST only)                                                                                               |
| `GET /auth/callback?next=//evil.example` (no code)                 | 307 to `/login?error=auth`                                                                                                |
| `GET /.env`                                                        | 404                                                                                                                       |
| Response headers on `/`                                            | nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy present; no X-Powered-By; **no CSP/HSTS** (DEFECT-005) |

## Not run (and why)

- Playwright specs (`tests/e2e/`): `@playwright/test` is not a dependency yet and Agent 09 may not
  edit `package.json`. Specs are written, lint- and format-clean, untested.
- Signed-in staging flows, storage tests as two real students, `docs/staging.md` section 7: this
  worktree has no `.env.local`; needs staging keys and `TEST ` accounts.
- Phone-width and Sinhala/English visual checks, axe accessibility: depend on the Playwright run.
