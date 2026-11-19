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
