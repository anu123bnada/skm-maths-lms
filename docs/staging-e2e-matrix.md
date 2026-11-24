# Staging end-to-end matrix (23 Nov 2026)

Staging project `guppmkgohsmzgcyefzti`, synthetic `TEST` data only. Evidence is the real database and the
real Supabase Auth, driven by service tests (`tests/staging/*.test.ts`) and a local server connected to
staging in the built-in browser. "Earlier" means the staging browser acceptance of 20 and 21 Nov recorded in
`docs/release-completion-matrix.md`; those journeys were NOT re-run after the identity work.

Legend: PASS (run, with evidence) · PASS-EARLIER (passed 20-21 Nov, not re-run) · BLOCKED · NOT TESTED.

| # | Journey | Result | Evidence |
| - | ------- | ------ | -------- |
| 1 | Admin creates a student without Gmail | PASS | browser: Add student, then profile; DB: unclaimed student, no auth user |
| 2 | Teacher creates a class | PASS-EARLIER | admin class creation, 21 Nov; test classes in this run were inserted by script |
| 3 | Teacher publishes a paper | PASS-EARLIER (UI) / PASS (announcement) | 21 Nov publish; announcement on publish verified by service test |
| 4 | Teacher uploads marks (CSV) | PASS | browser: preview with errors, valid sheet saved as drafts (18 / absent / 0) |
| 5 | Student analytics updates | PASS (guardian view) / NOT TESTED (student dashboard with data) | browser: 85, 72.5, 85, 60, +25 on the report; student page covered by 5 unit tests only |
| 6 | Guardian receives a sandbox notification | PASS | mock provider; consent-only, no marks in text, no duplicate |
| 7 | Guardian opens the secure report | PASS | browser |
| 8 | Guardian verifies identity (SMS code) | PASS | browser; wrong code refused; 5 wrong codes revoke the link |
| 9 | Student claims the existing account | PASS | browser + service test; same id, one profile |
| 10 | Student logs into the LMS | PASS | browser: email + password, `/student` dashboard |
| 11 | Previous marks remain | PASS | service test via RLS as the claimed student; dashboard shows the same admission number |
| 12 | Enrolment is created | PASS-EARLIER | request and approval, 20-21 Nov |
| 13 | Test payment submitted | PASS-EARLIER | slip upload, 20-21 Nov |
| 14 | Admin approves payment | PASS-EARLIER | 20-21 Nov |
| 15 | Lesson access unlocks | PASS-EARLIER | locked until paid, unlocked after |
| 16 | Private PDF authorisation | PASS-EARLIER | signed download, unpaid 404, signed-out denied |
| 17 | Student completes a quiz | PASS-EARLIER | topic quiz and paper, auto-marked |
| 18 | Results and progress persist | PASS-EARLIER | 21 Nov |
| 19 | Attendance is recorded | PASS-EARLIER | 21 Nov |
| 20 | Sinhala and English | PASS (Sinhala, new screens) / NOT TESTED (English, new screens in a browser) | |
| 21 | Unauthorised access denied | PASS | another user cannot read a student or marks; guardian session cannot open another link; student cannot reach `/admin`; DB and security tests |

Other checks run in this round: concurrent claims (row lock; second attempt refused), expired link, siblings
sharing one guardian phone (independent links), corrections (one message per changed mark, idempotent per
edit), rollback of all four migrations in reverse on a fresh database, no horizontal overflow at 390 px on the
claim page, report page, Add student and Import marks.

NOT TESTED: tablet widths of the new screens; reduced motion; a real phone; account recovery (not built);
teacher marking of a written practice answer; independent-device access over mobile data.
BLOCKED: live WhatsApp, SMS and email (no providers); phone-number sign-in (no SMS provider).
