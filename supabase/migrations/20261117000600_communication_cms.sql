-- Communication and public-site content.

-- 24. announcements
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  audience public.announcement_audience not null default 'students',
  class_id uuid references public.classes (id) on delete cascade,
  grade_id uuid references public.grades (id) on delete cascade,
  title_en text not null,
  title_si text not null,
  body_en text,
  body_si text,
  is_pinned boolean not null default false,
  status public.publish_status not null default 'draft',
  publish_at timestamptz,
  expires_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((audience = 'class') = (class_id is not null)),
  check ((audience = 'grade') = (grade_id is not null)),
  check (expires_at is null or publish_at is null or expires_at > publish_at)
);
create index announcements_class_idx on public.announcements (class_id);
create index announcements_grade_idx on public.announcements (grade_id);
create index announcements_created_by_idx on public.announcements (created_by);

-- 25. notifications: per-user inbox. Rows are written by staff or server-side code.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null default 'system',
  title text not null,
  body text,
  link_path text check (link_path is null or link_path ~ '^/'), -- in-app paths only
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- Users may only mark their own notifications as read.
create trigger notifications_protect_columns
  before update on public.notifications
  for each row execute function private.protect_columns(
    'staff', 'user_id', 'kind', 'title', 'body', 'link_path');

-- 26. testimonials
create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  student_name text not null,
  headline text,          -- e.g. "O/L 2026 - A"
  quote_en text,
  quote_si text,
  photo_path text,
  consent_recorded boolean not null default false,
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (quote_en is not null or quote_si is not null),
  -- A testimonial can only go live once the student's/guardian's consent is recorded.
  check (not is_published or consent_recorded)
);

-- Supporting: FAQs
create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  question_en text not null,
  question_si text not null,
  answer_en text not null,
  answer_si text not null,
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Supporting: gallery
create table public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  image_path text not null,
  caption_en text,
  caption_si text,
  taken_on date,
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Supporting: contact form submissions
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 1 and 120),
  phone text check (phone is null or phone ~ '^\+?[0-9]{9,15}$'),
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  message text not null check (char_length(message) between 1 and 4000),
  is_handled boolean not null default false,
  handled_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (phone is not null or email is not null)
);
create index contact_messages_handled_by_idx on public.contact_messages (handled_by);

-- Supporting: key/value site settings (teacher bio, contact details, social links ...)
create table public.site_settings (
  key text primary key check (key ~ '^[a-z0-9_.]+$'),
  value jsonb not null,
  is_public boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index site_settings_updated_by_idx on public.site_settings (updated_by);

-- Supporting: append-only audit log for sensitive changes
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,           -- 'INSERT' | 'UPDATE' | 'DELETE'
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_table_idx on public.audit_logs (table_name, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id);

create function private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec jsonb;
begin
  rec := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values (
    -- Resolved through profiles so a row being deleted never breaks the actor FK.
    (select p.id from public.profiles p where p.id = (select auth.uid())),
    tg_op,
    tg_table_name,
    coalesce(rec ->> 'id', rec ->> 'key'),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['announcements','notifications','testimonials','faqs','gallery_items',
                           'contact_messages','site_settings']
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function private.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;

  -- Audit the tables where a silent change would matter most.
  foreach t in array array['profiles','enrollments','fee_plans','invoices','payments','results','site_settings']
  loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function private.write_audit_log()',
      t || '_audit', t);
  end loop;
end;
$$;
