# Release completion matrix

Owner: Agent 01. Written Saturday 21 November 2026, ~20:00 Sri Lanka time, for the Sunday 08:00
launch. Production is `https://skm-maths-lms.vercel.app` (project `ctvnujodzwxbbtjwcogg`);
staging is project `guppmkgohsmzgcyefzti`. Rule: a "coming soon" notice is removed only where the
feature is verified working. "Production verified" means exercised on the production site with real
data; nothing needs production content to be *implemented*, but nothing is *delivered* until it has
real content and a production check.

Legend: **Y** yes with evidence · **P** partly · **N** no · **n/a**.

## The five modules the public website calls "සකස් වෙමින් පවතී"

| Module | Implemented | Integrated | Deployed | Real-browser tested (staging) | Production verified | Blocker | Agent |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Video lessons | Y: admin adds a YouTube or Vimeo link per lesson; student viewer embeds it (youtube-nocookie / player.vimeo.com), locked until the month is paid | Y | Y | **P**: lesson page, locking and unlock proven; the embedded player itself is being tested in this round | N: no lesson on production | Teacher's real recordings; **videos are link-secret, not access-controlled** (paid host decision, post-launch) | 05 |
| PDF learning resources | Y: private bucket, signed upload, `%PDF-` check, signed 60 s download | Y | Y | **Y**: upload, signed download, unpaid 404, expiry, signed-out denied (20 Nov acceptance run) | **P**: bucket private and policies verified; no content yet | Teacher's real PDFs | 05 |
| Past examination papers | Y: Practice Hub papers (past / model / teacher set), exam year, time limit, questions typed in by staff. **No paper content ships in the repo** | Y | Y | **P**: topic quizzes proven; a paper with a timer is being tested in this round | N | **Content**: the teacher must enter paper questions (copyright; nothing is fabricated here) | 07 |
| Practice tests | Y: topic quizzes (5–30 questions, difficulty, optional timer), server-side MCQ scoring, review after submit, manual marking of written answers | Y | Y | **P**: topic quiz scored 1/2 correctly (20 Nov); timer, written marking tested in this round | N | Question content; analytics denominator fix is held (migration, post-freeze) | 07 |
| Study progress | Y: lesson progress and "mark complete", class progress, dashboard panel, attendance, published results, practice score and revision list | Y | Y | **P**: dashboard, attendance and results pages render; lesson completion and results with data tested in this round | N | Needs real classes, marks and attendance | 03 / 04 / 05 |
| Study-time charts | **N**: nothing records study time; the website shows a mock chart labelled "sample data" | n/a | n/a | n/a | n/a | **Genuinely incomplete.** Not deliverable safely by Sunday; stays "in development" | none |

## Supporting scope

| Feature | Implemented | Integrated | Deployed | Real-browser tested | Production verified | Blocker | Agent |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Student Google sign-in and onboarding | Y | Y | Y | **Y** (staging, both accounts) | **N**: provider enabled, no real sign-in yet | Owner signs in on the live site | 02 |
| First admin and staff roles | Y | Y | Y | **Y** (staging) | N | Owner's first sign-in, then `bootstrap_first_admin` | 02 |
| Teacher admin: classes, fee plans, lessons, publishing | Y | Y | Y | **Y** (staging) | N | Real content | 04 / 05 |
| Enrolment request and approval | Y | Y | Y | **Y** (staging) | N | n/a | 03 / 04 |
| Grade 6–11 access control, student-specific data | Y | Y | Y | **P**: student/admin split, locked months, one student account only | **P**: signed-out denial and private buckets proven | A second student account for cross-student browser checks; database isolation is covered by 226 security tests | 09 |
| Payments: invoices, slip, verify/reject, receipt | Y | Y | Y | **Y** (staging) | N | Real bank details; production test | 06 |
| Reporting: student 360°, month finance | Y | Y | Y | **Y** (staging) | N | CSV export and saved views are post-launch | 04 / 01 |
| Attendance marking and results entry (admin) | Y | Y | Y | **P**: tested in this round | N | n/a | 04 |
| Announcements, live sessions, audit log | Y | Y | Y | **P**: student pages render; admin create flows not run | N | n/a | 04 |
| Public website | Y | Y | Y | **Y** (238 E2E) | **Y** (smoke 21/21) | Real teacher content | 08 |
| Online papers and quizzes (class assessments) | **N**: placeholder, hidden from navigation | n/a | n/a | n/a | n/a | Not safely deliverable by Sunday; Practice Hub covers papers and quizzes | 05 |
| Notifications fan-out, SMS, WhatsApp, email | N | n/a | n/a | n/a | n/a | Needs providers and consent; post-launch | 04 |
| CSV import/export | N | n/a | n/a | n/a | n/a | Post-launch (PII export needs review) | 04 / 09 |
| Sinhala admin screens | N | n/a | n/a | n/a | n/a | Post-launch; student and public pages are bilingual | 04 |

## Branches held after the freeze

Agent 04 (approvals, filters, qualifications CMS), Agent 06 (finance metrics, migration), Agent 07
(analytics denominators, migration), Agent 08 (logo, mobile menu). Agent 03 was merged because the
owner requires the dashboard to link to the working modules.
