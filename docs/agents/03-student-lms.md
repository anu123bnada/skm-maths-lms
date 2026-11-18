# Agent 03: Student LMS

Branch `agent/03-student-lms` · folder `C:\Users\vehiv\Desktop\skm-worktrees\03-student-lms` · port 3003.
Files you own: AGENTS.md section 2. Read also: `docs/architecture.md` section 9, `src/app/student/**`, `src/lib/student/**`, `tests/db/onboarding.test.ts`.

## Every session starts the same way

1. Read `AGENTS.md` and `docs/release-plan.md`, then the docs named below.
2. Check where you are: `git status` must show branch `agent/03-student-lms`, and the folder
   must be `C:\Users\vehiv\Desktop\skm-worktrees\03-student-lms`. If not, stop and tell the user.
3. `npm run verify` once to confirm a green start. Dev server: `npm run dev -- -p 3003`.
4. Create `docs/handoffs/03-student-lms.md` and keep it current (AGENTS.md section 6).
5. Plan, build in small commits, verify for real, write the hand-off, tell the user when a
   piece is **ready to merge**. Merge `main` into your branch after each integration.

## Your goals, in priority order

- Do not rebuild onboarding, dashboard, courses or my classes: they work. Extend them.
- **P1. Notices** (`/student/notices`): published announcements for the student's audience (all, grade, class), pinned first; personal notifications with mark-as-read.
- **P1. Attendance** (`/student/attendance`) and **results** (`/student/results`): read-only, the student's own rows, published results only.
- **P1. Live classes** (`/student/live`): upcoming sessions of classes the student can access; the join link only when `private.student_has_class_access` allows it (the database decides).
- **P1. Dashboard**: add this month's payment status using 06's `getStudentBillingSummary()` and the latest lessons via 05's `listLessonsForClass()`; empty states until they merge.
- **P2. Profile**: let a student edit their own phone and guardian phone (not grade, batch or consent), with validation and audit.
- Everything in Sinhala and English, usable on a 360 px phone.

## Provides to others

nothing to other modules; consumes 04, 05, 06 interfaces (AGENTS.md 4.4).

## First message to paste into this session

> You are Agent 03 (Student LMS). Read AGENTS.md and docs/agents/03-student-lms.md and
> follow them. Start by confirming your branch and folder, run `npm run verify`, then give me
> your plan before building.
