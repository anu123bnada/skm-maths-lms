# Hand-off: Agent 09, Security and QA (final audit)

**Status: ready to merge** (tests and reports). **Release verdict: not ready for security sign-off**;
see `docs/qa/acceptance-report.md` for every gate as PASS / FAIL / NOT TESTED.

## Built since the first hand-off

- `tests/security/payments.test.ts` rewritten for the hardened billing migration (regressions for
  DEFECT-002/003/004 and over-payment, approval permissions, receipt ownership, waivers, generation).
- `tests/security/storage-and-roles.test.ts`: lesson-file, payment-slip and avatar Storage policies,
  role escalation, inactive accounts, staff-only RPCs.
- Schema audit now pins the 19 callable RPCs and checks every SECURITY DEFINER RPC trusts `auth.uid()`
  or a role check; source audit covers the new actions and the one allowed JSON-LD HTML injection.
- Playwright: `i18n.spec.ts`, `E2E_CHROMIUM_PATH` support, stricter secret check (decoded JWT role),
  run for real on a production build (desktop + phone).
- Reports: `docs/qa/acceptance-report.md`, `docs/qa/evidence.md`, status banner in `docs/security-review.md`.

## Verified

`npm run verify` passes; 551/551 unit and database tests; Playwright results in the evidence file.
`npm audit` clean; secret scan clean.

## Not verified

Anything needing staging or a deployment (no URL or keys were available): Google sign-in, signed-in
journeys, Storage API, signed URLs, deployed headers, staging section 7.

## Migrations / interfaces

None added.

## Requests

- **Agent 01 (blocking for sign-off):** DEFECT-001 migration (`student_is_enrolled` must require an
  active profile); add `@playwright/test`, `@axe-core/playwright`, `test:e2e`; provide the staging URL
  and keys for a staging run; consider adding `test-results/` and `playwright-report/` to `.gitignore`.
- **Agent 08:** DEFECT-008 (footer `text-white/45` -> about `/55`), DEFECT-009 (`/timetable` phone overflow).
- **Agent 02:** DEFECT-006 (fix `safeRedirectPath`, low), DEFECT-007 (`server-only`).
- **Agent 10 / 08:** CSP decision; confirm HSTS on the real deployment.

## Known issues

Tests pinned to open defects fail on purpose when the fix lands; flip the assertion as the message says.
The 16 skipped Playwright tests are skipped by design (see evidence).
