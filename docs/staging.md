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

1. In [Google Cloud Console](https://console.cloud.google.com): create a project, then
   **APIs & Services → OAuth consent screen**: External, app name "Supun Karunarathne
   Mathematics", your support email, scopes `email`, `profile`, `openid`. While the app is in
   "Testing", add the Google accounts you will test with as test users.
2. **Credentials → Create credentials → OAuth client ID** → Web application.
   - Authorised redirect URI: `https://<your-project-ref>.supabase.co/auth/v1/callback`
3. In Supabase **Authentication → Providers → Google**: enable it and paste the client ID and
   secret.
4. In Supabase **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000` (or the staging URL)
   - Redirect URLs: add `http://localhost:3000/auth/callback` and
     `https://<staging-domain>/auth/callback`
5. Optional: under **Providers → Email**, disable email sign-ups. The app only offers Google.

## 5. First admin (you)

1. Run the app (`npm run dev`) and sign in with Google once. You will land on the student
   registration form. Do not fill it in.
2. In the SQL Editor:

```sql
select id, email from public.profiles order by created_at desc limit 5;
```

```sql
update public.profiles set role = 'admin' where id = '<your id>';
```

3. Reload: you now land in the admin portal. Later admins and staff can be promoted the same way
   (there is no staff-management screen yet).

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
