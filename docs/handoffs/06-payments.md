# Hand-off: 06 Payments

Status: **ready to merge, with the caveats under "Not verified"**. Branch `claude/payments-billing-system-70da2d`
(worktree started from the main checkout, not `agent/06-payments`; Agent 01 should merge this branch).

## What was built

Manual bank transfer with slip upload, end to end. Nothing marks an invoice paid except a
staff verification, enforced in the database.

- **Migration** `20261118120300_a06_payments_billing.sql` (not applied anywhere; Agent 01 applies it):
  - `generate_monthly_invoices(month)`: staff-only, idempotent, one invoice per active enrolment from the active fee plan; skips expired or inactive enrolments and classes with no plan; a zero-fee plan creates a `waived` invoice.
  - `waive_invoice` / `reopen_waived_invoice`: admin-only, reason (5–300 chars) required, refuses paid invoices and invoices with a pending slip.
  - `get_payment_instructions()`: bank details from `site_settings['payments.bank_details']` for active students and staff (the setting stays private).
  - Payment insert guard: must be a pending bank transfer, own invoice, open invoice, amount ≤ outstanding balance, slip path inside the student's folder; `submitted_at` set by the server.
  - Payment update guard: only pending → verified/rejected, verified → refunded (admin); rejection needs a note; facts are immutable; reviewer and time come from the session, not the client; nobody reviews their own payment; no verification of a settled/waived invoice.
  - Duplicate protection: one pending slip per invoice; unique slip path; unique slip SHA-256 and bank reference while pending or verified (a rejected slip frees them).
  - `invoices`: insert/update/delete revoked from `authenticated` (staff may edit `due_on` and `note` only); `payments`: delete revoked. Existing audit triggers record every change with the actor.
