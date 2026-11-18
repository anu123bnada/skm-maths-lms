# Hand-off: Agent 10 (DevOps and deployment)

Status: **in progress** (repository-side work complete; the external steps in `docs/deployment.md`
sections 2–6 need the owner's accounts and are not done).

Worked on branch `claude/production-release-prep-b7ab7c` (the worktree provided), not
`agent/10-devops`; Agent 01 should merge this branch.

## Built

- `vercel.json`: install/build commands, region `sin1`, HSTS and COOP headers.
- `src/app/api/health/route.ts`: liveness and `?deep=1` readiness (Supabase Auth reachable,
  server secret configured; 503 when degraded; no values returned).
- `src/instrumentation.ts`: structured, PII-free server error log line for Vercel logs.
- `scripts/deploy-check-env.mjs`, `scripts/deploy-secret-scan.mjs`, `scripts/deploy-smoke.mjs`.
- `.github/workflows/ci.yml`: dummy server secret, build-output secret scan, runtime `npm audit`.
- `.github/workflows/smoke.yml`: manual and 30-minute smoke test against `PRODUCTION_URL`.
- `tests/ops/health.test.ts`.
- `docs/deployment.md`: env matrix, Supabase/OAuth/domain setup, deploy procedure, monitoring,
  backup and restore plan, rollback, release-day runbook, G5 checklist, handover, external needs.

## Verified

See the final report in the session; commands: `npm run verify`, secret scan after build, and
`deploy-smoke.mjs` against a local `next start`. **Not verified:** anything against Vercel,
production Supabase, Google, a real domain or HTTPS (none exist yet), CI on GitHub (no remote),
signed-in flows.

## Migrations

None.

## Requests for other agents

- **01**: apply production migrations; `package.json` change if Sentry is wanted
  (`@sentry/nextjs`) or dev-tool audit upgrade; add `"deploy:smoke"` scripts if desired;
  consider a `next.config.ts` CSP once 08 lists third-party origins.
- **02**: `/api/health` passes through `src/proxy.ts` (public path); no change needed. Confirm
  Supabase production redirect list in `docs/deployment.md` section 4.
- **08**: `robots.ts` should disallow all crawling when `VERCEL_ENV !== "production"`.
- **09**: review `scripts/deploy-smoke.mjs` and storage settings (section 4); add signed-in E2E.

## Known issues

- Smoke test fails on purpose while public settings contain `PLACEHOLDER`.
- No client-side error monitoring yet; no restore drill yet.
