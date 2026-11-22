# Hand-off: Agent 05, Learning content

**Status: ready to merge** once `npm run verify` is green on the merge result (see "Verification").
Branch: `claude/learning-content-storage-3e07f0` (worktree of Agent 05; the brief names `agent/05-learning-content`).

## What was built

- **Teacher admin, `/admin/lessons?class=<id>`**: pick a class; manage that grade's units; create, edit,
  publish, unpublish, archive and delete lessons; add video links, plain links, and PDF / worksheet uploads.
  New lessons are always drafts. Publishing needs at least one resource. Students see nothing until published.
- **Student viewer, `/student/lessons/[lessonId]`**: shows the lesson, an embedded recording, PDF view / download
  buttons and a "mark as complete" button. A locked lesson explains why (not enrolled, request pending, access
  ended, month not paid). A lesson the student cannot see at all shows one neutral "not available" message.
- **Protected files, `GET /student/lessons/[lessonId]/files/[resourceId]`** (`?download=1` to save): the only way a
  file leaves storage. It reads the resource under the user's own session (RLS = `can_access_lesson`), creates a
  60-second signed URL with the same session (so the storage policy checks again) and redirects. Every refusal is
  the same 404. The bucket stays private; no public URL and no service-role client is used anywhere.
- **Uploads**: browser to Storage through a one-time signed upload URL for a server-chosen path
  `<lesson_id>/<uuid>.<ext>` (avoids the 6 MB server-action limit). The server then checks that the object exists,
  that a `.pdf` really starts with `%PDF-`, and only then inserts the `lesson_resources` row.
- **Progress**: `public.record_lesson_progress()` (SECURITY INVOKER, RLS decides) upserts progress, never lowers
  it, and keeps `completed_at` once set. Used by the "mark as complete" button via `recordProgress`.
- **Video**: only YouTube and Vimeo links are accepted (`src/lib/content/video.ts`), normalised and embedded through
  `youtube-nocookie.com` / `player.vimeo.com`. Unlisted Vimeo hashes are supported.
- **`listLessonsForClass(classId)`** in `src/lib/content/student.ts` for Agent 03 (see below).

## Migration (not yet applied; Agent 01 applies it)

`supabase/migrations/20261118093000_a05_lesson_content.sql`, touches only `lessons`, `lesson_resources`, `lesson_progress`:

- `lesson_resources`: file path must sit in the resource's own lesson folder (no `..`); videos must be external
  links; `video_provider` limited to `youtube` / `vimeo` (all `NOT VALID`, so existing rows are not rechecked).
- Trigger `lessons_set_published_at`: `published_at` is set on first publish and cannot be forged by the client.
- Function `public.record_lesson_progress(uuid, int, int, boolean)`, executable by `authenticated` only.

No change to the 10 applied migrations. After `supabase db push`, Agent 01 runs `npm run check:migrations -- --lock`.

## Verification

- `npm run check:migrations`, `lint`, `typecheck`: clean.
- `tests/db/lesson-content.test.ts` (24 PGlite tests, real migrations and policies): paid / unpaid / expired / not
  enrolled / draft / free-preview students and staff, for `lesson_resources` and for `storage.objects` in
  `lesson-files`; students cannot upload, delete or author; visitors have no access; `published_at` behaviour;
  resource constraints; `record_lesson_progress` (monotonic, completion, clamping, refused without access).
- `src/lib/content/content.test.ts`: video allow-list, file rules, lock reasons, form validation.

### Not verified (be honest)

- **No browser run.** This worktree has no `.env.local`, so no dev server against the staging Supabase was started.
  None of the screens were opened in Sinhala or English, at phone width, or signed in as staff / student.
- The Storage **HTTP API** (`createSignedUrl`, `createSignedUploadUrl`, `uploadToSignedUrl`, `list`) was not run
  against real Supabase. PGlite proves the `storage.objects` policies, not the API calls. First staging check:
  upload a PDF as staff, publish, open it as a paid student (works), as an unpaid student (404), and while signed out.
