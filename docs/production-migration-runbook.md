# Production database runbook (Agent 01)

Applies the 18 migrations in `supabase/migrations.lock.json` to the **new production** Supabase
project, seeds reference data, and creates the first admin. It is separate from staging on
purpose. Never run it against `guppmkgohsmzgcyefzti` (staging).

Needs from the owner first: the production project **ref** (20 letters; never the keys in chat),
the project created in Singapore, Google provider enabled with the production OAuth client, and
email sign-ups turned off. Keys go only into Vercel and the local `.env.production.local`
(git-ignored).

## Steps

1. **Link and prove the link.** The CLI acts on whatever it is linked to.

   ```powershell
   npx supabase link --project-ref <PRODUCTION_REF>
   node scripts/check-linked-project.mjs --expect <PRODUCTION_REF> --not guppmkgohsmzgcyefzti
   ```

   Stop if the second command prints FAIL. Read-only checks can also name the project
   explicitly (`--remote=<ref>`), which does not depend on the link.

2. **Dry run, then read the list.** It must show all 18 migrations and nothing else.

   ```powershell
   npx supabase db push --remote --dry-run
   ```

3. **Apply.** Migrations are additive; none is destructive.

   ```powershell
   npx supabase db push --remote --yes
   npx supabase migration list --remote
   ```

   Local and remote columns must match for all 18 rows.

4. **Seed reference data once** (grades 6–11, academic year 2027, no placeholder settings):

   ```powershell
   npx supabase db query --remote --yes -f supabase/seed.production.sql
   ```

   Do **not** run `supabase/seed.sql` on production: it publishes `PLACEHOLDER` site settings.

5. **Check production, read-only.** Put the production URL, publishable key and secret key in
   `.env.production.local`, then:

   ```powershell
   node --env-file=.env.production.local scripts/verify-staging.mjs
   ```

   Expect no FAIL. The script name says staging; its checks (migrations, RLS refusals, buckets,
   Google provider) apply to any project. Public settings will WARN until the teacher enters them.

6. **Deploy** (docs/deployment.md section 7): `NEXT_PUBLIC_SUPABASE_URL` must be the production URL
   **at build time** because the CSP is built from it.

7. **First admin.** The owner signs in once with Google on the production URL and does **not**
   fill in registration. Then, for the exact email the owner names:

   ```powershell
   npx supabase db query --remote --yes "select private.bootstrap_first_admin('<EMAIL>')"
   ```

   The function refuses once an admin exists. Confirm `/admin` opens, `/admin/staff` lists one admin.

8. **No test data** (run again after the teacher has entered content, before launch):

   ```powershell
   npm run verify:no-test-data
   ```

   It reads production with the secret key and fails on any standalone upper-case `TEST`,
   `placeholder`, or `test-…@example.test` data. It is expected to FAIL on staging.

9. **Teacher enters content** in Admin: Settings (bio, contact, **bank details**), classes,
   fee plans. Then `node scripts/deploy-smoke.mjs https://<url>`; it fails while any public
   setting still says `PLACEHOLDER`.

10. **Record** in `docs/release-blockers.md`: PASS / FAIL for each step with the date.

## Rollback

Code: promote the previous Vercel deployment. Database: migrations are additive, so a code
rollback needs no database change. A bad migration is fixed forward with a new migration, never
by editing an applied one.
