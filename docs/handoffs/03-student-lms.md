# Hand-off: Agent 03, Student LMS

**Status: ready to merge, with the caveat under "Not verified" (no browser check was possible).**

Branch: `claude/student-lms-pages-369ec9` (a Claude Code worktree, not the planned `agent/03-student-lms`;
merge it by that name). Files touched are all in Agent 03's area except two small, listed under
"Requests".

## What was built

| Screen          | Route                                | Data (all under the student's own RLS)                                                                                |
| --------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Dashboard       | `/student`                           | status, enrolments, timetable, **payment status**, **progress**, **latest lessons**, **notices**, **next live class** |
| Notices         | `/student/notices`                   | published announcements (RLS picks everyone / grade / class), pinned first; own notifications with mark-as-read       |
| Attendance      | `/student/attendance`                | own rows, rate (present + late, excused not counted), per-status counts                                               |
| Results         | `/student/results`                   | own **published** results, marks bar, grade letter, rank                                                              |
| Live classes    | `/student/live`                      | `live_sessions`; the join link exists only if the database returns the row (month paid)                               |
| My classes      | `/student/classes`                   | existing, plus lesson progress per class                                                                              |
| Class page      | `/student/courses/[classId]#lessons` | existing, plus lesson list (newest month first), progress, lock labels, links to `/student/lessons/[id]`              |
| Profile         | `/student/profile`                   | existing, plus edit of own mobile, WhatsApp and primary guardian mobile                                               |
| Loading / error | `(portal)/loading.tsx`, `error.tsx`  | skeleton; bilingual error with retry. Failed queries throw, they are never shown as "empty"                           |

Dashboard secondary panels (payments, lessons, notices, live, progress) fail independently with an
inline message, so one bad query does not blank the page.

Course discovery (Grades 6-11, grade filter, request/cancel), enrolment status with history and
onboarding already worked and were left as they were.

## Interfaces

- **Consumes 06** `getStudentBillingSummary()` and **05** `listLessonsForClass()`: neither exists
  yet, so there are two read-only adapters in `src/lib/student/lessons.ts` (`listMyInvoices`,
  `listLessons`) that query `invoices` and `lessons` under RLS. Pure logic is in
  `src/lib/student/summary.ts`. When 05 / 06 merge, swap the imports in
  `src/app/student/(portal)/page.tsx`, `classes/page.tsx` and `courses/[classId]/page.tsx`.
- **Provides** nothing to other modules.
- Strings: `t.studentLms` in `src/i18n/modules/student-lms.ts` (Sinhala needs the teacher's proofreading).

## Migration added

`20261118123000_a03_update_my_contact.sql`: `public.update_my_contact(phone, whatsapp, guardian_phone)`,
SECURITY INVOKER, so RLS and the column guards still apply (grade, batch, status and consent cannot
be changed). Updates profile, student and primary guardian in one transaction. **Not applied to
Supabase; Agent 01 applies it after merge** and then runs `npm run check:migrations -- --lock`.
Rename the file to the current UTC time if the checker says it sorts before an applied one.

## Verified

- `npm run format:check`, `check:migrations`, `lint`, `typecheck`, `build`: pass.
- `vitest`: 180 tests pass with `--maxWorkers=2`. With the default worker count, 13 PGlite test files
  at once crashed workers (exit codes 134 / 2147483651) while other agents were also running: a
  memory problem on this machine, not a test failure. Re-run alone, all pass.
- New tests: `src/lib/student/summary.test.ts` (unit: invoices, lesson locking, attendance, results,
  progress, session phase, safe paths, contact validation) and `tests/db/student-lms.test.ts`
  (PGlite, real roles: announcement audiences, drafts/expired hidden, notifications own-only and
  read-only edits, own attendance, published results only, live session hidden until the month is
  paid, `update_my_contact` success / rejection / audit / cannot touch grade-batch-status-consent).

## Not verified

- **No screen was opened in a browser.** This worktree has no `.env.local` and no staging keys, so
  nothing was run against Supabase; the sign-in, Sinhala/English rendering and 360 px layout are
  unchecked. Layouts use wrapping flex/grid with `break-words` and single-column phone layouts, but
  that is by construction, not by inspection. Agent 09 / the user should walk each screen.
- Queries have not been run against the real project (PostgREST embedded selects such as
  `classes ( title_en, title_si )` on `attendance`, `results`, `live_sessions`, `announcements`
  depend on the foreign keys, which exist in the migrations).
- Notification and announcement rows can only be created by staff or server code; no screen in
  this branch creates them (Agent 04 owns announcements admin).

## Requests

- **01**: (a) apply the migration above; (b) `students` and `guardians` have no audit trigger, so a
  changed WhatsApp or guardian phone is **not** in `audit_logs` (the student's own phone is, via
  `profiles`). Add `private.write_audit_log` triggers to both in a later migration if wanted;
  (c) I flipped `status` to `"live"` for `student.notices`, `.attendance`, `.results`, `.live` in
  `src/lib/routes.ts`; (d) the existing string `student.dashboard.comingTitle/comingBody` is now
  unused and can be removed from `dictionaries.ts`.
- **06**: `/student/payments` is still a placeholder (yours). The dashboard links to it. Expose
  `getStudentBillingSummary()` so the dashboard can drop the interim adapter.
- **05**: `/student/lessons/[lessonId]` is yours; the lesson lists link to it, and the live page
  links recordings to it. Please expose `listLessonsForClass()` as agreed.
- **04**: announcements and notifications must be written for them to appear; attendance and
  published results likewise.

## Known issues

- A notification bell / unread count in the portal header is not added: `portal-shell.tsx` is
  Agent 01's. The unread count shows on the dashboard Notices panel and on `/student/notices`.
- The dashboard "Latest lessons" shows lessons of classes with current access only.

## Release pass (19 November)

**Merge status:** my first commit (`a46cf64`) is already in `main` (merge `44248c2`), together with 05, 06,
04, 07, 08, 09 and 10. This branch has merged `main` back in.

**Adapters replaced.** `src/lib/student/lessons.ts` is deleted. The dashboard, My classes and class pages
now use Agent 05's `listLessonsForClass()` (lock flag and `lockReason`, shown with 05's own reason strings,
so the lesson page and the lists never disagree) and the dashboard uses Agent 06's
`getStudentBillingSummary()` (this month's status, outstanding count and total). My duplicate invoice and
lesson-lock helpers and their tests are removed. Locked lessons still link to 05's lesson page, which
explains how to unlock. Caveat: `getStudentBillingSummary()` returns an empty summary when the read fails,
so on a database error the payments panel says "no fees" rather than showing an error. 06 may want to
expose the failure.

**Verified this pass (no staging keys in this worktree):**

- Signed out: `/student`, `/student/{notices,attendance,results,live,profile,classes,courses,payments}`,
  a lesson URL and `/admin` all answer 307 to `/login?next=...` (curl against the dev server on 3003).
- `/login` renders in Sinhala with a clear message when Supabase is not configured, and has no
  horizontal overflow at 360 px (scrollWidth 360) or 768 px (753).
- `tsc`, `eslint`, `prettier` (my files), `next build`: pass. Student unit and PGlite tests pass.
- `npx vitest run --maxWorkers=2`: 473 pass, 13 fail, all in `tests/security/*` (Agent 09's suite) and
  none in student code: stale allowlists (`schema-audit` expects 5 callable public RPCs, there are now 19,
  including `update_my_contact`, 05, 06 and 07's), payment-defect assertions in `payments.test.ts` and
  `isolation.test.ts` (`invoice_not_open` where a row-level-security error was expected), and
  `source-audit` flags `src/app/(public)/layout.tsx` (innerHTML, Agent 08's JSON-LD) and
  `src/app/admin/payments/actions.ts` (`verifyPayment` guard). For 01/09 to triage; I did not touch them.
  Also `docs/handoffs/08-public-website.md` fails `prettier --check`.

**Still NOT verified (needs a signed-in student against staging):** the real Grade 10 onboarding to
dashboard walk, every signed-in screen in Sinhala and English, payment status and lesson lock display with
real invoices, notifications, profile save, enrolment request, and layouts at 360, 390 and 768 px for
the signed-in pages. Someone with `.env.local` and a `TEST ` student account should run that walk; the
queue of things to look at is the "Verified / Not verified" lists above. I did not create any mock data.

## Final polish (20 November)

**Changed**

- **Billing failures no longer look like "no fees".** The dashboard now calls Agent 06's
  `listMyInvoices(studentId)` (throws on a failed read) and 06's pure `summariseInvoices()`. The earlier
  `getStudentBillingSummary()` returns an empty summary on error, so it is no longer used. A failed read
  shows the panel's error message. No adapter of mine; both functions are 06's.
- **Loading states.** Agent 01 removed my portal-wide `loading.tsx` because it made `notFound()` pages answer
  200 (soft 404). Kept that. Loading skeletons now live only in `attendance`, `results`, `live`, `notices`,
  `classes` and `profile` (`src/components/student/page-skeleton.tsx`), never above a page that calls
  `notFound()`. The dashboard and class page have none by design.
- **Dashboard quick links** to every student nav route (practice, payments, attendance, results ...),
  44 px tall, using the route registry labels in both languages; useful at phone width.
- **Regression tests:** `tests/student/regressions.test.ts` (12): dashboard reads invoices with the throwing
  loader and shows an error for a failed panel; no student copy of lesson/invoice queries; lessons come from
  05's service; every student page and Student LMS action checks the session; no service-role client in
  student code; every student nav route has a page; Student LMS routes are `live`; loading/error placement.

**Verified:** `tsc`, `eslint`, `prettier --check .`, `next build` pass; `vitest` 644/644 pass
(`--maxWorkers=2`), including 01's soft-404 guard and 09's security suites.
Static audit: every `/student/...` link in the code resolves to a route that exists.

**Not verified (no staging keys in this worktree, so no signed-in session):** Grade 10 onboarding walk,
every signed-in screen in Sinhala and English, 360/390/768 px layouts of signed-in pages, grade and student
isolation as seen through the UI, real lock reasons with real invoices, session persistence across
reloads, profile save against staging. The database-level isolation, lock and profile-validation rules are
covered by PGlite tests (`tests/db/student-lms.test.ts`, `tests/security/*`), not by a browser run.

**Request for 06:** expose a throwing variant of `getStudentBillingSummary()` (or document that consumers
should compose `listMyInvoices` + `summariseInvoices`), so the next consumer does not hide errors.

## Acceptance pass (21 November, at the freeze)

Each change below is a critical bug or accessibility fix, not a feature.

- **A failed classes read looked like "no classes".** `getPublicClasses()` (Agent 08) returns `[]` when
  the read fails, which is right for the public site. In the portal that showed "No classes are open",
  blank class titles and a false 404 on the class page. The portal now uses
  `src/lib/student/classes.ts` (`listPublishedClasses`), the same query and shape, but it throws, so
  the error page appears. **Tested against:** unit and source tests only (no staging session).
  **Request for 08:** export a throwing variant of `getPublicClasses`; then this file can be deleted.
  It is the only query copy left, and it is for classes, not lessons or billing (those use 05 and 06).
- **Touch targets:** the "mark as read" buttons, "mark all as read" and "Join class" were 36 px tall;
  now 44 px. Agent 05's lesson page still has three `size="sm"` buttons (36 px): request for 05.
- **Regression tests added** (`tests/student/regressions.test.ts`, now 16): no student page uses
  `getPublicClasses`; every student loader throws on a database error; no small buttons on Student LMS
  pages.

**Checks:** `tsc`, `eslint`, `prettier --check .`, `next build` pass; vitest 648/648 with `--maxWorkers=1`
(with 2 workers a run crashed once with an out-of-memory error from machine load; the failing file passes
alone).

**Not done: the signed-in staging browser pass.** No `.env.local` or TEST credentials exist in this
worktree, so dashboard, onboarding, profile, enrolments, lesson locks, Sinhala/English and
360/390/768/desktop widths were not exercised in a browser. Do not treat those as verified. Needs a
person with a TEST student account; the checklist is in the earlier sections of this note.
