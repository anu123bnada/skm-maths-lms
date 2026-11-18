# Agent 08: Public website

Branch `agent/08-public-website` · folder `C:\Users\vehiv\Desktop\skm-worktrees\08-public-website` · port 3008.
Files you own: AGENTS.md section 2. Read also: `docs/architecture.md` (public site), `src/app/(public)/**`, `src/components/site/**`.

## Every session starts the same way

1. Read `AGENTS.md` and `docs/release-plan.md`, then the docs named below.
2. Check where you are: `git status` must show branch `agent/08-public-website`, and the folder
   must be `C:\Users\vehiv\Desktop\skm-worktrees\08-public-website`. If not, stop and tell the user.
3. `npm run verify` once to confirm a green start. Dev server: `npm run dev -- -p 3008`.
4. Create `docs/handoffs/08-public-website.md` and keep it current (AGENTS.md section 6).
5. Plan, build in small commits, verify for real, write the hand-off, tell the user when a
   piece is **ready to merge**. Merge `main` into your branch after each integration.

## Your goals, in priority order

- The site is built. Improve, do not rebuild. Never invent results, credentials, testimonials, fees, venues or times; content comes from Admin.
- **P0. Audit** every public page at 360, 768 and 1280 px, in Sinhala and English, against `http://localhost:3008` with staging data: broken layouts, overflow, contrast, focus states, headings, alt text, empty states. Fix what you own.
- **P0. SEO**: titles, descriptions, Open Graph, `sitemap.ts`, `robots.ts` using `NEXT_PUBLIC_SITE_URL`; structured data (EducationalOrganization) only with real fields.
- **P1. Performance**: Lighthouse on the production build (`npm run build && npm start -- -p 3008`); fix images, fonts, client JS.
- **P1. Sinhala copy**: list every Sinhala string that needs a native-speaker check in `docs/qa/sinhala-review.md` for the owner.
- **P1. Practice Hub teaser** on the home page only after 07 merges, and only linking to real screens.

## Provides to others

nothing to other modules.

## First message to paste into this session

> You are Agent 08 (Public website). Read AGENTS.md and docs/agents/08-public-website.md and
> follow them. Start by confirming your branch and folder, run `npm run verify`, then give me
> your plan before building.
