# Connecting a Supabase staging project

**Status (Phase 4):** not connected. No Supabase credentials were available, and Docker was not
running, so nothing in this repository has yet run against a real Supabase project. Everything
below is what you need to do; the steps marked **(you)** need your accounts and cannot be done
from code.

Allow about an hour for the first setup.

## 1. Create the project (you)

1. At [supabase.com](https://supabase.com), create a project named e.g. `skm-staging`.
   Region: **Singapore (ap-southeast-1)** is the closest to Sri Lanka.
2. Save the database password in a password manager.
3. **Project Settings → API**: copy the **Project URL**, the **publishable** key and the
   **secret** key.

## 2. Local environment (you)

```bash
cp .env.example .env.local
```

Fill in `.env.local`:

| Variable                               | Value                                                          | Notes                                                                 |
| -------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Project URL                                                    | Public                                                                |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key                                                | Public: safe in the browser, RLS protects data                        |
| `SUPABASE_SECRET_KEY`                  | Secret key                                                     | **Server only.** Never commit it, never prefix it with `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SITE_URL`                 | `http://localhost:3000` locally; the staging URL when deployed | Used for redirects and metadata                                       |

`.env.local` is git-ignored. The secret key is used only by the contact-form server action
(`src/lib/supabase/admin.ts`, marked `server-only`); a build check confirms it does not reach the
browser bundle (see section 8).

## 3. Apply migrations and seed data

With the Supabase CLI (it is not installed in this repository; `npx` downloads it):

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <your-project-ref>
```

```bash
npx supabase db push
```

This applies the 10 files in `supabase/migrations/` in order. Then run `supabase/seed.sql` once in
**SQL Editor** (it is safe to re-run). It creates Grades 6–11, the 2027 academic year and
placeholder settings.

Without the CLI: paste each migration file into the SQL Editor, in filename order, then the seed.

## 4. Google sign-in (you)

The app signs in with Google only (Supabase Auth, PKCE). There is no password or email sign-in.

1. In [Google Cloud Console](https://console.cloud.google.com): create a project, then
   **APIs & Services → OAuth consent screen**: External, app name "Supun Karunarathne
   Mathematics", your support email, scopes `email`, `profile`, `openid`. While the app is in
   "Testing", add the Google accounts you will test with as test users (otherwise Google shows
   "access blocked").
2. **Credentials → Create credentials → OAuth client ID** → Web application.
   - Authorised redirect URI (exactly one, Supabase's):
     `https://<your-project-ref>.supabase.co/auth/v1/callback`
   - No JavaScript origins are needed.
3. In Supabase **Authentication → Sign In / Providers → Google**: enable it and paste the client
   ID and client secret. Never paste the secret anywhere else (chat, code, `.env.local`).
4. In Supabase **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000` (later the staging, then production URL)
   - Redirect URLs, one per line (each agent's dev port plus the deployed sites):
     ```
     http://localhost:3000/auth/callback
     http://localhost:3002/auth/callback
     http://localhost:3003/auth/callback
     http://localhost:3004/auth/callback
     http://localhost:3005/auth/callback
     http://localhost:3006/auth/callback
     http://localhost:3007/auth/callback
     http://localhost:3008/auth/callback
     http://localhost:3009/auth/callback
     http://localhost:3010/auth/callback
     https://<staging-domain>/auth/callback
     ```
     The callback URL carries a `?next=` path, which Supabase allows as long as the part before
     `?` matches. If a port is missing, Supabase silently sends you to the Site URL instead.
5. Under **Sign In / Providers → Email**, turn the Email provider off (or at least turn off
   "Allow new users to sign up"). The app offers only Google, and leaving email sign-up on lets
   anyone create an account through the API.
6. Check: `npm run verify:staging` should no longer report Google as disabled, and opening
   `http://localhost:3002/login` → **Continue with Google** should reach Google's account chooser.

### What a sign-in does

`/login` → Google → Supabase → `/auth/callback?code=…` → the code is exchanged for a session
cookie → the profile is read → students go to `/student` (first time: `/student/onboarding`),
staff and admins to `/admin`. A new Google account always becomes a `student`; the role is never
taken from Google or user metadata.

Errors shown on `/login`, in Sinhala and English:

| `?error=`     | When                                                                   |
| ------------- | ---------------------------------------------------------------------- |
| `cancelled`   | The user pressed Cancel on Google's consent screen                     |
| `expired`     | A portal page was opened with a session cookie that no longer verifies |
| `deactivated` | The account's `is_active` is false; the session is signed out          |
| `profile`     | Signed in, but no profile row exists (the signup trigger failed)       |
| `auth`        | Anything else (bad or reused code, Supabase unreachable)               |

## 5. First admin (you)

The first admin is created once, by the project owner, from the Supabase SQL editor. There is no
way to become admin through the app, the API or a profile field: `profiles.role` and
`profiles.is_active` can be changed only by an existing active admin (column guard), and the
last active admin can never be demoted, deactivated or deleted (trigger, migration `a02`).

1. Run the app and sign in with Google once with the owner's account. You land on the student
   registration form. Do not fill it in.
2. In **SQL Editor** (it runs as `postgres`), with that account's email:

```sql
select private.bootstrap_first_admin('owner@example.com');
```

It returns the account's id. It refuses if the email has not signed in yet
(`bootstrap_user_not_found`) or if an active admin already exists
(`bootstrap_admin_exists`). It cannot be called through the API. The change is in the audit
log.

3. Reload: you now land in the admin portal. Check that `/admin/staff` opens.
4. Every later staff member or admin: they sign in with Google once, then an admin adds them on
   **Admin → Staff & roles** by email. The same screen demotes, deactivates and reactivates
   accounts. You cannot change your own account there; ask another admin.

If the only admin ever loses access to their Google account, the owner promotes a new account in
the SQL editor (`update public.profiles set role = 'admin', is_active = true where email = '…';`,
which works there because the SQL editor is not an API role), then deactivates the old one on
`/admin/staff`.

## 6. Automated checks

```bash
node --env-file=.env.local scripts/verify-staging.mjs
```

Read-only. It checks seed data, that the latest migration is applied, that anonymous visitors are
refused on private tables and functions, that drafts are hidden, that the four storage buckets
exist with the right public/private setting, that Google sign-in is enabled, and which public
settings still say `PLACEHOLDER`. It exits with 1 if anything fails.

## 7. Manual test script

Use two Google accounts: **A** (admin) and **S** (a student test account). Tick each line.

**Public site, signed out**

- [ ] Home, Classes, a grade page, Timetable, Results, Resources, Contact, FAQ, Gallery load.
- [ ] `/student` and `/admin` redirect to sign-in.

**Admin (A)**

- [ ] Settings: save a biography, phone and email → they appear on About, Contact and the footer.
- [ ] Classes: add a venue; create a Grade 10 class; add two sessions; publish → it appears on
      `/classes/10` and `/timetable`.
- [ ] Fee plans: add a monthly fee → the class shows the fee.
- [ ] Website content: add and publish an FAQ; add a testimonial without consent and try to
      publish (refused); record consent, publish.
- [ ] Gallery: upload a JPEG under 5 MB → it appears on `/gallery`; upload a 6 MB file (refused);
      delete the photo → check in **Storage → public-media** that the file is gone.
- [ ] Contact form (signed out, another browser): send a message → it appears under Messages.

**Student (S)**

- [ ] Sign in with Google → redirected to registration.
- [ ] Submit with consent boxes unticked → refused with messages in Sinhala (and English after
      switching language).
- [ ] Complete registration → dashboard says "awaiting approval".
- [ ] Browse classes → request the Grade 10 class → status "Requested". Cancel → request again.
- [ ] Visit `/admin` → redirected back to the student portal.

**Admin (A) again**

- [ ] Students: S appears; search by name and phone; filter by grade.
- [ ] Open S: set status Active, give an admission number, add a note; the audit trail shows the
      changes.
- [ ] Enrolments → Requests: approve S with an end date → S's dashboard shows the class and the
      weekly sessions; My classes shows the history.

**Staff role** (promote a third account to `staff`)

- [ ] Fee plans and Settings are not in the menu, and opening them redirects to `/admin`.

## 8. Credential exposure check

Already automated locally: `npm run build` with a dummy `SUPABASE_SECRET_KEY`, then a search of
`.next/static` (everything sent to browsers) for that value. Result in Phase 4: **not found**.
Repeat it on the staging deployment by searching the browser's loaded scripts for the first
characters of your real secret key; there should be no match.

## 9. Before production

- Separate production project; never point production at staging data.
- Replace every `PLACEHOLDER`; have the privacy policy and terms reviewed.
- Configure custom SMTP if you enable email of any kind.
- Turn on Point-in-Time Recovery or scheduled backups.
- Publish the Google OAuth consent screen (move it out of "Testing").
