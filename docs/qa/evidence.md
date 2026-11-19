# Gate evidence (Agent 09), final audit

Branch `claude/security-qa-tests-cab5ca` = `main` at `37792e1` plus Agent 09 tests. 19 November 2026.
Details per gate: `docs/qa/acceptance-report.md`.

| Command                                                                   | Result                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx vitest run --maxWorkers=2`                                           | 29 files, **551 tests passed** (189 in `tests/security/`)                                                                                                                                                                                    |
| `npm run verify`                                                          | passed (format, migrations, lint, types, tests, build)                                                                                                                                                                                       |
| `npm audit` / `npm audit --omit=dev`                                      | 0 vulnerabilities                                                                                                                                                                                                                            |
| History scan for keys, JWTs, private keys                                 | only the dummy CI value `sb_secret_ci_dummy_...`                                                                                                                                                                                             |
| Playwright on `next start` (production build, port 3009), desktop + phone | access 20/20 after test fixes; i18n 51/52 (`/timetable` Sinhala phone fails, DEFECT-009); public-site: only axe `color-contrast` fails (DEFECT-008); 16 skipped by design (contact form needs the service key; signed-in specs need staging) |

Note on parallelism: running every PGlite suite at once exhausts memory on a busy machine
(`Array buffer allocation failed`). Use `--maxWorkers=2` when other agents are working.

Playwright was installed with `npm i --no-save @playwright/test@1.57.0 @axe-core/playwright` and run
with `E2E_CHROMIUM_PATH` pointing at an installed Chromium, because the matching browser download
was too slow. `package.json` was not changed.

## Not run

Everything on staging or a deployment: Google sign-in, signed-in journeys, Storage API and signed
URLs, deployed headers (HSTS), `docs/staging.md` section 7. No staging URL or keys were available.
