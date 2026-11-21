# Deployment, operations and rollback

Owner: Agent 10. Final production deployment is performed with Agent 01 (release lead).
Release target: **Sunday 22 November 2026, 08:00 Sri Lanka time (02:30 UTC)**.
Gate G5 (release plan) is the checklist in section 10 of this file.

**Rules:** only `main` is deployed to production. Feature branches get Vercel _preview_
deployments only. No key value is ever written in this repository, in chat or in a screenshot.
Items marked **(you)** need the owner's accounts.

## 1. Architecture

```
Browser ── HTTPS ──► Vercel (Next.js 16, region sin1) ──► Supabase production project (Singapore)
                          │                                   ├─ Postgres + RLS (the security boundary)
                          │                                   ├─ Auth (Google OAuth)
                          │                                   └─ Storage (4 buckets)
                          └─ Runtime logs / log drain / uptime monitor hit /api/health
```

Two Supabase projects, never shared: **staging** (`guppmkgohsmzgcyefzti`, used by previews and
the staging deployment) and **production** (new, created in section 3).

## 2. Hosting on Vercel (you, ~30 min)

1. Create a **private** GitHub repository; Agent 01 / the user adds the remote and pushes
   `main` (AGENTS.md: agents do not push).
2. Vercel → Add New Project → import the repository. Framework preset: Next.js (detected).
   Settings are in `vercel.json` (install `npm ci`, build `npm run build`, region `sin1`,
   HSTS header). Node version comes from `.nvmrc` (24); also set Project Settings → Node.js
   Version to 24.x.
3. **Production Branch = `main`**. Turn on _Deployment Protection_ for previews (Vercel
   Authentication) so unfinished work and staging data are not public.
4. Add the **staging** alias: Vercel → Domains → add `staging.<domain>` and assign it to
   the `main` branch of an _Preview_-environment, or run a second Vercel project `skm-staging`
   on the same repository whose production branch is `staging`. Simplest: one project, staging
   = Preview environment with branch `staging` (create the branch from `main` when needed).
5. Do **not** enable "Automatically deploy on every push to production" without CI: in
   Settings → Git, enable **Require checks to pass** (the `CI / check` job) before the
   production deployment, or use the Promote flow in section 7.

## 3. Environment variables

Set in Vercel → Settings → Environment Variables. Scope each row exactly as shown.
Verify before deploying with `node --env-file=<file> scripts/deploy-check-env.mjs --target production`
(prints names and PASS/FAIL, never values).

| Variable                               | Production                         | Preview + staging       | Development             | Exposure              |
| -------------------------------------- | ---------------------------------- | ----------------------- | ----------------------- | --------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | production project origin          | staging project origin  | local/CLI               | Public (bare origin)  |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | production publishable key         | staging publishable key | local                   | Public (RLS protects) |
| `SUPABASE_SECRET_KEY`                  | production secret key, _Sensitive_ | staging secret key      | local                   | **Server only**       |
| `NEXT_PUBLIC_SITE_URL`                 | `https://<domain>` (no slash)      | the staging URL         | `http://localhost:3000` | Public                |

Rules:

- `NEXT_PUBLIC_*` values are inlined into the browser bundle **at build time**. After changing
  one, **redeploy** (an env change alone does not rebuild).
- Mark `SUPABASE_SECRET_KEY` as _Sensitive_ and never give it a `NEXT_PUBLIC_` prefix. CI
  builds with a dummy secret and `scripts/deploy-secret-scan.mjs` fails the build if it appears
  in `.next/static`. `/api/health` reports only whether it is set.
- Production and staging must never share keys. `deploy-check-env.mjs` rejects a production
  URL on localhost or `*.vercel.app`.
- Rotate the secret key (Supabase → Settings → API → new secret key → update Vercel →
  redeploy → revoke the old one) if it was ever pasted anywhere.

## 4. Supabase production project

1. **(you)** Create project `skm-production`, region **Singapore (ap-southeast-1)**, strong
   database password in a password manager. Plan: **Pro** (needed for daily backups and PITR;
   the free plan has no restore guarantees).
2. Apply migrations (**Agent 01 only**, per AGENTS.md 4.1): `npx supabase link --project-ref
<prod-ref>`, `npx supabase db push`, then `npm run check:migrations -- --lock`. Run
   `supabase/seed.production.sql` once (**never `seed.sql`**: it publishes PLACEHOLDER settings; see `docs/production-migration-runbook.md`). Run
   `verify:staging` against production with a production env file; it is read-only.
