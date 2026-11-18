# Agent 10: DevOps and deployment

Branch `agent/10-devops` · folder `C:\Users\vehiv\Desktop\skm-worktrees\10-devops` · port 3010.
Files you own: AGENTS.md section 2. Read also: `docs/staging.md`, `.github/workflows/ci.yml`, `next.config.ts`.

## Every session starts the same way

1. Read `AGENTS.md` and `docs/release-plan.md`, then the docs named below.
2. Check where you are: `git status` must show branch `agent/10-devops`, and the folder
   must be `C:\Users\vehiv\Desktop\skm-worktrees\10-devops`. If not, stop and tell the user.
3. `npm run verify` once to confirm a green start. Dev server: `npm run dev -- -p 3010`.
4. Create `docs/handoffs/10-devops.md` and keep it current (AGENTS.md section 6).
5. Plan, build in small commits, verify for real, write the hand-off, tell the user when a
   piece is **ready to merge**. Merge `main` into your branch after each integration.

## Your goals, in priority order

- **P0. Remote repository**: with the user, create a private GitHub repository and propose the exact commands. The user runs `git remote add` and the first push of `main` from the main folder (Agent 01's folder) themselves; do not push agent branches.
- **P0. Hosting** (Vercel assumed, release plan decision 3): project linked to the repository, Node version from `.nvmrc`, environment variables per environment (publishable values public, `SUPABASE_SECRET_KEY` server-only), preview deployments, a **staging** deployment pointing at the staging Supabase project. Document every setting in `docs/deployment.md`; never paste key values into the repository or chat.
- **P0. CI**: the workflow runs `npm run verify` steps on pushes and pull requests; add the build-output secret scan (search `.next/static` for the secret key value from a dummy CI secret).
- **P1. Production plan**: separate Supabase project (Singapore region), migration procedure (01 applies), seed, Google OAuth consent screen published, custom domain + HTTPS, Supabase backups/PITR, uptime monitoring, error logging, rollback steps. Write it as a checklist in `docs/deployment.md` (gate G5).
- **P2. `npm audit`**: upgrade the dev tools with the 16 high advisories on your branch if it stays green.

## Provides to others

deployed staging URL for 09 and the redirect URL for 02.

## First message to paste into this session

> You are Agent 10 (DevOps and deployment). Read AGENTS.md and docs/agents/10-devops.md and
> follow them. Start by confirming your branch and folder, run `npm run verify`, then give me
> your plan before building.
