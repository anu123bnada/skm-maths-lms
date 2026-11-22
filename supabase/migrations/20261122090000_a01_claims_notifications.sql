-- Agent 01: account-claim invitations and a provider-independent notification outbox.
--
-- Both tables are SERVER-ONLY: RLS is enabled, no policy exists and nothing is granted to anon or
-- authenticated, so only the service role (the application's server) can read or write them.
-- Tokens and one-time codes are never stored: only their SHA-256 hashes.
-- Additive; depends on 20261122014700_a01_student_identity.sql.

create type public.notification_channel as enum ('sms', 'whatsapp', 'email');
create type public.delivery_status as enum ('queued', 'sent', 'delivered', 'failed', 'skipped');

-- ---------------------------------------------------------------------------
-- student_claims: one invitation to activate a login for an UNCLAIMED student
-- ---------------------------------------------------------------------------
create table public.student_claims (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  guardian_id uuid references public.guardians (id) on delete set null,
  token_hash text not null unique check (char_length(token_hash) = 64),
  otp_hash text check (otp_hash is null or char_length(otp_hash) = 64),
  otp_requested_at timestamptz,
  otp_expires_at timestamptz,
  otp_attempts integer not null default 0 check (otp_attempts >= 0),
  verified_at timestamptz,
  consumed_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create index student_claims_student_idx on public.student_claims (student_id, created_at desc);
create index student_claims_guardian_idx on public.student_claims (guardian_id);
create index student_claims_created_by_idx on public.student_claims (created_by);

alter table public.student_claims enable row level security;
revoke all on public.student_claims from anon, authenticated;

-- ---------------------------------------------------------------------------
-- notification_outbox: durable events, one row per (recipient, channel)
-- ---------------------------------------------------------------------------
create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('claim_invitation', 'claim_code', 'marks_published', 'marks_corrected', 'test')),
  student_id uuid references public.students (id) on delete cascade,
  guardian_id uuid references public.guardians (id) on delete set null,
  channel public.notification_channel not null,
  to_address text not null check (char_length(to_address) between 3 and 254),
  template text not null,
  -- Never contains a token, a one-time code or a mark: those are rendered in memory at send time.
  payload jsonb not null default '{}'::jsonb,
  status public.delivery_status not null default 'queued',
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  provider text,
  provider_message_id text,
  skipped_reason text,
  last_error text,
  idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 200),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  delivered_at timestamptz
);
create index notification_outbox_due_idx on public.notification_outbox (next_attempt_at) where status = 'queued';
create index notification_outbox_student_idx on public.notification_outbox (student_id, created_at desc);
create index notification_outbox_guardian_idx on public.notification_outbox (guardian_id);
create index notification_outbox_created_by_idx on public.notification_outbox (created_by);

create trigger notification_outbox_set_updated_at
  before update on public.notification_outbox
  for each row execute function private.set_updated_at();

alter table public.notification_outbox enable row level security;
revoke all on public.notification_outbox from anon, authenticated;

-- Per-guardian consent for each channel. Absent row = not consented (nothing is sent).
create table public.guardian_notification_prefs (
  guardian_id uuid not null references public.guardians (id) on delete cascade,
  channel public.notification_channel not null,
  consented boolean not null default false,
  consented_at timestamptz,
  recorded_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (guardian_id, channel)
);
create index guardian_notification_prefs_recorded_by_idx on public.guardian_notification_prefs (recorded_by);

create trigger guardian_notification_prefs_set_updated_at
  before update on public.guardian_notification_prefs
  for each row execute function private.set_updated_at();

alter table public.guardian_notification_prefs enable row level security;
revoke all on public.guardian_notification_prefs from anon, authenticated;
grant select on public.guardian_notification_prefs to authenticated;
create policy guardian_notification_prefs_staff_select on public.guardian_notification_prefs
  for select to authenticated using ((select private.is_staff()));

-- ---------------------------------------------------------------------------
-- Staff may READ status (never the secrets). Writes happen only through the service role.
-- ---------------------------------------------------------------------------
-- Column-level grant: token_hash, otp_hash and the one-time code state are not readable through the API.
grant select (id, student_id, guardian_id, verified_at, consumed_at, revoked_at, expires_at, created_by, created_at)
  on public.student_claims to authenticated;
create policy student_claims_staff_select on public.student_claims
  for select to authenticated using ((select private.is_staff()));

grant select on public.notification_outbox to authenticated;
create policy notification_outbox_staff_select on public.notification_outbox
  for select to authenticated using ((select private.is_staff()));
