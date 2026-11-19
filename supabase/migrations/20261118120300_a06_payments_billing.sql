-- Agent 06 (Payments): invoice generation, hardened payment submission and review,
-- waivers, duplicate protection and bank-transfer instructions.
--
-- Scope: only objects owned by the billing module (fee_plans, invoices, payments) and new
-- functions. No other module's table is altered. Nothing here activates an enrolment:
-- enrolment review stays a staff decision (request_enrollment / enrolment review screen),
-- and paid access is derived from invoice status by private.student_has_class_access().
--
-- Error convention: guard functions raise a short machine code as the message
-- (for example 'amount_exceeds_balance'); the server translates it for the user.
--
-- NOTE ON GRANTS: every function below revokes the default PUBLIC execute and grants explicitly.

-- ---------------------------------------------------------------------------
-- 1. Duplicate protection columns and indexes on payments
-- ---------------------------------------------------------------------------
alter table public.payments
  add column slip_sha256 text check (slip_sha256 is null or slip_sha256 ~ '^[0-9a-f]{64}$'),
  add constraint payments_reference_length check (reference is null or char_length(reference) <= 60),
  add constraint payments_review_note_length check (review_note is null or char_length(review_note) <= 500);

-- One slip awaiting review per invoice.
create unique index payments_one_pending_per_invoice_idx
  on public.payments (invoice_id) where status = 'pending';
-- An uploaded object can back only one payment.
create unique index payments_slip_path_idx
  on public.payments (slip_path) where slip_path is not null;
-- The same file (by content hash) cannot be submitted twice while pending or verified,
-- even under another name or against another invoice.
create unique index payments_slip_hash_idx
  on public.payments (slip_sha256)
  where slip_sha256 is not null and status in ('pending', 'verified');
-- The same bank reference cannot back two live payments.
create unique index payments_bank_reference_idx
  on public.payments (lower(reference))
  where method = 'bank_transfer' and reference is not null and status in ('pending', 'verified');

-- ---------------------------------------------------------------------------
-- 2. Insert guard: what a submitted payment may look like
-- ---------------------------------------------------------------------------
create function private.payments_guard_insert()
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

create trigger payments_guard_insert
  before insert on public.payments
  for each row execute function private.payments_guard_insert();

-- ---------------------------------------------------------------------------
-- 3. Update guard: only pending -> verified/rejected, verified -> refunded (admin)
-- ---------------------------------------------------------------------------
create function private.payments_guard_update()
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

create trigger payments_guard_update
  before update on public.payments
  for each row execute function private.payments_guard_update();

-- ---------------------------------------------------------------------------
-- 4. Invoices and payments are never edited or deleted through the API directly.
--    Staff may adjust the due date and note only; everything else goes through the
--    functions below (SECURITY DEFINER) or the payment trigger.
-- ---------------------------------------------------------------------------
revoke insert, update, delete on public.invoices from authenticated;
grant update (due_on, note) on public.invoices to authenticated;
revoke delete on public.payments from authenticated;

