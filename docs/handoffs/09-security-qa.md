# Hand-off: Agent 09, Security and QA

**Status: ready to merge** (test infrastructure and first security review). Playwright part is
written but not yet runnable; see requests.

## Built

- `tests/security/` (fixtures, isolation, payments, assessments, schema-audit, source-audit): 119 tests.
- `tests/e2e/` Playwright config, access, public-site (a11y, mobile, contact form), signed-in (staging only) specs, staging session helper.
- `docs/security-review.md` (prioritised defects), `docs/qa/README.md`, `docs/qa/evidence.md`.
- No feature code, migration, `package.json` or other agent's file was changed.

## Verified

`npm run verify` passes; 264/264 tests; live smoke check of redirects, headers, sign-out and
callback (see `docs/qa/evidence.md`).

## Not verified

Playwright execution, anything on staging (no keys here), storage upload tests as two students,
phone-width and bilingual screens, axe. `docs/qa/e2e-staging.md` is not written yet.

## Migrations / interfaces

None added. Tests read the existing migrations and `supabase/seed.sql`.

## Requests

- **Agent 01 (urgent-ish, none critical):** add `@playwright/test` and `@axe-core/playwright`
  as devDependencies, a `test:e2e` script, and run `npx playwright install chromium`. Then ask me
  to remove the `@ts-nocheck` lines. Also route the defects below.
- **Agent 02:** DEFECT-006 open redirect in `src/lib/auth/roles.ts` `safeRedirectPath` (`/..//evil.example`).
  Add `import "server-only"` to `src/lib/supabase/server.ts`.
- **Agent 01 / 04:** DEFECT-001, a deactivated profile keeps database-level paid access.
- **Agent 06 / 01:** DEFECT-002/003/004 (duplicate bank references, unlimited pending slips,
  unchecked `slip_path`) and a surplus-payment warning.
- **Agent 10 / 08:** decide CSP and HSTS (DEFECT-005).

## Known issues

When a defect is fixed, its `DEFECT-nnn` test fails on purpose; flip the assertion as the message says.
