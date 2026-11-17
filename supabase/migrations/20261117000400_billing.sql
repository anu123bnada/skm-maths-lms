-- Billing: fee plans, monthly invoices, payments. Amounts are LKR.

-- 15. fee_plans: the monthly fee for a class, with validity dates
create table public.fee_plans (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  name text not null,
  monthly_fee_lkr numeric(10, 2) not null check (monthly_fee_lkr >= 0),
  admission_fee_lkr numeric(10, 2) not null default 0 check (admission_fee_lkr >= 0),
  valid_from date not null,
  valid_until date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (valid_until is null or valid_until >= valid_from)
);
create index fee_plans_class_idx on public.fee_plans (class_id);

-- 16. invoices: one per enrollment per month
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no bigint generated always as identity unique,
  enrollment_id uuid not null references public.enrollments (id) on delete restrict,
  student_id uuid not null references public.students (id) on delete restrict,
  class_id uuid not null references public.classes (id) on delete restrict,
  fee_plan_id uuid references public.fee_plans (id) on delete set null,
  billing_month date not null check (extract(day from billing_month) = 1),
  amount_lkr numeric(10, 2) not null check (amount_lkr >= 0),
  status public.invoice_status not null default 'unpaid',
  due_on date,
  paid_at timestamptz,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (enrollment_id, billing_month),
  check ((status = 'paid') = (paid_at is not null))
);
create index invoices_student_idx on public.invoices (student_id, billing_month);
create index invoices_class_month_idx on public.invoices (class_id, billing_month);
create index invoices_status_idx on public.invoices (status);
create index invoices_fee_plan_idx on public.invoices (fee_plan_id);

-- Keep the denormalised student_id / class_id consistent with the enrollment.
create function private.invoices_sync_enrollment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  e record;
begin
  select student_id, class_id into e from public.enrollments where id = new.enrollment_id;
  if not found then
    raise exception 'enrollment % not found', new.enrollment_id;
  end if;
  new.student_id := e.student_id;
  new.class_id := e.class_id;
  return new;
end;
$$;

create trigger invoices_sync_enrollment
  before insert or update of enrollment_id, student_id, class_id on public.invoices
  for each row execute function private.invoices_sync_enrollment();

-- 17. payments: a student submits a bank slip (status 'pending'); staff verify it
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  student_id uuid not null references public.students (id) on delete restrict,
  amount_lkr numeric(10, 2) not null check (amount_lkr > 0),
  method public.payment_method not null,
  status public.payment_status not null default 'pending',
  reference text,            -- bank reference / gateway transaction id
  slip_path text,            -- object path in the private 'payment-slips' bucket
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status in ('verified', 'rejected', 'refunded')) = (reviewed_at is not null))
);
create index payments_invoice_idx on public.payments (invoice_id);
create index payments_student_idx on public.payments (student_id);
create index payments_status_idx on public.payments (status);
create index payments_reviewed_by_idx on public.payments (reviewed_by);
-- A gateway transaction id may only be recorded once.
create unique index payments_gateway_reference_idx
  on public.payments (reference) where method = 'online_gateway' and reference is not null;

-- Payment status drives invoice status. SECURITY DEFINER because the student who
-- submits a slip has no UPDATE right on invoices.
create function private.payments_apply_to_invoice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.invoices%rowtype;
  verified_total numeric(10, 2);
  has_pending boolean;
begin
  select * into inv from public.invoices where id = new.invoice_id for update;

  if inv.status in ('waived', 'void') then
    return new;
  end if;

  select coalesce(sum(amount_lkr), 0) into verified_total
  from public.payments where invoice_id = new.invoice_id and status = 'verified';

  select exists (
    select 1 from public.payments where invoice_id = new.invoice_id and status = 'pending'
  ) into has_pending;

  if verified_total >= inv.amount_lkr then
    update public.invoices
      set status = 'paid', paid_at = coalesce(paid_at, now())
      where id = inv.id;
  elsif has_pending then
    update public.invoices set status = 'pending_review', paid_at = null where id = inv.id;
  else
    update public.invoices set status = 'unpaid', paid_at = null where id = inv.id;
  end if;

  return new;
end;
$$;

create trigger payments_apply_to_invoice
  after insert or update of status, amount_lkr on public.payments
  for each row execute function private.payments_apply_to_invoice();

do $$
declare t text;
begin
  foreach t in array array['fee_plans','invoices','payments']
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function private.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end;
$$;
