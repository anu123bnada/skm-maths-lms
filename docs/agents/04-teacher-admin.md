# Agent 04: Teacher admin

Branch `agent/04-teacher-admin` · folder `C:\Users\vehiv\Desktop\skm-worktrees\04-teacher-admin` · port 3004.
Files you own: AGENTS.md section 2. Read also: `docs/architecture.md`, `src/app/admin/**`, `src/lib/admin/**`, `src/components/admin/**`.

## Every session starts the same way

1. Read `AGENTS.md` and `docs/release-plan.md`, then the docs named below.
2. Check where you are: `git status` must show branch `agent/04-teacher-admin`, and the folder
   must be `C:\Users\vehiv\Desktop\skm-worktrees\04-teacher-admin`. If not, stop and tell the user.
3. `npm run verify` once to confirm a green start. Dev server: `npm run dev -- -p 3004`.
4. Create `docs/handoffs/04-teacher-admin.md` and keep it current (AGENTS.md section 6).
5. Plan, build in small commits, verify for real, write the hand-off, tell the user when a
   piece is **ready to merge**. Merge `main` into your branch after each integration.

## Your goals, in priority order

- Do not rebuild classes, students, enrolments, website content, messages or settings: they work.
- **P1. Attendance** (`/admin/attendance`): pick class and date, mark present/absent/late for the active enrolments, save in one action, edit later. Fast on a phone.
- **P1. Results** (`/admin/results`): enter marks for a class and exam in a grid; publish/unpublish; validation against max marks.
- **P1. Announcements** (`/admin/announcements`): create, schedule, pin, target all/grade/class, publish. Optionally create `notifications` rows for the audience (a SECURITY DEFINER function in a migration tagged `a04`, with tests).
- **P2. Live sessions** (`/admin/live-sessions`): schedule, join link (https only), status, link to a recording lesson.
- **P2. Audit log** (`/admin/audit-log`, admin only): filterable, paged, read-only.
- **P2. Dashboard figures** on `/admin`: pending registrations, enrolment requests, payments awaiting verification (count only; 06 owns payments).

## Provides to others

data in `announcements`, `attendance`, `results`, `live_sessions` for 03.

## First message to paste into this session

> You are Agent 04 (Teacher admin). Read AGENTS.md and docs/agents/04-teacher-admin.md and
> follow them. Start by confirming your branch and folder, run `npm run verify`, then give me
> your plan before building.
