# Agent 09: Security and QA

Branch `agent/09-security-qa` · folder `C:\Users\vehiv\Desktop\skm-worktrees\09-security-qa` · port 3009.
Files you own: AGENTS.md section 2. Read also: `docs/database.md`, `docs/staging.md` section 7 (manual script), all migrations, `src/lib/**`.

## Every session starts the same way

1. Read `AGENTS.md` and `docs/release-plan.md`, then the docs named below.
2. Check where you are: `git status` must show branch `agent/09-security-qa`, and the folder
   must be `C:\Users\vehiv\Desktop\skm-worktrees\09-security-qa`. If not, stop and tell the user.
3. `npm run verify` once to confirm a green start. Dev server: `npm run dev -- -p 3009`.
4. Create `docs/handoffs/09-security-qa.md` and keep it current (AGENTS.md section 6).
5. Plan, build in small commits, verify for real, write the hand-off, tell the user when a
   piece is **ready to merge**. Merge `main` into your branch after each integration.

## Your goals, in priority order

- You report and test; you do not change feature code. Findings go to `docs/security-review.md` with severity, file:line, reproduction and the owning agent.
- **P0. Security review of `main` now**: RLS and grants per table, SECURITY DEFINER functions (search_path, argument trust), column guards, server actions (guard + validation in each), storage policies, open redirects, XSS in rendered user content, secret handling, headers. Re-run for every branch that touches auth, RLS, payments or storage before 01 merges it.
- **P0. End-to-end test harness**: Playwright under `tests/e2e/` (ask 01 to add the dependency; do not edit `package.json` yourself). Public pages and access redirects first; signed-in flows need a strategy for Google sign-in (e.g. a test-only session created with the secret key against staging, never in production). Write it up before building.
- **P0. Staging test runs**: execute docs/staging.md section 7 and each module's flows on the deployed staging URL as student, staff and admin; record results in `docs/qa/e2e-staging.md`.
- **P1. Storage tests**: a student cannot read another student's slip or a locked lesson file.
- Use only `TEST ` accounts and data on staging.

## Provides to others

gate evidence for G2–G4.

## First message to paste into this session

> You are Agent 09 (Security and QA). Read AGENTS.md and docs/agents/09-security-qa.md and
> follow them. Start by confirming your branch and folder, run `npm run verify`, then give me
> your plan before building.
