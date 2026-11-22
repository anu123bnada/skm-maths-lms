# Gate evidence (Agent 09), final revalidation

`main` at `24be88f` merged into `claude/security-qa-tests-cab5ca`. 19 November 2026.
Per-gate verdicts: `docs/qa/acceptance-report.md`.

| Command                                                                  | Result                               |
| ------------------------------------------------------------------------ | ------------------------------------ |
| `npm ci`                                                                 | 0 vulnerabilities                    |
| `npx vitest run --maxWorkers=2`                                          | 30 files, **555 tests passed**       |
| `npx prettier --check .`, `npx eslint .`, `npx tsc --noEmit`             | clean                                |
| `npm run build`                                                          | succeeded                            |
| `next start -p 3009`, then Playwright (desktop + Pixel 7, `--workers=2`) | **230 passed, 0 failed, 16 skipped** |
| History scan for keys, JWTs, private keys (all commits)                  | only the dummy CI value              |

Skipped by design: 6 contact-form tests (the form renders only when the server has the service key)
and 10 signed-in specs (need staging access).

Live response headers on the production build include a Content-Security-Policy (`default-src 'self'`,
`object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`, video frames limited to
YouTube-nocookie and Vimeo), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy`, `Permissions-Policy`, no `X-Powered-By`.

Notes: running every PGlite suite in parallel exhausts memory on a busy machine; use `--maxWorkers=2`.
Playwright was run with `E2E_CHROMIUM_PATH` pointing at an installed Chromium.

## Not run

Anything signed in on staging, Google sign-in, Storage API and signed URLs, a production
deployment, `npm run verify:staging`. See the acceptance report for the exact blockers.

## 20 November 2026 final run (main 207af3f)

- vitest --maxWorkers=2: 39 files, 635 passed.
- npm run build and npm audit --omit=dev: clean, 0 vulnerabilities.
- Playwright on next start: 225 passed, 7 failed (30 s timeouts under load), 16 skipped; the 7 rerun alone with one worker plus related specs: 41/41 passed.
- Staging signed-in run: not possible (no staging variables), NOT TESTED.

## 21 November 2026 re-run (main 013bbe3)

- vitest --maxWorkers=1: 42 files, 656 passed (a 2-worker run crashed on memory and was rerun).
- Playwright on next start: 231 passed, 1 timeout under load (rerun alone: passed), 16 skipped.
- Staging signed-in, production no-test-data, deployed HTTPS: NOT TESTED (no access, no deployment).

## 21 November 2026, production site (read-only)

- https://skm-maths-lms.vercel.app: health ok, headers/CSP/HSTS as expected, signed-out redirects, bundle secret scan clean; Playwright GET-only specs 232 passed, 0 failed (2 browser crashes rerun green).
- Production API probes were not run (refused by permission check); not tested.