- **Student** `/student/payments`: invoices with status, bank details (hidden while they are still `PLACEHOLDER`), per-invoice slip upload (type checked from file bytes, 5 MB), history with rejection reasons. English and Sinhala (`t.payments`).
- **Admin** `/admin/payments`: slip queue with short-lived signed links, verify / reject-with-reason, invoice generation for a month, invoice list with waive / remove waiver (admin only).
- `src/lib/billing/summary.ts`: `getStudentBillingSummary()` for Agent 03 (outstanding invoices and total, pending-review count, this month's status in Sri Lanka time).
- Routes `student.payments` and `admin.payments` flipped to `live` in `src/lib/routes.ts`.

Enrolment activation: deliberately **not** tied to payment. Enrolment stays a staff review decision; paid access comes only from a `paid`/`waived` invoice via the existing access functions. A slip never activates anything.

## Verified

- `npm run verify`: green.
- `tests/db/payments.test.ts` (32 PGlite tests as real roles): generation (staff-only, idempotent, skips), paid-access rule (unpaid locked, verified unlocks that month only, waived unlocks, expired enrolment and suspended student lock), submission rules, duplicate slip/reference/pending, review rules, refund, waivers, audit, bank-detail privacy. The 63 existing DB tests still pass unchanged.
- `src/lib/billing/billing.test.ts`: file-type sniffing, bank details, error mapping, en/si coverage, summary logic.

## Not verified

- No screen was opened in a browser, in either language, and no real upload to Supabase Storage was run. Sign-in is Google only and staging has no student or admin account yet. The upload form (`type="file"` through the shared `Field`) and the PostgREST embeds in `src/lib/billing/data.ts` (e.g. `reviewer:profiles!payments_reviewed_by_fkey`) are untested against the real API.
- Migration not applied to staging. Phone-width layout not checked.
- Sinhala text is a first draft and needs a proofreader.

## Online payments: blockers

No gateway is implemented, and none should be until the owner has a real merchant account. From general knowledge (not re-checked against current provider docs today): PayHere is the common Sri Lankan option for small businesses; others exist (bank-run gateways, Genie, WebXPay). All need the owner to complete merchant onboarding with business registration and bank account details, and to give sandbox merchant ID and secret. Build when available: signed server-to-server notify callback verified with the merchant secret, amount and currency checked against the invoice, `payments.reference` (already unique per gateway) as the idempotency key, insert via the service role only (the insert guard blocks `online_gateway` from users). Never mark paid from the browser return URL. Owner decision 1 in the release plan is still open.

## Requests

- **01**: apply the migration, lock it; set real `payments.bank_details` (Settings) before launch; review that revoking `invoices` writes and `payments` delete is acceptable; add a `docs/architecture.md` section from this note, and the receipt route (see Known issues).
- **03**: call `getStudentBillingSummary()` on the dashboard.
- **09**: review slip upload and the signed-URL path; the action uses only the per-request client, no service role.
- **02**: if staff (not admin) should be allowed to waive, say so; currently admin-only.

## Known issues

- A failed payment insert after a successful upload leaves an orphan file (students have no delete policy). The action pre-checks the invoice to make this rare.
- Admission fees are not invoiced; only monthly fees.
- Refund exists in the database (admin) but has no screen.
- Receipt page `/student/payments/[invoiceId]/receipt` (printable, paid invoices only, verified payments only) is built but not opened in a browser. It is not in `src/lib/routes.ts`; **01**: add a non-nav route `student.receipt` (`nav: false`) if you want it registered.

## Final hardening (19 November)

Merged `main` first. The `a06` migration is still unapplied and unlocked, so it was amended in
place rather than adding a second file (**01**: if you already applied it, tell me and I will
move these changes into a new `a06` file).

Fixed, each with a regression test (`tests/db/payments.test.ts`, `tests/security/payments.test.ts`):

- **DEFECT-002** one bank reference (any case) or slip file hash backs only one pending or verified payment, across students; one stored object backs one payment.
- **DEFECT-003** one pending slip per invoice (unique index); after 5 rejected slips on an invoice the student gets `too_many_rejections` and is sent to the office.
- **DEFECT-004** `slip_path` must be exactly `<own student id>/<file>`; other folders, `..` and sub-folders are refused.
- **Double approval / overpayment**: verification locks the invoice and refuses (`overpayment`) to take verified money past the invoice total; a decided payment cannot be decided again; the admin queue warns when a slip's amount differs from the invoice total.
- **Enrolment**: tests prove a student cannot set or insert an active enrolment and that a verified payment leaves a pending enrolment pending with no lessons opened.

Checked this session: `tsc`, lint, migration check, billing and payment DB/security tests (35 + 16), source audit for payment actions.

### Not done / not verified

- **Real Supabase staging flow: not run.** This worktree has no `.env.local` and there is no student or admin account (Google sign-in only), so I did not exercise uploads, signed URLs or the PostgREST embeds against staging. Needs a person with the keys and test accounts (names starting `TEST `).
- Receipt printing and all screens: not opened in a browser.
- The slip hash is sent by our server action; a student calling the API directly can send a random hash. The bank-reference rule, one-pending rule, balance cap and staff checking the slip remain the controls. Stronger option for later: dedupe on the Storage object's own etag.
- Student-side overpayment warning is the server error `amount_exceeds_balance` plus the prefilled outstanding amount; no live client-side warning.

### Requests

- **09** (files I may not edit): after my stricter rules, in `tests/security/isolation.test.ts` (a) the invoice-update test now gets `permission denied` instead of zero rows (invoice writes are revoked); (b) "verified-then-rejected re-locks the content" must use an admin refund, since a verified payment can no longer be rejected; in `schema-audit.test.ts` the allow-list of public RPCs needs `generate_monthly_invoices`, `get_payment_instructions`, `reopen_waived_invoice`, `waive_invoice` (all check the role inside). I flipped only the three DEFECT tests in `tests/security/payments.test.ts`, as your note invited.
- **01 / 07 / 05 / 08**: the same schema-audit tests also fail on `main` for other agents' objects (`practice_*` RPCs, `private.practice_*`, `private.lessons_set_published_at` executable by PUBLIC, and `src/app/(public)/layout.tsx` matching the innerHTML scan). Not mine.

## Status after merging main (20 November)

`npm run verify` is green on this branch after merging `main` (33 test files, 604 tests).
Agent 01 had already applied the original `a06` migration, so my amendments (overpayment guard,
approval lock, rejection cap) ship as `20261119165738_a06_payment_review_guards.sql`; the
"amended in place" note above is superseded. Agent 09 updated its own tests for the stricter rules, so the
requests to 09 and 01 above are closed. Still open: the real staging payment flow and all screens
(including receipt printing) have not been run by me; they need the staging keys and test accounts.
