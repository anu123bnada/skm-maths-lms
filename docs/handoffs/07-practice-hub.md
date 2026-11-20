# Hand-off: Agent 07, Mathematics Practice Hub

**Status: ready to merge, with two things only Agent 01 can do** (apply the migration, flip nothing else).
Nothing here has been run against the shared Supabase project or in a signed-in browser: see
"Not verified".

Branch note: this work was done on `claude/math-practice-hub-cfeb60` in the worktree
`.claude/worktrees/math-practice-hub-cfeb60`, not on `agent/07-practice-hub`. Merge that branch
(or rename it) as Agent 01 prefers. `npm ci` was run in the worktree so the build could resolve
`next`; `package.json` and `package-lock.json` are untouched.

## What was built

A Grade 6–11 practice bank, separate from class assessments. Everything is stored in new
`practice_*` tables; no existing table is altered.

| Area                  | What it does                                                                                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Question bank         | Topics per grade (Sinhala/English), questions with difficulty (easy/medium/hard), marks, optional paper and number, source note, draft/published/archived              |
| Past papers           | `practice_papers`: kind (past paper / model paper / teacher's set), year, time limit, source note. Staff type the questions in; **no paper content ships in the repo** |
| Quizzes               | Topic quiz (5–30 random published questions, optional difficulty, optional 10–60 min limit) or a paper (its own question order and time limit)                         |
| Answering and scoring | Answers saved one by one; `practice_submit_attempt` marks MCQs against the key on the server                                                                           |
| Manual answers        | `written` questions are stored and **not** auto-marked. A teacher marks them on `/admin/practice/marking` (`practice_mark_answer`)                                     |
| History and progress  | Attempt history, per-topic answered/correct, overall stats, revision dashboard (weakest topics first)                                                                  |
| Teacher screens       | Topics, papers, question editor with preview, publish/unpublish, marking queue, per-topic result summary, recent attempts                                              |

### How "manual-answer grading" is kept honest

- MCQ marks (`auto_score` / `auto_max`) and written marks (`manual_score` / `manual_max`) are separate columns and separate numbers on screen.
- A submitted attempt with unmarked written answers has status `submitted` ("Awaiting marking"). The student sees the MCQ score, a count of written answers waiting, and **no total** until a teacher has marked all of them (status `graded`).
- `practice_mark_answer` refuses MCQ answers (`practice_not_manual`) and non-staff callers.
- A blank written answer is filed at 0 with nothing to mark.

### Access rule (one place)

`private.practice_can_access(student_id, grade_id)`: an **active** student, with an active
profile, practises the bank of **their own grade**. No payment check. Topics and papers are
visible to students only when published and passing this function; to change the rule, replace
that one function. The original brief assumed Grades 10–11 only; the task for this session said
Grades 6–11, so every grade is open to its own students. **Decided by the user (18 Nov 2026): own grade only**, so Grade 10 and 11 students do not see each other's grade. Release-plan decision 2 (payment/enrolment) remains the owner's call.

### Security model

- Students have `select` only on their own attempt rows; every write is a SECURITY DEFINER function that reads `auth.uid()`, never an argument.
- Questions and options are readable by a student only inside one of their own attempts (`private.practice_in_own_attempt`).
- `practice_answer_keys` has **no student policy**. Keys and explanations come back only from `practice_attempt_review()`, and only once the attempt is no longer `in_progress`.
- Time limit: `practice_save_answer` rejects any save after `expires_at` (`practice_time_up`). `practice_submit_attempt` closes an expired attempt and sets `timed_out`; the student page and `practice_start_attempt` do that automatically, so an expired quiz cannot be kept open. The browser clock decides nothing.
- One open attempt per student (partial unique index). Starting the same quiz resumes it; a different one is refused until the first is finished.
- Question marks are copied into `practice_attempt_questions` when the attempt starts, so later edits do not change a result in progress.
- Questions or topics that have attempts cannot be deleted (`on delete restrict`); staff archive them.
- A published MCQ must have two options and a key, and cannot lose them while live (triggers).
- Audit trail on topics, papers, questions and keys. Attempt tables are not audited (too chatty).
- **No service-role client is used anywhere in this module.**

## Migration

`supabase/migrations/20261118120500_a07_practice_hub.sql` (new, not yet applied).
Agent 01: after merging, `supabase db push`, then `npm run check:migrations -- --lock`.
It creates 8 tables, 4 enums, 9 functions in `private`/`public`, all with revoke-then-grant.
If it sorts before something applied by then, rename it to a later UTC timestamp.

Public functions (all `authenticated` only): `practice_start_attempt`, `practice_save_answer`,
`practice_submit_attempt`, `practice_attempt_review`, `practice_mark_answer` (staff),
`practice_topic_overview`, `practice_paper_overview`, `practice_staff_summary` (staff).

## Verification

Run in this worktree:

- `npm run verify`: format, migration check, lint, typecheck, **199 tests pass**, production build OK.
- `tests/db/practice.test.ts` (26 PGlite tests, real roles `anon`/`authenticated`): access by grade and status, answer-key secrecy, MCQ scoring, written answers left for a teacher, manual marking limits, timed quizzes (deadline set, late save rejected, timed-out flag, stale attempt closed on next start), one open attempt, cross-student isolation, direct-write bypass attempts, review only after finishing, publish/live-question guards, grade consistency, staff vs student content rights, audit, progress and summary functions.
- `src/lib/practice/practice.test.ts` (28 unit tests): percentages, honest summaries, countdown helpers, revision plan, error mapping, form parsers.

## Not verified

- **No screen was opened in a browser.** There is no `.env.local` in this worktree and no test student or staff account was available, so the student pages (`/student/practice`, quiz, result) and admin pages (`/admin/practice`, questions, marking) have only been type-checked, linted and built. Sinhala rendering, phone width, and the quiz timer in a real browser are unchecked.
- The migration has not been applied to Supabase. SQL behaviour is proven on PGlite only, which has no PostgREST: the `supabase-js` calls (embedded selects such as `practice_topics ( name_en )`, `.rpc(...)`, `.upsert(... onConflict)`) are unexercised against a real project.
- Sinhala strings in `src/i18n/modules/practice.ts` are unreviewed machine-quality text. The admin screens are English only, like the other admin screens.
- Autosave of written answers on blur, and automatic submit at zero, are untested in a browser.

## Changes to files I do not own (please merge or adjust)

1. `tests/db/migrations.test.ts`: the "create exactly the documented tables" test now ignores tables prefixed `practice_`. Other modules will hit the same test; a better fix is a per-module table list owned by 01/09.
2. `src/lib/routes.ts`: my two lines only, `student.practice` and `admin.practice` set to `live` with their tables.

## Requests for Agent 01

- **Routes to register** (pages exist; not in `routes.ts` because 01 owns structure): `/student/practice/attempt/[attemptId]` (student, dynamic, no nav), `/admin/practice/questions`, `/admin/practice/questions/new`, `/admin/practice/questions/[questionId]`, `/admin/practice/marking` (admin, staff, no nav). They are access-controlled by the portal prefix and by each page.
- **Proposed text for `docs/database.md`**: add `20261118120500_a07_practice_hub.sql` to the migration table; new section "Practice Hub" with the policy summary above and the function list.
- **Seed**: no practice data is seeded on purpose. The first topics and questions must be entered by staff.

## Requests for Agent 09 (security review)

- Read `private.practice_finalize`, `practice_start_attempt` and `practice_attempt_review`: the SECURITY DEFINER paths that decide marks and reveal keys.
- Try to read another student's attempt, to save after expiry, and to read `practice_answer_keys` as a student.

## Interfaces provided

None to other modules. Reads `students`, `profiles`, `grades`, `publish_status`, `private.is_staff()`, `private.set_updated_at()`, `private.write_audit_log()`.

## Known issues and decisions for later

- Question text is plain text, with line breaks kept. There is no maths typesetting (no LaTeX/KaTeX), so staff write `x^2 + 3x - 4 = 0` as text.
- `image_path` columns exist but there is no upload UI or storage bucket yet. Image questions are not supported.
- No CSV import (P2 within P2).
- The review of a finished attempt shows the **current** key. If staff change a key after students attempted, the stored marks stay as awarded, but the review could disagree. The editor warns when a question has been attempted.
- Revision "accuracy" counts a written answer as correct only when it received full marks.
- A student who loses access (suspended) keeps their history and can still read finished attempts; they cannot start new ones.
- Staff cannot open the student quiz pages (the student portal is for students only); the editor preview and the review function are their view.

## Release pass, 19 November 2026

- `main` already contains this module (merge `236c22f`). I merged `main` back into this branch and re-ran the checks.
- Practice tests on the merged tree: **54 of 54 pass** (`tests/db/practice.test.ts`, `src/lib/practice`). The security audit's server-action check passes for the practice actions.
- The migration `20261118120500_a07_practice_hub.sql` is **still not in `supabase/migrations.lock.json`**, so it has not been applied to the shared project. Agent 01 must run `supabase db push` then `npm run check:migrations -- --lock`. Until then the practice screens will error against the real database.
- Failures on the merged tree that are **not in this module**: `docs/handoffs/08-public-website.md` fails `format:check`; `tests/security/payments.test.ts` and two `isolation.test.ts` cases (payments/invoices, Agents 06/09); `source-audit` flags `src/app/admin/payments/actions.ts` (`verifyPayment` has no guard) and `src/app/(public)/layout.tsx` (HTML-injection pattern). Several large PGlite files also crash their worker when run in parallel on this machine (exit 2147483651); `lesson-content` and `teaching-admin` pass when run serially.
- **Browser testing has still not been done.** The worktree has no `.env.local`, and I may not take keys from another agent's folder. Needed: staging keys in this worktree's `.env.local`, the migration applied, one `TEST` staff/admin account, and one active `TEST` Grade 10 student (plus one in another grade to check isolation).

### Browser pass, 20 November 2026 (partial)

Dev server on port 3007 against the staging project, in the built-in browser, signed in as an
existing **Grade 10 student**. Checked and working:

- `/student/practice` renders with real data calls: the migration is applied (the overview
  functions return without error), and with no published content it shows the honest empty states.
- Sinhala and English both render (`lang` switches, page text changes after reload). At 375 px
  width there is no horizontal overflow. No console errors.
- A random attempt id gives the app's 404, not an error page.
- `/admin/practice` as a student redirects to `/student` (access control works).

**Still NOT checked** (the pane has only a student session and the staging project has no practice
content): creating topics, papers and questions; publishing; starting a quiz; the timer and
auto-submit; MCQ and written marking; the result and review screens; progress after attempts;
another grade's student seeing nothing; the admin screens at all. These need a signed-in `TEST`
staff/admin account (Google sign-in must be done by the user) and content entered through the admin
screens with names starting `TEST `.