-- ---------------------------------------------------------------------------
-- 5. Monthly invoice generation (staff, idempotent)
-- ---------------------------------------------------------------------------
create function public.generate_monthly_invoices(p_month date)
returns table (created integer, already_existed integer, no_fee_plan integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  m date;
  m_end date;
  v_created integer;
  v_billable integer;
  v_no_plan integer;
begin
  if not private.is_staff() then
    raise exception 'staff_only' using errcode = '42501';
  end if;
  if p_month is null then
    raise exception 'month_out_of_range';
  end if;

  m := date_trunc('month', p_month)::date;
  m_end := (m + interval '1 month - 1 day')::date;
  if m < date '2025-01-01'
     or m > (date_trunc('month', now() at time zone 'Asia/Colombo') + interval '2 months')::date then
    raise exception 'month_out_of_range';
  end if;

  with eligible as (
    select e.id as enrollment_id, e.student_id, e.class_id
    from public.enrollments e
    join public.students s on s.id = e.student_id
    where e.status = 'active'
      and s.status = 'active'
      and e.enrolled_on <= m_end
      and (e.ended_on is null or e.ended_on >= m)
      and (e.access_expires_on is null or e.access_expires_on >= m)
  ),
  priced as (
    select el.*, fp.id as fee_plan_id, fp.monthly_fee_lkr
    from eligible el
    left join lateral (
      select f.id, f.monthly_fee_lkr
      from public.fee_plans f
      where f.class_id = el.class_id
        and f.is_active
        and f.valid_from <= m_end
        and (f.valid_until is null or f.valid_until >= m)
      order by f.valid_from desc, f.created_at desc
      limit 1
    ) fp on true
  ),
  ins as (
    insert into public.invoices
      (enrollment_id, student_id, class_id, fee_plan_id, billing_month, amount_lkr, status, due_on, note)
    select
      enrollment_id, student_id, class_id, fee_plan_id, m, monthly_fee_lkr,
      (case when monthly_fee_lkr = 0 then 'waived' else 'unpaid' end)::public.invoice_status,
      m,
      case when monthly_fee_lkr = 0 then 'No monthly fee on the fee plan' end
    from priced
    where fee_plan_id is not null
    on conflict (enrollment_id, billing_month) do nothing
    returning 1
  )
  select
    (select count(*) from ins),
    (select count(*) from priced where fee_plan_id is not null),
    (select count(*) from priced where fee_plan_id is null)
  into v_created, v_billable, v_no_plan;

  return query select v_created, v_billable - v_created, v_no_plan;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Waive and reopen (admin only, reason required, audited by the invoices trigger)
-- ---------------------------------------------------------------------------
create function public.waive_invoice(p_invoice_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.invoices%rowtype;
  reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.is_admin() then
    raise exception 'admin_only' using errcode = '42501';
  end if;
  if char_length(reason) < 5 or char_length(reason) > 300 then
    raise exception 'reason_required';
  end if;

  select * into inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'invoice_not_found';
  end if;
  if inv.status <> 'unpaid' then
    -- paid, waived and void are final here; pending_review needs the slip resolved first.
    raise exception 'invoice_not_waivable';
  end if;
  if exists (select 1 from public.payments where invoice_id = inv.id and status = 'pending') then
    raise exception 'invoice_not_waivable';
  end if;

  update public.invoices
    set status = 'waived', paid_at = null, note = 'Waived: ' || reason
    where id = inv.id;
end;
$$;

create function public.reopen_waived_invoice(p_invoice_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.invoices%rowtype;
  reason text := btrim(coalesce(p_reason, ''));
begin
  if not private.is_admin() then
    raise exception 'admin_only' using errcode = '42501';
  end if;
  if char_length(reason) < 5 or char_length(reason) > 300 then
    raise exception 'reason_required';
  end if;

  select * into inv from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'invoice_not_found';
  end if;
  if inv.status <> 'waived' then
    raise exception 'invoice_not_waivable';
  end if;

  update public.invoices
    set status = 'unpaid', paid_at = null, note = 'Waiver removed: ' || reason
    where id = inv.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Bank transfer instructions (the setting is private; students read it only here)
-- ---------------------------------------------------------------------------
create function public.get_payment_instructions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when private.is_staff()
      or exists (select 1 from public.students s where s.id = auth.uid() and s.status = 'active')
    then (select value from public.site_settings where key = 'payments.bank_details')
  end
$$;

-- ---------------------------------------------------------------------------
-- 8. Grants
-- ---------------------------------------------------------------------------
revoke all on function private.payments_guard_insert() from public, anon, authenticated;
revoke all on function private.payments_guard_update() from public, anon, authenticated;
revoke all on function public.generate_monthly_invoices(date) from public, anon, authenticated;
revoke all on function public.waive_invoice(uuid, text) from public, anon, authenticated;
revoke all on function public.reopen_waived_invoice(uuid, text) from public, anon, authenticated;
revoke all on function public.get_payment_instructions() from public, anon, authenticated;

grant execute on function public.generate_monthly_invoices(date) to authenticated, service_role;
grant execute on function public.waive_invoice(uuid, text) to authenticated, service_role;
grant execute on function public.reopen_waived_invoice(uuid, text) to authenticated, service_role;
grant execute on function public.get_payment_instructions() to authenticated, service_role;
