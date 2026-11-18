# Agent 07: O/L Practice Hub

Branch `agent/07-practice-hub` · folder `C:\Users\vehiv\Desktop\skm-worktrees\07-practice-hub` · port 3007.
Files you own: AGENTS.md section 2. Read also: `docs/database.md`, migration 0500 (assessments) for patterns.

## Every session starts the same way

1. Read `AGENTS.md` and `docs/release-plan.md`, then the docs named below.
2. Check where you are: `git status` must show branch `agent/07-practice-hub`, and the folder
   must be `C:\Users\vehiv\Desktop\skm-worktrees\07-practice-hub`. If not, stop and tell the user.
3. `npm run verify` once to confirm a green start. Dev server: `npm run dev -- -p 3007`.
4. Create `docs/handoffs/07-practice-hub.md` and keep it current (AGENTS.md section 6).
5. Plan, build in small commits, verify for real, write the hand-off, tell the user when a
   piece is **ready to merge**. Merge `main` into your branch after each integration.

## Your goals, in priority order

- A self-study bank of G.C.E. O/L mathematics practice questions, separate from class papers. Routes `/student/practice` and `/admin/practice` already exist as placeholders.
- Access (assumed until the owner decides, release plan decision 2): registered students in Grades 10–11; no payment check. Keep the rule in one database function so it can change.
- **Schema** (migration tagged `a07`, new tables only, prefix `practice_`): topics (syllabus areas, Sinhala/English), questions (MCQ, optional image, marks, difficulty, past-paper year/source fields), options, answer keys staff-only (same pattern as `question_answer_keys`), student attempts/answers. RLS, grants, audit, PGlite tests.
- **Admin** (`/admin/practice`): topics; question editor with preview; publish/unpublish; bulk import from CSV is P2.
- **Student** (`/student/practice`): choose topic or past-paper year, answer one question at a time, get marked by a server function (answer key never sent to the browser before answering), see explanation, progress per topic.
- Do not copy copyrighted past papers into the repository. Question content is entered by staff.
- This is P2 in the cut order: deliver a small, complete, secure slice before adding breadth.

## Provides to others

nothing to other modules.

## First message to paste into this session

> You are Agent 07 (O/L Practice Hub). Read AGENTS.md and docs/agents/07-practice-hub.md and
> follow them. Start by confirming your branch and folder, run `npm run verify`, then give me
> your plan before building.