3. Authentication → Providers → Email: **disable sign-ups** (the app offers Google only).
   Authentication → Rate Limits: keep defaults or tighter.
4. Authentication → URL Configuration:
   - Site URL: `https://<domain>`
   - Redirect URLs: `https://<domain>/auth/callback` (add `https://www.<domain>/auth/callback`
     if www is used). **No** localhost or `*.vercel.app` entries in production.
5. API settings: confirm the `public` schema is the only exposed schema (the `private`
   schema must not be exposed); Network restrictions are optional.
6. First admin: sign in once with Google (do not fill in registration), then Agent 01 runs
   `select private.bootstrap_first_admin('<email>')` (audited; refuses once an admin exists;
   see `docs/production-migration-runbook.md` step 7). Do not edit `profiles` by hand.

### Storage (secure configuration)

Created by migration `20261117000900_storage.sql`; confirm in the dashboard after `db push`:

| Bucket          | Public | Limit / types | Access rule                                             |
| --------------- | ------ | ------------- | ------------------------------------------------------- |
| `public-media`  | yes    | 5 MB images   | read by anyone; write staff only                        |
| `avatars`       | no     | per migration | owner folder `<uid>/…`; staff read                      |
| `payment-slips` | **no** | per migration | owner folder `<uid>/…`; staff read/verify               |
| `lesson-files`  | **no** | per migration | staff write; students via signed URL after access check |

Checks: `payment-slips` and `lesson-files` are **private**; no policy grants `anon` access to
them; signed URLs are short-lived; `public-media` is the only public bucket. Agent 09 tests
storage access (gate G4).

## 5. Google OAuth for production (you)

1. Google Cloud Console → APIs & Services → OAuth consent screen: set **Publishing status =
   In production** (otherwise only listed test users can sign in and tokens expire after 7
   days). Scopes `openid`, `email`, `profile` only (no verification review needed for these).
   Add the privacy policy and terms URLs on the production domain and the **authorised
   domain**; the domain must be verified in Google Search Console.
2. Credentials → OAuth client (Web). Use a **separate client for production**.
   - Authorised JavaScript origins: `https://<domain>`
   - Authorised redirect URI: `https://<prod-ref>.supabase.co/auth/v1/callback`
     (this is Supabase's callback, not the site's).
3. Supabase production → Authentication → Providers → Google: paste that client's ID and secret.
4. Supabase URL Configuration as in section 4.4. The app's own `/auth/callback` receives the
   code from Supabase.
5. Test with a non-admin Google account that is **not** a listed test user.

If the consent screen shows "unverified app" for a few days, sign-in still works for the
basic scopes; the warning is cosmetic.

## 6. Domain and HTTPS (you)

External requirement: **domain ownership and DNS access are not known yet** (release plan
decision 5).

1. Vercel → Domains → add `<domain>` and `www.<domain>`; choose which is canonical (the other
   redirects with a permanent redirect).
