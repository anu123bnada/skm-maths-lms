-- Agent 01: guardian report access (no student login needed).
--
-- A guardian receives a link; opening it is not enough. The guardian must also enter a one-time
-- code sent to the phone number staff registered for that guardian. After that the server issues a
-- short-lived session that can read ONE student's published report. Both tables are server-only:
-- RLS on, nothing granted to anon or authenticated except staff reading the non-secret columns of
-- the links. Tokens, codes and session tokens are stored only as SHA-256 hashes.
-- Additive; depends on 20261122090000_a01_claims_notifications.sql.

create table public.guardian_report_links (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  guardian_id uuid not null references public.guardians (id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  otp_hash text check (otp_hash is null or char_length(otp_hash) = 64),
  otp_requested_at timestamptz,
  otp_expires_at timestamptz,
  otp_attempts integer not null default 0 check (otp_attempts >= 0),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create index guardian_report_links_student_idx on public.guardian_report_links (student_id, created_at desc);
create index guardian_report_links_guardian_idx on public.guardian_report_links (guardian_id);
create index guardian_report_links_created_by_idx on public.guardian_report_links (created_by);

alter table public.guardian_report_links enable row level security;
revoke all on public.guardian_report_links from anon, authenticated;
grant select (id, student_id, guardian_id, expires_at, revoked_at, last_used_at, created_by, created_at)
  on public.guardian_report_links to authenticated;
create policy guardian_report_links_staff_select on public.guardian_report_links
  for select to authenticated using ((select private.is_staff()));

create table public.guardian_sessions (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.guardian_report_links (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  guardian_id uuid not null references public.guardians (id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create index guardian_sessions_link_idx on public.guardian_sessions (link_id);
create index guardian_sessions_student_idx on public.guardian_sessions (student_id);
create index guardian_sessions_guardian_idx on public.guardian_sessions (guardian_id);

alter table public.guardian_sessions enable row level security;
revoke all on public.guardian_sessions from anon, authenticated;
-- No one reads sessions through the API; the policy exists so every table has an explicit rule.
create policy guardian_sessions_no_api_access on public.guardian_sessions
  for select to authenticated using (false);

-- ---------------------------------------------------------------------------
-- Outbox kinds for report links and their codes (a link or code is rendered in memory at send
-- time and never stored, exactly like the claim messages).
-- ---------------------------------------------------------------------------
alter table public.notification_outbox drop constraint notification_outbox_kind_check;
alter table public.notification_outbox add constraint notification_outbox_kind_check
  check (kind in ('claim_invitation', 'claim_code', 'marks_published', 'marks_corrected', 'report_link', 'report_code', 'test'));
