# Security review (Agent 09)

Scope: `main` at commit `e17eb84` (10 migrations, all server actions, proxy, auth routes, storage
policies, headers). Method: read every migration and server file, then prove each claim with a
test in `tests/security/` against the real migrations (PGlite). Staging was **not** exercised
(no staging keys in this worktree); see "Not covered".

> **Status update, 19 November 2026 (final audit).** DEFECT-002, 003, 004 and the over-payment gap
> are **fixed** (regression tests in `tests/security/payments.test.ts`). DEFECT-001 and 007 are
> **open**. DEFECT-005 is **partial** (HSTS shipped in `vercel.json`, CSP still missing).
> DEFECT-006 is **downgraded to Low**: `safeRedirectPath` is still wrong in isolation, but the
> callback sanitises `next` a second time, so it is not exploitable end to end (proved by a
> 22-payload login-to-callback test); my first rating of Medium was too high. New: DEFECT-008
> (colour contrast) and DEFECT-009 (`/timetable` overflows a phone in Sinhala). The current register
> is in `docs/qa/acceptance-report.md`; the table below is the original review.

Result: **no critical vulnerability found.** One medium open redirect, several medium/low
payment-integrity and hardening gaps. The database boundary (RLS, column guards, definer
functions) held against every attack in the suite.

## Defects, prioritised

Tests named `DEFECT-nnn` pin the current behaviour; when the fix lands the test fails with a
message saying to flip the assertion.

| ID  | Severity   | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Where                                                                      | Owner                          | Test                   |
| --- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------ | ---------------------- |
| 006 | **Medium** | **Open redirect after sign-in.** `safeRedirectPath("/..//evil.example")` returns `//evil.example` because `new URL()` collapses the dot segment. `auth/callback` then does `new URL(next, origin)`, which resolves a protocol-relative URL to `https://evil.example`. Attack: send a victim a login link with that `next`; after their real Google sign-in they land on the attacker's page (phishing). Needs a valid OAuth code, so it is a phishing aid, not account takeover. Fix: after parsing, reject a result that starts with `//` or whose `pathname` starts with `//`; better, return only `parsed.pathname.replace(/^\/+/, "/") + search`. | `src/lib/auth/roles.ts:55-63`, used by `src/app/auth/callback/route.ts:26` | 02                             | `source-audit.test.ts` |
| 001 | **Medium** | **Deactivating an account does not revoke database access.** `profiles.is_active = false` is honoured by the app (`getSessionProfile`) and by `current_app_role()`, but `student_is_enrolled()` and the student RLS policies only look at `students.status`. A deactivated student with a live JWT can still read paid `lesson_resources` and signed lesson-file URLs directly through the API until the token expires. Fix: add `and exists (select 1 from profiles p where p.id = s.id and p.is_active)` to `student_is_enrolled` (new migration), or make the admin "deactivate" action also set `students.status = 'suspended'`.                  | `20261118000100_onboarding_enrollment.sql` (`student_is_enrolled`)         | 01 (schema), 04 (admin action) | `isolation.test.ts`    |
| 002 | Medium     | **Bank-transfer references are not unique**, so one real transfer slip/reference can be submitted against several invoices or students and verified more than once by a rushed reviewer. Only gateway references are unique. Fix: unique index on `(reference)` where `reference is not null` for bank transfers (or at least a staff-screen duplicate warning).                                                                                                                                                                                                                                                                                      | `20261117000400_billing.sql:89`                                            | 06 / 01                        | `payments.test.ts`     |
| 004 | Medium     | **`payments.slip_path` is unchecked.** A student can set it to a path in another student's folder (`<other uid>/slip.jpg`). Storage RLS still protects the object, but staff reviewing the row see someone else's slip as evidence for this payment. Fix: `check (slip_path is null or slip_path like student_id::text \|\| '/%')` plus a CHECK on the extension.                                                                                                                                                                                                                                                                                     | billing migration                                                          | 06 / 01                        | `payments.test.ts`     |
| 003 | Low        | **Unlimited pending payments per invoice.** A student can queue any number of pending slips (queue spam, large storage use). Fix: partial unique index on `(invoice_id) where status = 'pending'`, or a count limit in the insert policy.                                                                                                                                                                                                                                                                                                                                                                                                             | `20261117000800_rls.sql:234`                                               | 06 / 01                        | `payments.test.ts`     |
| -   | Low        | **Over-payment is silent.** Two verified full payments mark the invoice paid with no flag for the surplus (5000 verified on a 2500 invoice in the test). Needs a staff-screen warning and a refund path.                                                                                                                                                                                                                                                                                                                                                                                                                                              | `payments_apply_to_invoice`                                                | 06                             | `payments.test.ts`     |
| 005 | Low        | **No `Content-Security-Policy` or `Strict-Transport-Security` header.** Other hardening headers are present. HSTS is normally added by the host (Vercel) once the custom domain is live; CSP needs a nonce policy that allows Supabase and the video provider. Decide before release.                                                                                                                                                                                                                                                                                                                                                                 | `next.config.ts`                                                           | 10 (headers), 08               | `source-audit.test.ts` |
| 007 | Low        | `src/lib/supabase/server.ts` lacks `import "server-only"`. `next/headers` already prevents client use, so impact is nil today.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `src/lib/supabase/server.ts`                                               | 02                             | `source-audit.test.ts` |
| -   | Info       | Contact form rate limit keys on the first `x-forwarded-for` value and lives in process memory, so it resets per serverless instance and is bypassable by header spoofing where the host does not overwrite it. Acceptable as a spam speed bump; do not rely on it.                                                                                                                                                                                                                                                                                                                                                                                    | `src/app/(public)/contact/actions.ts:50`                                   | 08                             | not tested             |
| -   | Info       | Live-session / lesson-file reads for **free preview** lessons are open to any signed-in account, including unregistered ones. Intended by design; recorded so it stays intentional.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `can_access_lesson`                                                        | 05                             | `isolation.test.ts`    |