2. At the registrar, add the records Vercel shows (apex `A 76.76.21.21`, `www CNAME
cname.vercel-dns.com`, or Vercel's current values on screen). A `.lk` domain is registered
   through LK Domain Registry resellers; allow time for DNS.
3. HTTPS certificates are issued automatically by Vercel once DNS resolves. HSTS is sent by
   `vercel.json`. Only after HTTPS works for a week consider adding `; preload`.
4. Set `NEXT_PUBLIC_SITE_URL` to the canonical `https://` origin and **redeploy**
   (sitemap, robots, canonical links and auth redirects use it).
5. Until the domain is ready, the app can launch on the `*.vercel.app` URL; set the OAuth
   redirect and `NEXT_PUBLIC_SITE_URL` to match and change them at cut-over.

## 7. Deploy procedure (reproducible)

Preconditions: gates G2–G4 have evidence; Agent 01 has merged the agreed branches into
`main`; migrations are applied and locked on **production** Supabase _before_ the code that
needs them is promoted (migrations are additive; never destructive in the same release).

```text
1. git checkout main && git pull        (Agent 01's folder)
2. npm ci && npm run verify             must be green
3. CI green on the commit in GitHub     (CI / check, includes secret scan and audit)
4. node --env-file=<prod env file> scripts/deploy-check-env.mjs --target production
5. Agent 01: supabase db push (prod) → npm run check:migrations -- --lock → seed once (supabase/seed.production.sql, NOT seed.sql; see docs/production-migration-runbook.md)
6. Vercel deploys main. Open the deployment URL from the Vercel dashboard (not the domain yet).
7. node scripts/deploy-smoke.mjs https://<that-deployment-url> --expect-commit <sha7>
8. Promote / assign the domain; run the same smoke test on https://<domain>
9. Manual flows (section 9), then tag: git tag -a release-2026-11-22 -m "Production release"
```

The smoke test is also runnable from GitHub (Actions → Deployment smoke test) and runs
every 30 minutes against the repository variable `PRODUCTION_URL` as an uptime check.

Preview deployments: automatic per branch/PR, pointing at **staging** data; protected by Vercel
login. Never point a preview at the production Supabase project.

## 8. Health checks, monitoring and alerts

- `GET /api/health`: liveness, no dependencies, returns `{status, commit, env}`.
- `GET /api/health?deep=1`: also checks Supabase Auth is reachable and the server secret is
  configured; returns **503** when degraded. Never returns key values.
- **Uptime monitor (you, free):** UptimeRobot or Better Stack, HTTPS keyword monitor on
  `https://<domain>/api/health?deep=1` every 5 minutes, alert by email/SMS to the owner and Agent 01.
  Add a second monitor on `/`.
- **Error monitoring:** `src/instrumentation.ts` writes one structured JSON line
  (`event: "request_error"`, digest, route, path, commit; no headers, cookies or bodies) for every
  unhandled server error. View in Vercel → Logs (filter `request_error`); set a Vercel
  alert / log drain for the same. Client-side errors are not captured. **Upgrade path (needs
  01 for `package.json`):** `npm i @sentry/nextjs`, wrap `next.config.ts`, call
  `Sentry.captureRequestError` from `onRequestError`; set `SENTRY_DSN` (public) and
  `SENTRY_AUTH_TOKEN` (build-only, Sensitive). Not enabled now to avoid an unreviewed
  dependency and a third-party data processor holding student information before launch.
- Supabase dashboard: Reports (API errors, DB CPU/disk), Auth logs; enable email alerts for
  disk and CPU.
- Vercel: Spend Management and usage alerts on.

## 9. Production smoke checklist

Automated: `node scripts/deploy-smoke.mjs https://<domain>` (HTTPS redirect, health, ten
public pages, portals redirect to `/login`, security headers, robots/sitemap not pointing at
localhost, no `PLACEHOLDER` text, no secret-shaped strings).

Manual (needs real accounts; Agent 09 owns the full E2E in `docs/qa/`):

- [ ] Sign in with Google as the admin → admin portal; sign out.
- [ ] Sign in as a fresh student Google account → onboarding → student portal.
- [ ] Student cannot open `/admin` (redirected) and cannot read another student's data.
- [ ] Staff uploads a gallery image → visible on `/gallery`; a 6 MB file is refused.
- [ ] Student uploads a payment slip (private bucket) → staff can see it, another student cannot.
- [ ] Contact form submits (needs `SUPABASE_SECRET_KEY` on the server).
- [ ] Sinhala and English both render at phone width.
- [ ] Remove all test data created for the smoke test, **only** items named `TEST …`.

## 10. Backup and recovery plan

| Data                               | Protection                                                                                   | Restore                                                                         |
| ---------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Postgres (profiles, billing, etc.) | Supabase **Pro daily backups (7 days)**; enable **PITR add-on** (recommended: payments data) | Dashboard → Database → Backups → Restore (restores the whole project; downtime) |
| Storage objects (slips, lessons)   | **Not** in database backups. Weekly copy of the private buckets (see below)                  | Re-upload from the copy                                                         |
| Code                               | GitHub (private repo) + tags                                                                 | Redeploy a tag                                                                  |
| Configuration                      | This document + Vercel env export (names only)                                               | Re-enter from the password manager                                              |
| Secrets                            | Password manager (owner), never the repo                                                     | Rotate (section 3)                                                              |

Procedures:

1. **Weekly logical dump (owner or Agent 10, Sundays):** `npx supabase db dump --linked -f
backup-$(date +%F).sql` (and `--data-only`), stored encrypted outside the repository
   (never commit a dump: it contains personal data of minors).
2. **Storage copy:** Supabase CLI `supabase storage cp -r ss:///payment-slips ./backup/payment-slips --linked`
   (and `lesson-files`), same handling.
3. **Restore drill before launch (staging):** restore a staging backup into a scratch project,
   run `verify:staging` against it. Record the date and the time it took here:
   `Restore drill: ____ (not yet done)`.
4. **Targets:** RPO ≤ 24 h (≤ 2 min with PITR); RTO ≤ 2 h.
5. **Accidental data loss:** stop writes (put up the maintenance step in section 11), restore
   to a point just before the incident into a **new** project, copy the lost rows back with
   SQL, re-verify, do not overwrite production blindly.

## 11. Rollback

**Code only (most cases, ~2 min):** Vercel → Deployments → pick the last good production
deployment → ⋯ → **Promote to Production** (or `vercel rollback`). Then run
`node scripts/deploy-smoke.mjs https://<domain> --expect-commit <that sha>`. Env var changes are
not rolled back by this; restore them by hand if they caused the incident.

**Database:** migrations are forward-only and must be backwards compatible with the previous
release (add columns/tables; never rename/drop in the same release), so rolling back code is
safe without touching data. If a migration itself is faulty: write a new corrective migration
(`<UTC timestamp>_a10_fix_<name>.sql`), have Agent 01 apply it. Never edit an applied migration
and never run `supabase db reset` or `migration repair` on production. For destructive damage,
use section 10 step 5.

**Emergency stop:** Vercel → project → Settings → Deployment Protection → enable
"Standard Protection" for production, or point the domain to a static notice; the data stays
intact. Communicate to the teacher first.

**After any rollback:** note the cause and commit in `docs/handoffs/10-devops.md`; do not
re-promote the faulty commit until fixed on `main` with a new green CI.

## 12. Release-day runbook (Sun 22 Nov 2026, Sri Lanka time)

| Time (SLT)      | Step                                                                                         | Who        |
| --------------- | -------------------------------------------------------------------------------------------- | ---------- |
| Sat 20:00       | Prod Supabase created, migrations + seed applied, Google OAuth published                     | 01 + owner |
| Sat 22:00       | Prod env vars set; `deploy-check-env` green; deployment on `*.vercel.app` URL                | 10         |
| Sun 06:00       | Go / no-go on gate evidence (G3, G4, G5)                                                     | 01 + owner |
| Sun 07:00       | Smoke test automated + manual checklist on the production URL                                | 10 + 09    |
| Sun 08:00       | Domain live, monitors on, announce                                                           | owner      |
| Sun 08:00–12:00 | Watch logs and uptime; rollback criteria: sign-in failing, 5xx on health, wrong data visible | 10         |

## 13. G5 checklist (tick with date and initials)

- [ ] Separate production Supabase project (Singapore, Pro) created
- [ ] Migrations applied and `check:migrations -- --lock` clean; seed applied
- [ ] Vercel project linked to the private GitHub repo; Production Branch `main`; checks required
- [ ] Env vars set per section 3; `deploy-check-env.mjs --target production` green
- [ ] Google OAuth consent screen **In production**, production client, redirect URIs correct
- [ ] Supabase Site URL and redirect URLs are the production domain only
- [ ] Email sign-ups disabled; `public` is the only exposed schema
- [ ] Storage buckets verified private/public as in section 4
- [ ] Domain + www on HTTPS, HSTS present, `NEXT_PUBLIC_SITE_URL` = canonical origin, redeployed
- [ ] Backups confirmed (daily; PITR if purchased); first dump and restore drill recorded
- [ ] Uptime monitor and error-log alert configured
- [ ] `deploy-smoke.mjs` passes on the production URL
- [ ] Manual smoke checklist passed with real Google accounts
- [ ] Rollback steps read by Agent 01 and the owner
- [ ] Real content entered (no `PLACEHOLDER`), contact details and fees confirmed by the owner

## 14. Operational handover

| Topic              | Where                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Accounts to own    | GitHub, Vercel, Supabase (prod + staging), Google Cloud, domain registrar, uptime monitor                                                  |
| Who holds secrets  | The owner (password manager). Give Agent 01 / developers least-privilege team access                                                       |
| Routine            | Weekly: dump + storage copy, glance at Supabase usage and Vercel logs. Monthly: `npm audit`, rotate nothing unless exposed, test a restore |
| Deploying          | Section 7. Rolling back: section 11                                                                                                        |
| Adding a migration | AGENTS.md 4.1; Agent 01 applies; never from a laptop without `check:migrations`                                                            |
| Incident contacts  | Fill in: owner ______, developer ______, Supabase support, Vercel support                                                                  |

## 15. External requirements and open risks

1. **Domain ownership and DNS access** (decision 5): not confirmed. Without it launch is on a
   `*.vercel.app` URL.
2. **Production Supabase project and a paid plan** (backups, PITR): owner billing.
3. **GitHub repository and Vercel account**: owner creates; no remote exists yet.
4. **Google Cloud project, consent screen publication, domain verification**: owner.
5. **Payment merchant approval**: the app currently supports **manual bank transfer with slip
   upload**. An online gateway (e.g. PayHere) needs a merchant account approved by the
   gateway, merchant ID/secret, a registered domain and notify URL; none exists, so **no
   gateway code or keys are deployed**. If chosen later: add keys as server-only Sensitive
   variables, a webhook route with signature verification, and re-run G4.
6. **Real content** (bio, fees, contacts, class times, Sinhala proofreading): `PLACEHOLDER`
   settings fail the smoke test on purpose.
7. **Staging search indexing:** previews are behind Vercel login; `robots.ts` (Agent 08) uses
   `NEXT_PUBLIC_SITE_URL` only, so a public staging domain should additionally be password
   protected.
8. **Client-side error capture** is not in place (section 8).
9. **16 high `npm audit` advisories in dev tools** (release plan): CI audits runtime
   dependencies only; dev-tool upgrade is a separate P2 change to `package.json` (Agent 01).

## 16. Status log

- 2026-11-19: private repo `anu123bnada/skm-maths-lms` created by the owner; `main` pushed; CI
  green on GitHub. Vercel project not yet created.
- CSP (`next.config.ts`) is built from `NEXT_PUBLIC_SUPABASE_URL` **at build time**: a production
  build must have the production Supabase URL set, or browser calls to Supabase are blocked.
  `deploy-smoke.mjs` now checks the CSP is present and has no dev relaxations.
- Production needs all 18 migrations in `supabase/migrations.lock.json` applied (they are all
  applied to staging; none to production), by Agent 01 per section 7.

## 17. Production go-live commands (with the real refs)

Preconditions: owner supplies the Vercel project name and the production Supabase ref
(`<PROD_REF>`, 20 letters). Staging ref is `guppmkgohsmzgcyefzti` and must never appear in
production.

```powershell
# 1. Env audit on the production env file (names and PASS/FAIL only)
node --env-file=.env.production.local scripts/deploy-check-env.mjs --target production --expect-ref <PROD_REF> --not-ref guppmkgohsmzgcyefzti
# 2. Agent 01: database per docs/production-migration-runbook.md (production seed only)
# 3. Deploy main on Vercel with Production env vars, then smoke-test the HTTPS URL
node scripts/deploy-smoke.mjs https://<url> --production --expect-commit <sha7>
```

Robots: `robots.ts` allows `/` and hides the portals; Vercel adds `X-Robots-Tag: noindex` to
preview deployments itself, and `--production` fails the smoke test if production carries it.

### GO / NO-GO rule

GO only when ALL are true: every row of the gate table in `docs/release-blockers.md` is PASS;
`deploy-check-env` green with `--expect-ref`/`--not-ref`; 18 migrations on production and
`migration list --remote` matching; `seed.production.sql` (not `seed.sql`) applied; production
OAuth client and Supabase redirect URLs set; smoke test 100% on the HTTPS URL; monitor and
rollback path confirmed. Any missing key, wrong ref or failed gate is NO-GO.

- 2026-11-20 (evidence): the Vercel deployment `https://skm-maths-lms.vercel.app` is live on `main`
  commit `f3400f0` (health reports env `production`). `deploy-smoke.mjs --production
--expect-commit f3400f0` passed 21/21: HTTPS, `/api/health?deep=1` (production Supabase reachable,
  server secret set), ten public pages with no `PLACEHOLDER`, portals redirect to `/login`, CSP + HSTS
  - nosniff + frame deny, robots allows `/` and hides portals, sitemap uses the site URL. The CSP
    names only the production Supabase origin (`ctvnujodzwxbbtjwcogg`), so the build used production
    values.
- **Found:** Supabase production `/auth/v1/authorize?provider=google` answers
  `400 Unsupported provider: provider is not enabled`. **Google sign-in does not work on production
  until the owner enables the Google provider** (section 5). This is a launch blocker.
- Not verifiable without Vercel/Google dashboard access: Vercel env var scopes, Sensitive flag,
  Supabase Site URL/Redirect URLs, email sign-up setting, Google consent screen state.
