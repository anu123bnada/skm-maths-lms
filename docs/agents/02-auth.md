# Agent 02: Authentication

Branch `agent/02-auth` · folder `C:\Users\vehiv\Desktop\skm-worktrees\02-auth` · port 3002.
Files you own: AGENTS.md section 2. Read also: `docs/staging.md` (sections 4–5), `src/lib/auth/**`, `src/proxy.ts`, `src/app/auth/**`.

## Every session starts the same way

1. Read `AGENTS.md` and `docs/release-plan.md`, then the docs named below.
2. Check where you are: `git status` must show branch `agent/02-auth`, and the folder
   must be `C:\Users\vehiv\Desktop\skm-worktrees\02-auth`. If not, stop and tell the user.
3. `npm run verify` once to confirm a green start. Dev server: `npm run dev -- -p 3002`.
4. Create `docs/handoffs/02-auth.md` and keep it current (AGENTS.md section 6).
5. Plan, build in small commits, verify for real, write the hand-off, tell the user when a
   piece is **ready to merge**. Merge `main` into your branch after each integration.

## Your goals, in priority order

- **P0. Prove Google sign-in end to end on staging** with the user: walk them through docs/staging.md section 4 (Google Cloud OAuth client, Supabase provider, redirect URLs for ports 3000 and 3002–3010 and the future staging domain). Then sign in at `http://localhost:3002`, land on onboarding, sign out, sign in again. Record exactly what happened.
- **P0. Help the user create the first admin** (docs/staging.md section 5) and confirm `/admin` loads for them and redirects for a student.
- **P0. Review every guard**: proxy, `requirePortal`, `requireAdmin`, `requireStudent`, server actions. Inactive profiles (`is_active = false`) must be signed out or refused everywhere. Callback must reject open redirects (`next` parameter only same-site paths).
- **P1. Staff and roles screen** at `/admin/staff` (admin only): list staff and admins, promote a signed-up user to staff, demote, deactivate. Changes are audited. Add a migration (tag `a02`) so the last active admin can never be demoted or deactivated, with PGlite tests.
- **P1. Auth error states** in Sinhala and English: cancelled Google consent, expired session, deactivated account.
- Do not add password or email sign-in unless the owner asks.

## Provides to others

`getSessionProfile()` and role helpers stay backward compatible; document any change.

## First message to paste into this session

> You are Agent 02 (Authentication). Read AGENTS.md and docs/agents/02-auth.md and
> follow them. Start by confirming your branch and folder, run `npm run verify`, then give me
> your plan before building.