- Embedded players were not loaded in a browser.

## Interfaces provided

`src/lib/content/student.ts`

```ts
listLessonsForClass(classId: string): Promise<LessonListItem[]>
// { id, classId, title:{en,si}, summary:{en,si|null}, billingMonth:"YYYY-MM-01",
//   unit:{id,unitNo,title:{en,si}}|null, isFreePreview, sortOrder,
//   locked, lockReason:"not_enrolled"|"enrollment_pending"|"access_ended"|"unpaid_month"|null,
//   progressPercent:0-100, completed }
```

Locked lessons are listed (title, month) but their resources stay hidden by the database. Link each lesson to
`/student/lessons/<id>`. Use `pick(locale, lesson.title)` from `src/lib/public-content.ts`.

## Requests for other agents (via Agent 01)

- **01**: apply the migration; add Section "Learning content" to `docs/architecture.md` from this note. The route
  handler `.../files/[resourceId]/route.ts` is not in `src/lib/routes.ts` (it is not a page); tell 09's route test.
- **01**: `next.config.ts` sets `X-Frame-Options: DENY`, so PDFs open in a new tab, not an in-page frame. If an
  inline viewer is wanted, `SAMEORIGIN` is needed for that path only.
- **01 / 10**: if a Content-Security-Policy is added later, allow `frame-src https://www.youtube-nocookie.com
https://player.vimeo.com` and let the browser follow redirects to the Supabase Storage host.
- **03**: call `listLessonsForClass()` on the class page; `student.lesson` is now `live`.
- **04**: nothing required. Units are edited here per grade (table is shared; public read stays as is).
- **09**: please review the new server actions in `src/app/admin/lessons/actions.ts` and the file route. No new
  service-role use.

## Not built

- P1 assessment builder and student papers (`/admin/assessments`, `/student/assessments*`) are still placeholders.
- Live-session recordings linking (`live_sessions.recording_lesson_id`) is not wired to any UI.

## External video-hosting requirements (decide before launch)

1. **Choose and pay for the host.** The code accepts YouTube and Vimeo only. A video link is a link: anyone who
   has the URL can watch. YouTube "unlisted" has no domain restriction, so it is the weakest protection.
2. **Recommended: Vimeo (paid plan) with privacy "Hide from Vimeo" and "Where can this be embedded" set to the
   LMS domain** (production and staging). That makes the embed work only on our site. This needs a Vimeo
   Standard or higher plan and the production domain from Agent 10.
3. **True per-student protection (signed or tokenised playback, DRM, watermarking)** needs a provider such as
   Bunny Stream, Mux or Cloudflare Stream, plus a server-side token endpoint. The DB column `video_provider`
   and the embed helper are the extension points; this is not built and the DB constraint currently allows only
   `youtube` and `vimeo`, so adding a provider needs a small follow-up migration.
4. The teacher uploads recordings to the chosen host by hand and pastes the link. There is no upload to our
   storage for video (the `lesson-files` bucket allows PDFs and images only, 50 MB).
5. Supabase project must keep the `lesson-files` bucket **private** (it is, in migration 0900).

## Known issues

- Deleting a lesson removes its files best-effort; if Storage is unreachable the row is gone and files remain
  orphaned under `<lesson_id>/` (private, harmless, removable by staff).
- A student can self-report completion; progress is not derived from the player.
- Admin screens are English-only, matching the other admin screens.

## Final security pass (2026-11-19)

Status: **ready to merge** (code merged to `main` earlier as f4f83a7; this adds one migration fix and tests).

