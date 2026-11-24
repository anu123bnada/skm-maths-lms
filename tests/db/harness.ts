/**
 * In-process Postgres (PGlite) with just enough of Supabase's platform objects
 * (roles, auth.users, auth.uid(), storage.*) to apply the real migrations and
 * exercise RLS without Docker.
 *
 * This is NOT a full Supabase stack: GoTrue, PostgREST and the Storage API are
 * absent. It proves the SQL applies and the policies behave at the SQL level.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { PGlite, type Transaction } from "@electric-sql/pglite";

const SUPABASE_DIR = join(process.cwd(), "supabase");
export const MIGRATIONS_DIR = join(SUPABASE_DIR, "migrations");

const PLATFORM_SHIM = /* sql */ `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );
  create table auth.sessions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade
  );
  create table auth.refresh_tokens (
    id bigserial primary key,
    user_id varchar(255),
    session_id uuid references auth.sessions (id) on delete cascade
  );
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  $$;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  grant execute on function auth.jwt() to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;

  create schema storage;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null,
    owner uuid
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1]
  $$;
  grant usage on schema storage to anon, authenticated, service_role;
  grant select, insert, update, delete on storage.objects to authenticated;
  grant execute on function storage.foldername(text) to anon, authenticated;
`;

export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

export function readMigration(file: string): string {
  return readFileSync(join(MIGRATIONS_DIR, file), "utf8");
}

export async function createDatabase(
  options: { seed?: boolean; migrations?: string[] } = {},
): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(PLATFORM_SHIM);
  for (const file of options.migrations ?? migrationFiles()) {
    try {
      await db.exec(readMigration(file));
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`, { cause: error });
    }
  }
  if (options.seed ?? true) {
    await db.exec(readFileSync(join(SUPABASE_DIR, "seed.sql"), "utf8"));
  }
  return db;
}

/** Creates an auth user (which fires the profile trigger) and returns its id. */
export async function createUser(
  db: PGlite,
  name: string,
  role: "student" | "staff" | "admin" = "student",
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
    [`${name}@example.test`, JSON.stringify({ full_name: name })],
  );
  const id = rows[0]!.id;
  if (role !== "student") {
    await db.query("update public.profiles set role = $1 where id = $2", [role, id]);
  }
  return id;
}

/**
 * Runs `fn` the way PostgREST would for this user: inside a transaction, as the
 * `authenticated` role (or `anon` when userId is null) with the JWT subject set.
 * The transaction commits unless `fn` throws.
 */
export async function asUser<T>(
  db: PGlite,
  userId: string | null,
  fn: (tx: Transaction) => Promise<T>,
  /** Seconds since the epoch the token was issued (iat). Real Supabase tokens always carry one. */
  issuedAt?: number,
): Promise<T> {
  return db.transaction(async (tx) => {
    const claims = userId
      ? JSON.stringify({
          sub: userId,
          role: "authenticated",
          ...(issuedAt ? { iat: issuedAt } : {}),
        })
      : "";
    await tx.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`);
    return fn(tx);
  }) as Promise<T>;
}

/** Resolves to the error message if the promise rejects, otherwise null. */
export async function errorOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    return (error as Error).message;
  }
}
