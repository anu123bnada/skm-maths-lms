# Design: one student identity, paper marks, guardian reports, notifications

Status: AUDIT AND DESIGN ONLY (22 Nov 2026). Nothing in this document is built. It exists so the
owner can make the decisions in section 5 and so the build can start without rediscovering the
schema. Written by Agent 01 after reading every migration.

## 1. What the audit found (the constraint everything else depends on)

**A student today IS an authentication user.** The key chain is:

`auth.users.id` = `public.profiles.id` (PK, FK to auth.users, `on delete cascade`)
= `public.students.id` (PK, FK to profiles, `on delete cascade`).

So a student row cannot exist without an `auth.users` row, and the student's UUID is the login's UUID.
Eleven tables hang off `students.id`: `enrollments`, `enrollment_events`, `invoices`, `payments`,
`attendance`, `results`, `lesson_progress`, `practice_attempts`, `assessment_attempts`, `guardians`,
`student_notes`. About 90 RLS policies and SECURITY DEFINER functions identify the student with
`auth.uid()` (for example `private.student_is_enrolled(auth.uid(), class)`, the paid-access rule).

Other facts:

- `guardians` already exists (name, relationship, phone, optional email, primary flag), linked by
  `student_id`. Guardians have **no login** and no consent-per-channel columns.
- `results` already stores a mark per student per class assessment with a publish flag, and the admin
  has a results screen. "Paper Class marks" should extend this, not create a parallel table.
- The app never calls `auth.admin.createUser`; no code creates a user without a Google sign-in.
- The student phone column on `profiles` has no uniqueness constraint.

## 2. The two ways to get "a student without Gmail"

**Option A: decouple the student from auth (new canonical `student_records` table, remap 11 foreign
keys, rewrite ~90 policies from `auth.uid()` to a lookup through a link table).** This matches the
owner's wording exactly but changes the identity under every module, including payments and the paid
lesson access rule. It needs a backup, a reviewed migration with backfill and rollback, and a full
re-run of the 226 security tests rewritten for the new model. Realistically days of work plus a
production maintenance window.

**Option B (recommended): keep one UUID = one `auth.users` row, and create the `auth.users` row
without a credential for admin-created students.** Admin creates the student through a server action
using the service-role API (`auth.admin.createUser`, with the account banned or no login method until
claimed). The same UUID flows through `profiles`, `students` and all eleven tables; no foreign key and
no RLS policy changes. States are added with one additive migration:
`students.claim_status` (`unclaimed`, `claim_pending`, `claimed`), `claimed_at`, a `student_claims`
table (hashed one-time codes, expiry, attempts, audit) and a unique link per claimed identity.
Claiming attaches credentials (phone + password, or Google) to the **same** auth user, so marks,
attendance, payments and enrolments cannot be lost or duplicated by construction.

Open technical risk for B, to confirm on staging before committing: whether Supabase Auth accepts
`createUser` with neither email nor phone. If it does not, the supported alternative is a phone number
placeholder-free user (phone only, unconfirmed), which still needs no fake email. Never a fake email,
never a default password.

## 3. Password login without Gmail

Supabase Auth supports phone + password only when the **Phone provider with an SMS provider** (Twilio,
MessageBird, Vonage or similar) is enabled: the number is verified by an SMS code, then
`signInWithPassword({ phone, password })` works. Without an SMS provider this does not exist.
Custom "username" login is not native; the safe form is a server-side username-to-user mapping that
still ends in a real Supabase session, with rate limiting. Recommendation: phone + password through
Supabase Phone auth, because the guardian's verified number is already the trust anchor.

## 4. Guardian report access (no student account)

Guardians are not auth users, so this is a small purpose-built system, all server-side:

- `report_invitations`: random 32-byte token, **only its SHA-256 stored**, student id, guardian id,
  expiry (for example 7 days), revoked flag, use count. The URL carries the token, never marks.
- Opening the link asks for an **OTP sent to that guardian's phone** (hashed, 10 minutes, 5 attempts,
  rate limited per token and per IP). Success sets a short-lived HttpOnly guardian session scoped to
  that guardian's student ids only. Marks load server-side from that scope; `Referrer-Policy:
no-referrer`, `no-store`.
- Guardian session never grants student permissions. "Activate student account" is a separate action
  that requires a second OTP proof of control of a contact **and** guardian authorisation recorded on
  the student, then runs the claim in one transaction (`select ... for update` on the student row).
- Two children sharing one guardian phone: invitations are per (student, guardian) and the session
  lists only students whose invitations were verified.

## 5. Decisions only the owner can make (blocking)

1. **Option A or Option B** above (recommendation: B).
2. **SMS provider** with Sri Lankan coverage (needed for phone login OTP, guardian OTP and SMS
   notifications): which one, and who pays.
3. **WhatsApp Business**: needs a Meta business account, a verified number and **approved message
   templates** (Meta approval takes days). Until then WhatsApp delivery is BLOCKED.
4. **Email provider** (for example Resend or Postmark) and a verified sending domain.
5. **Consent and cost policy**: which channel is first choice per guardian, whether corrections send
   a new message, and what guardians agree to when registered (the current consent text covers
   storage of details, not messaging).
6. **Bulk import file format**: the exact CSV/XLSX columns the teacher uses today.

## 6. Build plan (phases, each shippable on its own)

| Phase | Deliverable                                                                                                                                                                                                                             | Needs                                     |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| 1     | Admin creates a student without email (Option B), `claim_status`, duplicate detection by admission number and phone, audit; PGlite tests                                                                                                | decision 1; staging check of `createUser` |
| 2     | Paper-class module on `results`: assessment types, total and pass mark, draft/publish, absent vs zero vs not submitted, manual entry, audit on edits to published marks, analytics with normalised percentages                          | none                                      |
| 3     | CSV/XLSX import with column mapping, match by admission number, preview and validation                                                                                                                                                  | decision 6                                |
| 4     | Notification outbox: durable events, per-channel rows, states (queued, sent, delivered, failed, skipped), backoff, idempotency key (no duplicates), manual resend; adapters for WhatsApp, SMS, email with **mock providers by default** | none to build; providers to go live       |
| 5     | Guardian report invitations and OTP session                                                                                                                                                                                             | decision 2 for live OTP                   |
| 6     | Account claim and phone+password login, recovery, Google linking to the same UUID                                                                                                                                                       | decisions 1, 2                            |
| 7     | Staging end-to-end scenario (the 22 steps), security review, production migration runbook                                                                                                                                               | all above                                 |

Every phase writes additive migrations only, applied to staging first, with the PGlite harness tests
required by AGENTS.md section 4.1. Production migrations need a backup, a rollback script and the
owner's authorisation (docs/production-migration-runbook.md).

## 7. What is NOT possible before the 22 Nov demo

All of it. It touches identity, authentication, three external providers and the production database.
Starting it the night before a demonstration would put the working release at risk. The deployed
release is unchanged and stable.
