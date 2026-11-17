-- Foundation: private schema, enums, shared trigger functions, profiles, role helpers.
-- gen_random_uuid() is built into Postgres 13+, so no extension is required.

create schema if not exists private;
comment on schema private is
  'Helper functions used by RLS policies and triggers. Not exposed through the Data API.';

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('student', 'staff', 'admin');
create type public.locale_code as enum ('si', 'en');
create type public.student_status as enum ('pending', 'active', 'suspended', 'archived');
create type public.class_mode as enum ('physical', 'online', 'hybrid');
create type public.publish_status as enum ('draft', 'published', 'archived');
create type public.enrollment_status as enum ('pending', 'active', 'paused', 'cancelled', 'completed');
create type public.resource_kind as enum ('video', 'pdf', 'worksheet', 'link');
create type public.live_session_status as enum ('scheduled', 'live', 'ended', 'cancelled');
create type public.attendance_status as enum ('present', 'late', 'absent', 'excused');
create type public.invoice_status as enum ('unpaid', 'pending_review', 'paid', 'waived', 'void');
create type public.payment_method as enum ('bank_transfer', 'cash', 'online_gateway');
create type public.payment_status as enum ('pending', 'verified', 'rejected', 'refunded');
create type public.assessment_kind as enum ('quiz', 'paper', 'homework');
create type public.question_kind as enum ('mcq', 'short_answer', 'structured');
create type public.attempt_status as enum ('in_progress', 'submitted', 'graded', 'expired');
create type public.exam_kind as enum ('monthly_paper', 'term_test', 'model_paper', 'national_exam');
create type public.announcement_audience as enum ('public', 'students', 'class', 'grade');
create type public.notification_kind as enum ('announcement', 'payment', 'lesson', 'assessment', 'live_session', 'system');

-- ---------------------------------------------------------------------------
-- Shared trigger: updated_at
-- ---------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. profiles: one row per auth user. The role lives here, never in JWT user metadata.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'student',
  full_name text not null default '' check (char_length(full_name) <= 120),
  display_name text check (char_length(display_name) <= 60),
  phone text check (phone is null or phone ~ '^\+?[0-9]{9,15}$'),
  avatar_path text,
  preferred_locale public.locale_code not null default 'si',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'Application profile and role for every auth user.';
create index profiles_role_idx on public.profiles (role);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Role helpers. SECURITY DEFINER so they can read profiles without recursing
-- into the profiles RLS policies. search_path is pinned to prevent hijacking.
-- ---------------------------------------------------------------------------
create function private.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid()) and p.is_active
$$;

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_app_role() = 'admin', false)
$$;

create function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_app_role() in ('staff', 'admin'), false)
$$;

-- ---------------------------------------------------------------------------
-- Column guard. RLS is row-level only, so this UPDATE trigger stops API callers
-- from changing privileged columns on rows they are otherwise allowed to update.
--   tg_argv[0]  = minimum role allowed to change the columns ('staff' | 'admin')
--   tg_argv[1:] = protected column names
-- Callers that are not the API roles (migrations, service_role, SECURITY DEFINER
-- functions owned by postgres) pass through. This function must stay SECURITY
-- INVOKER so current_user reflects the real calling context.
-- ---------------------------------------------------------------------------
create function private.protect_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allowed boolean;
  col text;
  i int;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_argv[0] = 'admin' then
    allowed := private.is_admin();
  else
    allowed := private.is_staff();
  end if;

  if allowed then
    return new;
  end if;

  for i in 1 .. tg_nargs - 1 loop
    col := tg_argv[i];
    if (to_jsonb(new) -> col) is distinct from (to_jsonb(old) -> col) then
      raise exception 'column "%" on "%" cannot be changed by this user', col, tg_table_name
        using errcode = '42501';
    end if;
  end loop;

  return new;
end;
$$;

-- Only admins may change a role or deactivate an account.
create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function private.protect_columns('admin', 'role', 'is_active');

-- ---------------------------------------------------------------------------
-- New auth user -> profile. The role is always 'student'; user-supplied
-- metadata is used only for the display name.
-- ---------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
