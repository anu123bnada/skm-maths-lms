# QA and security test infrastructure (Agent 09)

## What exists

| Layer                 | Location                              | Runs with                                | Needs                          |
| --------------------- | ------------------------------------- | ---------------------------------------- | ------------------------------ |
| Database security     | `tests/security/*.test.ts`            | `npm test` / `vitest run tests/security` | nothing (PGlite)               |
| Existing DB behaviour | `tests/db/*.test.ts` (owner: 01)      | `npm run test:db`                        | nothing                        |
| Source audit          | `tests/security/source-audit.test.ts` | `npm test`                               | nothing                        |
| Browser E2E           | `tests/e2e/*.spec.ts`                 | `npx playwright test -c tests/e2e`       | `@playwright/test`, dev server |
| Signed-in E2E         | `tests/e2e/signed-in.spec.ts`         | same, with staging variables             | staging keys, `TEST ` users    |

### Security suites (PGlite, run on every `npm test`)

- `fixtures.ts`: a small school (admin, staff, two paying students, one unpaid, one outsider, a
  student who never registered) built on the real migrations.
- `isolation.test.ts`: anonymous and unregistered callers, admin vs staff vs student powers,
  cross-student isolation per table, paid-content gating (unpaid, paused, expired, suspended,
  waived, void, wrong class), live-session links.
- `payments.test.ts`: slip submission rules, verification, partial payments, refunds, duplicates.
- `assessments.test.ts`: scoring (weights, case-insensitive short answers, structured pending),
  attempt limits, expiry, opening windows, answer-key confidentiality.
- `schema-audit.test.ts`: introspects the schema so any new table, function or bucket from any
  agent must have RLS, a policy, a pinned `search_path`, no `PUBLIC` execute and storage limits.
- `source-audit.test.ts`: every server action guards the caller, the service-role client stays in
  its one reviewed place, no raw HTML injection, redirect fuzzing, header presence.

Tests named `DEFECT-nnn` assert the **current, weaker** behaviour on purpose. They pass today and
will fail when the owning agent fixes the problem; the failure message says to flip the assertion.
This keeps the suite green without hiding the issue. All are described in `docs/security-review.md`.

### Browser E2E

```powershell
npm run dev -- -p 3009
npx playwright test -c tests/e2e
```

`E2E_BASE_URL=https://<staging url>` runs the same suite against staging. Projects: desktop Chrome
and a Pixel 7 phone. Dependencies **Agent 01 must add** (Agent 09 may not edit `package.json`):

```
npm i -D @playwright/test @axe-core/playwright
npx playwright install chromium
```

Until then the E2E files start with `// @ts-nocheck` so `npm run typecheck` stays green; delete that
line in each file after the dependency lands. Add `"test:e2e": "playwright test -c tests/e2e"` to
`package.json` at the same time.

`E2E_CHROMIUM_PATH=<path to chrome.exe>` makes the suite use an installed Chromium instead of the one
Playwright downloads. Run against a production build (`npm run build; npx next start -p 3009`), not
`next dev`: dev pages embed framework text that trips the secret and stack-trace checks. Use
`--workers=2` on a shared machine. Files: `access.spec.ts` (signed-out access, headers, secrets),
`public-site.spec.ts` (render, mobile, a11y, axe, contact form), `i18n.spec.ts` (Sinhala and English
on every public page), `signed-in.spec.ts` (staging only).

### Signed-in flows on staging (Google sign-in strategy)

Google sign-in cannot be automated. The suite never touches Google. Instead
`tests/e2e/helpers/session.ts` creates a `TEST ` user through the Supabase Auth admin API with the
secret key, signs it in with a password that exists only for that run, and injects the session cookie.
Guard rails built into the helper: it refuses to run unless `E2E_STAGING=1`, refuses any Supabase URL
other than the staging project ref, refuses any email not starting `test-`, and only deletes users it
created itself. It is never used against production.

Required environment (never committed): `E2E_STAGING=1`, `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`.

## Gate evidence

`docs/qa/evidence.md` records the exact commands and results for the current branch state.
