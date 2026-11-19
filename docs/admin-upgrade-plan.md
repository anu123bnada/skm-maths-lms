# Admin command-centre upgrade: audit, gap analysis, plan

Owner: Agent 01. Written 20 November 2026, ~27 hours before the Sunday 08:00 release.
Rule for this document: **nothing that risks the release ships before Sunday.** Anything that
needs a new migration, a new dependency or a large UI rewrite is post-launch unless marked
otherwise, and every item names its owner.

## 1. What already exists (audited on `main`, verified on staging 20 Nov)

| Area                  | Implemented                                                                                                                                                                                                                 | Where                                         |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Students directory    | Search by name, email, phone, admission no. (case-insensitive, partial, `%`/`_` literal); filters: grade, academic year, status; server-side pagination with total count                                                    | `/admin/students`, `public.search_students()` |
| Student profile       | Status, batch, admission no.; contact; staff notes; enrolments (approve/reject/expiry); audit trail (admin)                                                                                                                 | `/admin/students/[id]`                        |
| Dashboard             | Pending registrations, enrolment requests, payments to verify, new messages, unpublished results, active students/enrolments, published classes, unpaid invoices, attendance today, upcoming live sessions, setup checklist | `/admin`                                      |
| Attendance            | Mark per class and date, present/late/absent/excused, one save per class, edit later (audited)                                                                                                                              | `/admin/attendance`                           |
| Results               | Exams per class, marks grid validated against max, publish/hide                                                                                                                                                             | `/admin/results`                              |
| Payments              | Monthly invoice generation (idempotent), slip review with signed links, verify/reject with reason, waive (admin), receipts, overpayment and duplicate protection, bank details in Settings                                  | `/admin/payments`, `/admin/settings`          |
| Classes and timetable | Classes, sessions, venues, fee plans                                                                                                                                                                                        | `/admin/classes`, `/admin/fee-plans`          |
| Lessons               | Units, lessons, private PDFs, video links, publish                                                                                                                                                                          | `/admin/lessons`                              |
| Practice Hub          | Topics, papers, MCQ/written questions, publish, manual marking queue, topic summary                                                                                                                                         | `/admin/practice/**`                          |
| Communication         | Announcements to all/grade/class with schedule and pin                                                                                                                                                                      | `/admin/announcements`                        |
| Staff and roles       | Promote/demote/deactivate with last-admin guard                                                                                                                                                                             | `/admin/staff`                                |
| Audit                 | Read-only audit log (admin)                                                                                                                                                                                                 | `/admin/audit-log`                            |

## 2. Gap analysis

Scored by teacher value (V), complexity (C) and release risk (R), each 1–3.

| #   | Requested capability                                                                                          | Gap                                                         | V   | C   | R   | Decision                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | --- | --- | --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | Student 360°: attendance, results, payments/outstanding, lesson progress, practice performance on the profile | Data exists; not shown on the profile                       | 3   | 1   | 1   | **Now (01)**: read-only panels, staff RLS, no migration                                                                                                     |
| G2  | Directory: guardian phone search                                                                              | Needs `search_students` change (migration)                  | 3   | 1   | 2   | **Post-launch (01)**: reviewed migration                                                                                                                    |
| G3  | Directory: payment / attendance / exam / practice filters, sorting, saved presets                             | Needs a new search function or materialised stats; indexes  | 3   | 3   | 3   | **Post-launch (04 + 01 schema)**                                                                                                                            |
| G4  | Filtered CSV export                                                                                           | PII export: needs admin-only route, audit entry, rate limit | 2   | 2   | 2   | **Post-launch (04, reviewed by 09)**                                                                                                                        |
| G5  | Dashboard: revenue expected vs collected (month), students by grade, at-risk list, drill-downs                | Partly: counts exist, no revenue or drill-downs             | 3   | 2   | 1   | **Now (01)**: monthly expected/collected/outstanding from invoices and verified payments, with drill-down links; at-risk deferred (needs agreed definition) |
| G6  | Attendance: bulk mark, consecutive-absence detection, monthly summary, export                                 | Single-class marking exists                                 | 2   | 2   | 2   | Post-launch (04)                                                                                                                                            |
| G7  | Exams: CSV import with preview, ranking with tie rules, progress reports                                      | Grid entry exists; `class_rank`/`grade_letter` not computed | 2   | 3   | 2   | Post-launch (04); tie rule must be decided by the teacher first                                                                                             |
| G8  | Finance: monthly collection report, export, refund screen                                                     | DB supports refund (admin), no screen                       | 2   | 2   | 2   | Post-launch (06)                                                                                                                                            |
| G9  | Communication: templates, payment/attendance reminders, delivery history                                      | No notification fan-out; no SMS/WhatsApp/email provider     | 2   | 3   | 3   | Post-launch (04); external sending only with a configured provider, consent and delivery receipts                                                           |
| G10 | Global admin search, saved views, keyboard shortcuts                                                          | Not present                                                 | 2   | 2   | 2   | Post-launch (04)                                                                                                                                            |
| G11 | Admin screens in Sinhala                                                                                      | Admin pages are English-only (staff strings inline)         | 2   | 2   | 1   | Post-launch (04): move strings to `t.teacherAdmin`                                                                                                          |
| G12 | Assessments (online papers)                                                                                   | Placeholder, hidden from navigation                         | 2   | 3   | 3   | Post-launch (05)                                                                                                                                            |

**Launch blockers are not in this list.** They remain the items in `docs/release-blockers.md`
(production project, hosting, domain, real content, bank details).

## 3. Implemented now (release-safe)

- **G1 Student 360°** on `/admin/students/[id]`: attendance summary, results, payments and
  outstanding balance, lesson progress, practice performance. Read-only, staff RLS, no migration.
- **G5 Dashboard finance**: this month's expected, collected and outstanding amounts, defined in
  the UI (denominators shown), with links to the filtered payments screens.

## 4. Hand-offs (post-launch)

Specialist sessions cannot be messaged directly; the user relays these briefs.

| Agent               | Brief                                                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 04 Teacher admin    | G3, G4, G6, G7, G9, G10, G11, in that order. G3 and G4 need Agent 01's schema review before any migration                    |
| 06 Payments         | G8: monthly collection report and export; refund screen on the existing admin-only refund rule                               |
| 05 Learning content | G12: assessment builder and student papers on the existing `start_attempt`/`submit_attempt` RPCs                             |
| 09 Security & QA    | Review every export and bulk action before merge; signed-in Playwright specs for the admin flows verified manually on 20 Nov |
| 01 Integration      | G2 migration (guardian phone in `search_students`), indexes for G3                                                           |
