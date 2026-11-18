# Agent 06: Payments

Branch `agent/06-payments` · folder `C:\Users\vehiv\Desktop\skm-worktrees\06-payments` · port 3006.
Files you own: AGENTS.md section 2. Read also: migration `20261117000400_billing.sql`, storage policies in 0900, `src/app/admin/fee-plans/**`.

## Every session starts the same way

1. Read `AGENTS.md` and `docs/release-plan.md`, then the docs named below.
2. Check where you are: `git status` must show branch `agent/06-payments`, and the folder
   must be `C:\Users\vehiv\Desktop\skm-worktrees\06-payments`. If not, stop and tell the user.
3. `npm run verify` once to confirm a green start. Dev server: `npm run dev -- -p 3006`.
4. Create `docs/handoffs/06-payments.md` and keep it current (AGENTS.md section 6).
5. Plan, build in small commits, verify for real, write the hand-off, tell the user when a
   piece is **ready to merge**. Merge `main` into your branch after each integration.

## Your goals, in priority order

- Assume **manual bank transfer with slip upload** unless the owner decides on a gateway (release plan, decision 1). Never invent merchant IDs or keys; a gateway needs the owner's real sandbox credentials.
- **P0. Invoice generation**: a SECURITY DEFINER function (migration tagged `a06`) that creates the month's invoice for every active enrolment from the active fee plan, idempotent (unique enrolment + month already exists), staff-only, with PGlite tests. Admin button to run it for a month.
- **P0. Student payments** (`/student/payments`): invoices with status; upload a slip (JPEG/PNG/PDF, size limit) to the private `payment-slips` bucket under the student's own folder; creates a `pending` payment.
- **P0. Admin verification** (`/admin/payments`): queue of pending payments with the slip (signed URL), verify / reject with note; verifying marks the invoice paid (existing trigger `payments_apply_to_invoice`); waive an invoice with a reason. All audited.
- **P0. Prove the paid-access rule with tests**: unpaid month locked, verified payment unlocks that month only, waived unlocks, expired enrolment locks again.
- **P1. `getStudentBillingSummary()`** in `src/lib/billing/summary.ts` for 03; receipts (printable page).

## Provides to others

`getStudentBillingSummary()` for 03; invoice state that unlocks 05's lessons.

## First message to paste into this session

> You are Agent 06 (Payments). Read AGENTS.md and docs/agents/06-payments.md and
> follow them. Start by confirming your branch and folder, run `npm run verify`, then give me
> your plan before building.
