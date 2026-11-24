# Hand-off: paper-class marks (phase 2 of design-student-identity-and-paper-marks.md)

Status: **ready to merge** after Agent 01 applies the migration to staging and runs `npm run build` (see "Verification").
Branch: `claude/interesting-newton-8e15de`. Migration **not yet applied to staging** (see below).

## What was built

Paper-class marks extend the existing `public.results` table and the admin results screen. No
parallel table, no change to authentication, identity or payments.

- **Migration** `supabase/migrations/20261122013900_a01_paper_marks.sql` (additive):
  - enums `paper_assessment_type` (daily, weekly, monthly, term, custom) and `mark_status`
    (graded, absent, not_submitted);
  - new `results` columns: `assessment_type`, `pass_marks`, `topic`, `mark_status`,
    `published_at`, `published_by`; `marks` is now nullable. Total mark is the existing `max_marks`;
    draft/publish is the existing `is_published`;
  - checks: graded needs a mark (a typed `0` is a real zero), absent/not submitted carry none;
    pass mark within 0..total; topic 1..200 characters; marks stay within 0..total;
  - trigger stamps `published_at` / `published_by`, cleared on unpublish;
  - table `result_revisions` (append-only, staff-read only, written by a SECURITY DEFINER trigger)
    records old/new mark, status, total and pass mark, and who changed it, for every edit or delete
    of a **published** result. Drafts are not logged (the generic `audit_logs` trigger still is);
  - backfill: `assessment_type` from `exam_kind`, `published_at` from `updated_at`, with user
    triggers disabled so no audit noise is written;
  - **student policy tightened**: `results_select_own_published` now also requires
    `mark_status = 'graded'`, so a student never sees an absent / not-submitted row as `0/100` on the
    existing student results page.
- **Analytics helper** `src/lib/admin/paper-marks.ts`: `percentOf`, `passed`, `summarise`,
  `percentTrend`. Percentages are of each paper's own total; absent / not submitted / invalid rows are
  excluded from average, highest, lowest and pass rate and reported as counts; a graded zero counts.
  `summarise` gives both the mean of percentages and the weighted (sum of marks / sum of totals) figure.
- **Admin screen** `/admin/results`: assessment type, optional topic, total, optional pass mark, a
  status select next to each student's mark, list rows with marked / absent / not-submitted counts,
  average % and pass rate, and a "Changes to published marks" panel when editing an exam.
- **Validation** (`parseResults` in `src/lib/admin/teaching.ts`): mark must be a number within
  0..total, status must be known, pass mark ≤ total, topic ≤ 200. `exam_kind` is derived from the
  assessment type (term → term_test, else monthly_paper) when not posted.
- **Strings**: `src/lib/admin/catalogue-marks.ts` (merged into `SI` in `catalogue.ts`), English and
  Sinhala. Sinhala wording needs the teacher's proofread like the rest of the catalogue.

## Verification

- `tests/db/paper-marks.test.ts` (PGlite, 10 tests): all five types, graded zero vs absent vs not
  submitted, range and pass-mark checks, student cannot write, publish stamps, student visibility of
  drafts / absent rows, revision trail (draft not logged, published edits and deletes logged with
  actor, trail readable by staff only and not writable). Passes.
- `src/lib/admin/paper-marks.test.ts` and extended `teaching.test.ts`: analytics and parsing. Pass.
- `tsc --noEmit`, ESLint, Prettier and `check:migrations` clean at the time of writing. Every test file
  (src, tests/db, tests/security, tests/ops, tests/student) passes, run one file at a time because a
  single full vitest run exhausts memory on this machine. `tests/db/migrations.test.ts` now also
  ignores the `result_` table prefix. **`npm run build` failed in this worktree** with a Turbopack
  "files outside the workspace root" error (dependencies resolve from the parent folder); this is the
  worktree layout, not the code, but the build is therefore NOT verified here. Agent 01 must build
  from the main checkout after merging.
- **Not verified**: the screen was not opened in the browser (no `.env.local` / Supabase keys exist in
  this worktree, so no signed-in session), neither language nor phone width. The migration was proven
  only in PGlite, not on staging.

## Migration status and what Agent 01 must do

Not applied: this worktree is not linked to Supabase, and AGENTS.md section 4.1 reserves
`supabase db push` for Agent 01. From the main checkout:

```powershell
node scripts/check-linked-project.mjs --expect guppmkgohsmzgcyefzti --not ctvnujodzwxbbtjwcogg
supabase db push
npm run check:migrations -- --lock
```

Production later needs backup + rollback + owner approval (docs/production-migration-runbook.md). The
migration is additive; rollback is dropping the new columns/table and restoring the old policy.

## Requests for other agents

- **03 (student results page, `src/lib/student/records.ts`)**: `marks` can now be null in the type
  system, but RLS hides non-graded rows so nothing breaks. When guardian reports arrive, decide how
  absent / not-submitted papers appear to students and relax the policy then.
- **04 (`src/lib/admin/student-360.ts`)**: the student overview reads `results.marks` and shows
  `num(null)`; absent rows there display as 0. It should show the status instead.
- **01**: add `docs/handoffs` link and the `result_revisions` table to `docs/database.md`;
  `supabase/migrations.lock.json` after applying.

## Not built (by design, waiting on owner decisions)

Notifications, guardian links/reports, student creation without Gmail, password login, CSV/XLSX
import. The analytics helper is ready for the report and import phases to reuse.

## Known limits

- No free-text "reason" on a revision (PostgREST cannot pass one to a trigger); the editor and the old
  and new values are recorded.
- Existing screens that read `exam_kind` keep working; new data should rely on `assessment_type`.
