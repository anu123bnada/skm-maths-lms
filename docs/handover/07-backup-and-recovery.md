# Backup and recovery

Production database: Supabase project **`ctvnujodzwxbbtjwcogg`** (name `sk-maths-lms`). Do not confuse it with staging
`guppmkgohsmzgcyefzti`.

## 1. Where things live

| What                                                   | Where                                                                          | Backed up how                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Application data (students, marks, payments, settings) | Supabase Postgres, `public` schema                                             | Logical backup (section 3) and, once enabled, Supabase daily backups / point-in-time recovery             |
| Logins (Google and password accounts)                  | Supabase Auth, `auth` schema                                                   | Included in the logical backup (`auth.users`, `auth.identities`, including password hashes)               |
| Private files (payment slips, lesson PDFs, avatars)    | Supabase Storage buckets                                                       | **Not in the database backup.** Production has **0 files today**. Once files exist, copy them (section 4) |
| The website code                                       | GitHub `anu123bnada/skm-maths-lms`, deployed by Vercel on every push to `main` | The git history is the backup. Every release is a commit                                                  |
| Secrets (keys)                                         | Vercel environment variables, Supabase dashboard                               | Not in the code. Keep a private record of where each lives                                                |
| Database structure                                     | `supabase/migrations/` (28 files, hash-locked in `migrations.lock.json`)       | In git                                                                                                    |

## 2. Current state (honest)

- Supabase reports **no managed backups** for production (no point-in-time recovery, empty backup list).
- One logical backup exists: `prod-ctvnujodzwxbbtjwcogg-20261124T033235Z`, taken read-only on 24 Nov 2026 **before** the release migrations,
  in `C:\Users\vehiv\Desktop\skm-backups\` on the owner's computer (outside the repository). It contains account data and password hashes: copy it
  to encrypted storage you control and keep it out of GitHub.
- Action: turn on Supabase daily backups (paid plan) before real families enrol. This is item A in document 04.

## 3. Taking a logical backup (any time, read-only, no Docker)

Needs Node installed, the repository, and the Supabase command line logged in to the owner's account (`npx supabase login`).

```powershell
node scripts/prod-backup.mjs --ref ctvnujodzwxbbtjwcogg --out "C:\Users\<you>\Desktop\skm-backups\prod-ctvnujodzwxbbtjwcogg-<date>"
```

It refuses a folder inside the repository, runs only read-only queries, saves every table as JSON, a schema catalogue and a `MANIFEST.json`
with row counts and SHA-256 hashes. Check the printed row counts look right. Do it: before any release, and weekly while the platform has no
managed backups. Protect the folder (it is a secret).

## 4. Files (Storage) backup

When lessons or slips exist: in the Supabase dashboard (Storage → each bucket) download the folders, or ask a developer to run a storage
export with the service key. Buckets: `payment-slips` (private), `lesson-files` (private), `avatars` (private), `public-media` (public gallery images). Keep the copy with the database backup.

## 5. Proving a backup works (restore rehearsal)

Run, from the repository:

```powershell
$env:BACKUP_DIR = "C:\path\to\the\backup"
node node_modules/vitest/vitest.mjs run tests/ops/prod-restore-rehearsal.test.ts
```

It checks file hashes, restores every table into an isolated in-memory database, checks counts and consistency, and applies the migrations to the
copy. **Passing proves the data is recoverable into the application's schema.** It does not restore Supabase's Auth or Storage services themselves.

## 6. Recovering

| Situation                          | Do this                                                                                                                                                                                                                           |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A bad release                      | Revert the code first: `git revert <merge commit>`, push, wait for Vercel. The database is backward compatible with the previous release                                                                                          |
| A bad database change              | Run the matching `supabase/rollbacks/*.down.sql` in reverse order inside a transaction (each refuses if it would lose data). Never edit applied migrations                                                                        |
| Rows deleted or damaged            | Restore the affected tables' rows from the latest backup JSON into `public` (insert `overriding system value`, then reset identity sequences: the rehearsal test shows exactly how). Do this with a developer and on a copy first |
| Lost Auth accounts (very unlikely) | Recreate users from `auth.users.json` through the Auth admin API using the saved ids, then re-link profiles                                                                                                                       |
| Production database lost           | Create a new Supabase project, apply `supabase/migrations/` in order (`npx supabase db push`), restore the data as above, update the three Supabase variables in Vercel, update Google/Auth redirect URLs, redeploy               |

Never run a rollback, restore, or `db push` against production without checking the project reference first:
`node scripts/check-linked-project.mjs --expect <ref>` or the explicit `--remote=<ref>` flag.

## 7. Routine

| When                                    | Task                                                                                                                  |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Weekly (until managed backups exist)    | Logical backup (section 3), copy off the machine                                                                      |
| Before every release                    | Backup + restore rehearsal                                                                                            |
| Monthly                                 | Test that the backup file opens and the manifest hashes match; check the Supabase dashboard shows the project healthy |
| After the first real files are uploaded | Start the storage backup (section 4)                                                                                  |
