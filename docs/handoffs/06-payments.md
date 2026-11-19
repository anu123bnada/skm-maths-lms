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
