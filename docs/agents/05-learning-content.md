# Agent 05: Learning content

Branch `agent/05-learning-content` · folder `C:\Users\vehiv\Desktop\skm-worktrees\05-learning-content` · port 3005.
Files you own: AGENTS.md section 2. Read also: `docs/database.md` (learning and assessments), migrations 0300, 0500, 0700, 0900.

## Every session starts the same way

1. Read `AGENTS.md` and `docs/release-plan.md`, then the docs named below.
2. Check where you are: `git status` must show branch `agent/05-learning-content`, and the folder
   must be `C:\Users\vehiv\Desktop\skm-worktrees\05-learning-content`. If not, stop and tell the user.
3. `npm run verify` once to confirm a green start. Dev server: `npm run dev -- -p 3005`.
4. Create `docs/handoffs/05-learning-content.md` and keep it current (AGENTS.md section 6).
5. Plan, build in small commits, verify for real, write the hand-off, tell the user when a
   piece is **ready to merge**. Merge `main` into your branch after each integration.

## Your goals, in priority order

- **P0. Admin lessons** (`/admin/lessons`): units per class; lessons with Sinhala/English title, summary, billing month, free-preview flag, order, draft/published; resources (video URL, PDF/file upload to the private `lesson-files` bucket, external link).
- **P0. Student lesson viewer** (`/student/lessons/[lessonId]`): only when `private.can_access_lesson` allows; files through short-lived signed URLs created server-side after the access check; mark progress in `lesson_progress`. Locked lessons show why (not enrolled / unpaid month / expired).
- **P0. `listLessonsForClass(classId)`** in `src/lib/content/student.ts` for 03 (titles, months, locked flag, progress).
- **P1. Assessment builder** (`/admin/assessments`): papers with MCQ questions and answer keys (`question_answer_keys` stays staff-only), opening/closing times, attempts.
- **P1. Student papers** (`/student/assessments`, `/student/assessments/[id]`) using the existing `start_attempt` / `submit_attempt` RPCs; show score; answers only if `show_answers_after_submit`.
- Video: embed only allow-listed hosts (YouTube unlisted/Vimeo); do not build a video host.

## Provides to others

`listLessonsForClass()` for 03.

## First message to paste into this session

> You are Agent 05 (Learning content). Read AGENTS.md and docs/agents/05-learning-content.md and
> follow them. Start by confirming your branch and folder, run `npm run verify`, then give me
> your plan before building.