## What was attacked and held

- Anonymous: 15 private tables and 3 RPCs refused (`permission denied`).
- Student vs student: invoices, payments, profiles, guardians, enrolments, notifications, attempts
  and answers invisible across accounts; cannot inject answers into, or submit, another's attempt.
- Privilege escalation: role/is_active/email changes blocked for students and staff; staff cannot
  touch admin-only tables or read the audit log; students cannot self-enrol as active, extend
  access expiry, edit results, forge notifications, delete their own invoices or payments.
- Paid access: locked when unpaid, paused, cancelled, completed, suspended, expired (last day
  still works), void invoice, wrong class, wrong month; granted for paid and waived.
- Payments: students can only submit pending bank-transfer slips on their own open invoices,
  cannot self-verify or set reviewer fields; partial payments do not unlock; refund/reject re-locks;
  gateway references unique; changes audited.
- Assessments: answer key unreadable by any student; questions hidden until an attempt starts;
  scoring weighted and idempotent; case-insensitive short answers; structured answers stay pending
  until staff mark them and then rescore; one answer per question; options bound to their question;
  attempt limits, expiry, opening/closing windows enforced.
- Structure: every table has RLS and a policy; every `SECURITY DEFINER` function pins
  `search_path`; anon can execute only 8 read-only helpers and no RPC; authenticated can call exactly
  5 RPCs; only `public-media` is public; every bucket has size and MIME limits (no HTML/SVG).
- Source: every server action checks the caller; admin-only actions require `admin`; the service
  role client is used in exactly one reviewed place and never imported by client code; no
  `dangerouslySetInnerHTML`, `eval` or string-built filters; proxy uses `getUser()`, not the cookie.

## Not covered (needs staging or later agents)

- Live Supabase behaviour: Auth, PostgREST, Storage API, signed URL expiry, real JWT expiry.
  PGlite proves the SQL, not the platform. The storage policies were verified structurally, not by
  uploading as two students; that needs staging (docs/qa/e2e-staging.md, not yet run).
- Payments UI, lessons UI, assessments UI and practice hub: placeholders on `main`, nothing to test.
  Re-run this suite and add cases for every branch that touches auth, RLS, payments or storage.
- Mobile and accessibility specs are written but were not executed (no Playwright yet; see
  `docs/qa/README.md`).
