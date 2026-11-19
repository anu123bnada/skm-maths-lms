-- Agent 06 (Payments), integrated by Agent 01: payment review hardening.
--
-- Agent 06 amended 20261118120300_a06_payments_billing.sql after it had been applied to
-- staging. Applied migrations are never edited (AGENTS.md 4.1), so the amendment ships here
-- instead: the two guard functions are replaced with Agent 06's reviewed versions.
--
-- Changes against the applied version:
--   * insert guard: after 5 rejected slips on one invoice the student is sent to the office
--     ('too_many_rejections').
--   * update guard: approval locks the invoice row (serialises two staff approving at once)
--     and refuses to take verified money past the invoice total ('overpayment').
-- Triggers already point at these function names, so they pick up the new bodies.

create or replace function private.payments_guard_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.invoices%rowtype;
  committed numeric(10, 2);
begin
  -- Trusted server code with the service role (no auth.uid()) is not restricted here.
  if auth.uid() is null then
    return new;
  end if;

  -- BEFORE triggers run ahead of the RLS insert check. Rows the policy will refuse anyway
  -- (not the caller's own, not a plain pending bank transfer) are left to it, so a student
  -- always gets the same "row-level security" refusal and learns nothing about other invoices.
  if not private.is_staff()
     and (new.student_id is distinct from auth.uid()
          or new.status <> 'pending'
          or new.method <> 'bank_transfer'
          or new.reviewed_by is not null
          or new.reviewed_at is not null
          or new.review_note is not null) then
    return new;
  end if;

  if new.status <> 'pending'
     or new.reviewed_by is not null
     or new.reviewed_at is not null
     or new.review_note is not null then
    raise exception 'payment_must_be_pending';
  end if;
  if new.method = 'online_gateway' then
    raise exception 'gateway_method_forbidden';
  end if;

  select * into inv from public.invoices where id = new.invoice_id for update;
  if not found or new.student_id <> inv.student_id then
    if private.is_staff() then
      raise exception 'invoice_not_found';
    end if;
    return new; -- RLS refuses it
  end if;
  if inv.status not in ('unpaid', 'pending_review') then
    raise exception 'invoice_not_open';
  end if;

  select coalesce(sum(amount_lkr), 0) into committed
  from public.payments
  where invoice_id = inv.id and status in ('pending', 'verified');
  if new.amount_lkr > inv.amount_lkr - committed then
    raise exception 'amount_exceeds_balance';
  end if;
  -- A student who keeps submitting rejected slips is sent to the office instead.
  if (select count(*) from public.payments where invoice_id = inv.id and status = 'rejected') >= 5 then
    raise exception 'too_many_rejections';
  end if;

  if new.method = 'bank_transfer' then
    -- <student id>/<file>, matching the storage policy for the payment-slips bucket.
    if new.slip_path is null then
      raise exception 'slip_required';
    end if;
    if new.slip_path !~ ('^' || new.student_id::text || '/[A-Za-z0-9._-]{1,120}$') then
      raise exception 'slip_path_invalid';
    end if;
  end if;

  new.reference := nullif(btrim(new.reference), '');
  new.submitted_at := now();
  return new;
end;
$$;

create or replace function private.payments_guard_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.invoices%rowtype;
begin
  if auth.uid() is null then
    return new;
  end if;

  -- Facts about the payment never change after it is submitted.
  if new.invoice_id is distinct from old.invoice_id
     or new.student_id is distinct from old.student_id
     or new.amount_lkr is distinct from old.amount_lkr
     or new.method is distinct from old.method
     or new.reference is distinct from old.reference
     or new.slip_path is distinct from old.slip_path
     or new.slip_sha256 is distinct from old.slip_sha256
     or new.submitted_at is distinct from old.submitted_at then
    raise exception 'payment_immutable';
  end if;

  if new.status = old.status then
    -- The review record is written once, by the transition below.
    if new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.review_note is distinct from old.review_note then
      raise exception 'payment_immutable';
    end if;
    return new;
  end if;

  if old.status = 'pending' and new.status in ('verified', 'rejected') then
    if new.student_id = auth.uid() then
      raise exception 'self_review';
    end if;
    if new.status = 'rejected' and nullif(btrim(coalesce(new.review_note, '')), '') is null then
      raise exception 'note_required';
    end if;
    if new.status = 'verified' then
      if new.method = 'bank_transfer' and new.slip_path is null then
        raise exception 'slip_missing';
      end if;
      -- Serialise approvals per invoice, then refuse to take verified money past the invoice
      -- total (two approvals racing, or a surplus the student should be refunded for).
      select * into inv from public.invoices where id = new.invoice_id for update;
      if inv.status not in ('unpaid', 'pending_review') then
        raise exception 'invoice_not_payable';
      end if;
      if (select coalesce(sum(amount_lkr), 0) from public.payments
          where invoice_id = new.invoice_id and status = 'verified' and id <> new.id)
         + new.amount_lkr > inv.amount_lkr then
        raise exception 'overpayment';
      end if;
    end if;
  elsif old.status = 'verified' and new.status = 'refunded' then
    if not private.is_admin() then
      raise exception 'admin_only';
    end if;
    if nullif(btrim(coalesce(new.review_note, '')), '') is null then
      raise exception 'note_required';
    end if;
  else
    raise exception 'invalid_transition';
  end if;

  -- The reviewer is always the caller, never a value the client sent.
  new.reviewed_by := auth.uid();
  new.reviewed_at := now();
  return new;
end;
$$;

-- create or replace keeps grants; trigger functions need no caller grant (see a01).
revoke all on function private.payments_guard_insert() from public, anon, authenticated;
revoke all on function private.payments_guard_update() from public, anon, authenticated;