- Merged `main` (clean). Typecheck clean. Full test run: 480 pass; the failures are not in lesson code (below).
- **Fixed (Agent 09's audit found it):** `private.lessons_set_published_at()` was executable by PUBLIC (Postgres default).
  `20261118093000_a05_lesson_content.sql` now revokes it. The migration is still unapplied, so it was edited in place;
  Agent 01 must apply the current file. Regression test added in `tests/db/lesson-content.test.ts`
  (function privileges for the trigger function and for `record_lesson_progress`).
- **Request to 09:** `tests/security/schema-audit.test.ts` "authenticated can call only the intended public RPCs" must
  allow `record_lesson_progress` (intentional, SECURITY INVOKER, authenticated only). The same test also lists
  06's `generate_monthly_invoices`, `get_payment_instructions`, `reopen_waived_invoice` and 07's `practice_*`.
  "no function ... executable by PUBLIC" still lists 07's `private.practice_*` functions; not mine.
- Other red security tests (payments DEFECT-002/003/004, verified-then-rejected relock, admin payments action
  checks, `dangerouslySetInnerHTML` in the site layout JSON-LD) belong to 06 and 08.

### Still NOT verified (needs a worktree with `.env.local`, which this one does not have)

Real Supabase Storage upload and signed-URL access; signed-in staff and student browser checks; progress persisting
through the real API; desktop and phone layout; whether YouTube/Vimeo embeds actually load. Do not treat these as
done. Run the staging checklist in "Not verified" above with Agent 01 once the migration is applied.

### Video limitations (accurate statement)

YouTube unlisted and Vimeo links are **not** DRM and **not** per-student protection. Anyone holding the URL can
watch and share it; the lesson page hides the link only from students without access. Real protection needs a paid
host with domain-restricted embeds (Vimeo paid plan) or signed playback tokens (Bunny, Mux, Cloudflare Stream).
No paid host is configured today, so video access control is "link secrecy", while PDFs are properly gated.

## Update 2026-11-20

The a05 migration is applied (locked). The in-place edit described above was superseded: Agent 01 restored the
applied file and revoked the trigger function's PUBLIC execute in `20261119131536_a01_security_hardening.sql`.
On the merged tree: 31 test files, 531 tests pass, `check:migrations` OK. The "not verified" list above (real
Storage upload and signed access, browser checks, embed loading) is unchanged: it needs a worktree with `.env.local`.

## Final acceptance (2026-11-20)

**Result: code and database rules accepted by automated tests; live staging acceptance NOT performed.**
This worktree has no `.env.local` and AGENTS.md forbids using another agent's folder, so nothing below marked
"untested" was run against staging, a browser or real Storage.

### Changed in this pass

- `registerFileResource` no longer trusts the size the browser announced: it checks the size Storage actually holds
  (empty or over 50 MB is deleted and refused). The PDF header check now reads only the first bytes of the stream, so
  a server that ignores `Range` cannot make us download a 50 MB file. New unit test `startsWithPdfMagic`.
- Confirmed: no service-role client or secret key is used anywhere in lesson code; `lesson-files` is created
  `public = false` and a test asserts it; files leave storage only via the access-checked route.

### Tested (automated, PGlite with the real migrations and policies; 24 + regression tests in `tests/db/lesson-content.test.ts`, plus 09's security suites)

Paid, unpaid, expired, not-enrolled, draft, free-preview and staff access to lesson resources and to `lesson-files`
objects; students cannot upload, delete or author; visitors have no table access; `published_at`; resource path and
video constraints; progress is monotonic, permanent on completion, clamped, refused without access, private per
student; function privileges. Pure logic: video allow-list (rejects look-alike hosts, http, credentials), file type
and size rules, lock reasons, form validation, PDF header.

### Untested gates (need staging with TEST data; Agent 01 or 09 to run)

1. Admin creates a TEST unit and TEST lesson at `/admin/lessons`; publish is refused with no resource, allowed with one.
2. Upload a TEST PDF and a TEST image as staff; a `.txt` renamed `.pdf` is refused; a file over 50 MB is refused.
3. Student with paid TEST invoice: View opens, Download saves; the redirect URL expires after about a minute.
4. Unpaid, expired, suspended and non-enrolled TEST students get 404 from the file route; signed-out gets 401/login.
5. Free-preview lesson opens for a non-enrolled signed-in student.
6. "Mark as complete" persists after reload and shows in `listLessonsForClass`.
7. Student lesson page at 375 px width in Sinhala and English; locked-reason panels.
8. Video: a YouTube and a Vimeo TEST link render in the iframe; a non-allowed host is refused in the form.
9. Storage API behaviour of `createSignedUploadUrl` / `uploadToSignedUrl` / `list` metadata (the size check relies on
   `metadata.size` being returned; if absent the upload is refused, which fails safe).

### Error handling as designed

Missing or deleted resource, wrong lesson id, wrong path and any storage failure all return the same 404 from the
file route. A lesson with a non-embeddable stored video link shows a plain "Open link" button, not a broken frame.
Publishing without resources returns a clear message. Known gap: an upload that succeeds but whose registration fails
leaves an orphan object under `<lesson_id>/` (private; staff-removable).

### Video: what is and is not protected (do not overstate)

- **Not DRM. Not per-student.** YouTube "unlisted" and Vimeo unlisted links are shareable: anyone who has the URL can
  watch it anywhere, and a paid student can pass it on. Our lesson page only withholds the link from students
  without access; it cannot stop a student who has copied it.
- No paid or domain-restricted video provider is configured. Secure playback is therefore **not** provided today.
- Production requirement for real protection: Vimeo paid plan with embedding restricted to the production domain(s)
  and "hide from Vimeo", or a signed-playback provider (Bunny Stream, Mux, Cloudflare Stream) with a server token
  endpoint and a migration widening `video_provider`. Until then, treat recordings as "link secrecy" only.
- PDFs and images are the only content with real access control.

### Report to Agent 01

Ready to merge: the only code change is `src/app/admin/lessons/actions.ts`, `src/lib/content/files.ts` and tests.
No migration. No new service-role use. Live acceptance (list above) remains open.

## Production acceptance (2026-11-21, after feature freeze: tests and docs only)

Why this commit exists: acceptance evidence and regression tests; no feature or behaviour change.
Tested against: the PGlite database with all migrations (including the production-applied set) only.
**This worktree has no `.env.local`; no staging or production Supabase, browser or Storage run was possible.**

| #   | Item                                                               | Result                                                                                                                                  |
| --- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| 2   | Unit/lesson creation, draft/publish, resources, grade organisation | PASS at database level (RLS, `published_at`, constraints). UI flow **NOT RUN**                                                          |
| 3   | Real PDF upload to private staging Storage                         | **NOT RUN** (no credentials)                                                                                                            |
| 4   | Signed download for authorised user; denial for others             | Policy PASS in PGlite (`storage.objects`); live signed-URL call **NOT RUN**                                                             |
| 5   | Paid / unpaid / expired / pending / non-enrolled / free preview    | PASS in PGlite. "Inactive" (suspended student) covered by `student_has_class_access`, not separately tested by me                       |
| 6   | Progress persists, cannot be forged                                | PASS: other-student and locked-lesson writes refused; record function is monotonic. Persistence via API NOT RUN                         |
| 7   | Mobile and desktop viewer                                          | **NOT RUN**                                                                                                                             |
| 8   | Real YouTube/Vimeo embeds and error states                         | Link parsing PASS (unit). Iframe loading **NOT RUN**                                                                                    |
| 9   | Private files never public                                         | PASS: bucket `public = false` asserted; no public URL or service-role code in lesson modules. Production bucket setting **NOT CHECKED** |
| 10  | Video limitations documented                                       | PASS (section above)                                                                                                                    |
| 11  | Regression tests                                                   | PASS: 29 database tests in `tests/db/lesson-content.test.ts` plus unit tests                                                            |

Forging note: completion is **self-reported** (a student can mark a lesson complete without watching, or reset
their own row). It cannot be written for another student or for a lesson the student cannot open.

### For Agent 01: production Storage checklist (not done by me)

1. In the production project confirm the `lesson-files` bucket exists with **Public off**, 50 MB limit, MIME
   allow-list PDF/JPEG/PNG/WebP, and the two policies from migration 0900 ("staff all", "student read").
2. Confirm no extra permissive policy on `storage.objects` for `lesson-files`.
3. Upload one PDF as staff and open it as an unpaid student (expect 404), a paid student (expect file) and
   signed out (expect redirect to login), using TEST accounts only on staging; on production use real staff and
   delete the test file afterwards.
4. Confirm `NEXT_PUBLIC_SUPABASE_URL` / publishable key are the production ones and no secret key is in a
   `NEXT_PUBLIC_` variable.

### Remaining external requirements

- **Video host.** None configured. Unlisted YouTube/Vimeo URLs are shareable and are not DRM; there is no
  per-student secure playback. Real protection needs a paid host with domain-restricted embeds, or a tokenised
  provider (Bunny, Mux, Cloudflare Stream) with a server token endpoint and a migration. Not built, not tested.
- The live staging/production checks marked NOT RUN above.

## Final release status (Agent 05, 22 Nov 2026 eve)

No code changed in this pass (feature freeze). Status by level, with who produced the evidence:

| Item                                             | Implemented                                                                                                          | Integrated into main | Deployed (production site) | Browser-tested                                                                                      | Production-verified                                          |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | -------------------- | -------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Units, lessons, draft/publish, resources         | Yes                                                                                                                  | Yes                  | Yes (per Agent 01 matrix)  | **By Agent 01** on staging (matrix, 21 Nov). Not by me: this worktree has no `.env.local`           | No lesson content on production                              |
| Private PDF/image upload, signed 60 s download   | Yes                                                                                                                  | Yes                  | Yes                        | **By Agent 01** on staging (upload, signed download, unpaid 404, expiry, signed-out denied)         | Bucket private and policies verified (01); no files uploaded |
| Lesson access (paid/unpaid/expired/pending/free) | Yes                                                                                                                  | Yes                  | Yes                        | Staging by 01 (locked until paid, unlocked after). My own evidence: PGlite tests only               | No                                                           |
| Progress "mark complete"                         | Yes                                                                                                                  | Yes                  | Yes                        | Staging by 01 (stored 100%, dashboard shows it). My evidence: PGlite tests only                     | No                                                           |
| Video embeds (YouTube/Vimeo)                     | Yes                                                                                                                  | Yes                  | Yes                        | Staging by 01 (youtube-nocookie iframe, mobile width, no CSP error). Vimeo not separately confirmed | No                                                           |
| Past papers                                      | **Not mine**: built by Agent 07 (Practice Hub); my `/admin/assessments` and `/student/assessments` stay placeholders | n/a                  | n/a                        | By 01/07, see matrix                                                                                | Needs teacher-entered questions                              |
| Sinhala/English UI                               | Student lesson pages: both languages. **Admin lessons screen: English only** (not done; post-freeze)                 |                      |                            | Not browser-checked by me in either language                                                        |                                                              |

Tests I ran this pass: typecheck clean; full suite passes when run with limited workers (one run showed 3 files
failing from worker crashes on this low-memory machine, the next run showed no failures; not investigated further).
I did not personally run any browser, staging or production check in this task.

Video disclosure (unchanged and accurate): unlisted YouTube/Vimeo links can be shared by anyone who has them and are
not DRM; there is no per-student secure playback because no paid or tokenised host is configured. The admin screen
now carries a warning to that effect (added by Agent 01).

Post-freeze list: Sinhala admin strings for `/admin/lessons`; assessment builder (superseded by Practice Hub);
tokenised video provider; cleaning orphan uploads; deriving progress from the player.
