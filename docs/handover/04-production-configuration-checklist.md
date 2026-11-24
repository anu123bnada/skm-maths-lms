# Production configuration checklist (owner)

Tick each line. "Where" says which dashboard. Nothing here is done by the code; these are settings only the owner can make.
Never paste a secret key into chat, email, a screenshot or GitHub.

## A. Must do before real families use it

| ☐   | Item                                                                     | Where                                                                | Why / how to check                                                                                                                          |
| --- | ------------------------------------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| ☐   | Enter **real class details** (grade, year, days, times, venue)           | Admin → Classes                                                      | Production has 0 classes. Nothing was invented                                                                                              |
| ☐   | Enter **real fees**                                                      | Admin → Fee plans                                                    | 0 fee plans today. Invoices cannot be issued without one                                                                                    |
| ☐   | Enter **real bank details** (bank, branch, account name, account number) | Admin → Settings → payment details                                   | Students see exactly this. Double-check the account number                                                                                  |
| ☐   | Enter the **contact phone, email, address, Facebook, biography**         | Admin → Settings                                                     | Phone, email, address and Facebook were entered earlier; confirm they are right                                                             |
| ☐   | Upload **one real lesson** (PDF, optional video link)                    | Admin → Lessons                                                      | First real test of paid-lesson access                                                                                                       |
| ☐   | **Disable email sign-up** in Supabase                                    | Supabase (production) → Authentication → Sign In / Providers → Email | Students should use Google or an activation link, not self-registered passwords. Keep **Google** on                                         |
| ☐   | Confirm the **site URL and redirect URLs**                               | Supabase → Authentication → URL Configuration                        | Site URL `https://skm-maths-lms.vercel.app`; redirect `https://skm-maths-lms.vercel.app/auth/callback` (already working for Google sign-in) |
| ☐   | Turn on **daily backups** (paid plan)                                    | Supabase → Project Settings → Database → Backups                     | There is **no managed backup** today. See document 07                                                                                       |
| ☐   | Move off Vercel Hobby for a business site                                | Vercel → Settings → Billing                                          | Hobby is for non-commercial use (document 05)                                                                                               |

## B. Vercel environment variables (Project → Settings → Environment Variables, Production)

| Variable                                                                                  | Value                                               | Rule                                                                                                      |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                                                                    | `https://skm-maths-lms.vercel.app`                  | Must be the canonical address; activation and report links are built from it                              |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | the **production** project (`ctvnujodzwxbbtjwcogg`) | Already set. The secret key is server-only: never prefix with `NEXT_PUBLIC_`                              |
| `CRON_SECRET`                                                                             | 16+ random characters                               | **Set this.** Without it the worker endpoint refuses everyone                                             |
| `NOTIFY_MODE`                                                                             | **must not exist**                                  | Staging-only test mode. If present on production, messages would be reported as "sent" to a fake provider |
| `NOTIFY_LIVE`                                                                             | **must not exist** until providers are ready        | The single switch for real messages                                                                       |
| Provider keys                                                                             | **must not exist** until providers are ready        | See section D                                                                                             |

Check: after any change, open Admin → Notifications → Notification settings. All three channels must read **NOT CONFIGURED**
until you deliberately turn messaging on.

## C. GitHub (repository → Settings → Secrets and variables → Actions)

| ☐   | Secret              | Value                                                     |
| --- | ------------------- | --------------------------------------------------------- |
| ☐   | `NOTIFY_WORKER_URL` | `https://skm-maths-lms.vercel.app/api/cron/notifications` |
| ☐   | `CRON_SECRET`       | the same value as on Vercel                               |

Until both exist the 15-minute worker workflow does nothing. Vercel's own cron runs once a day.

## D. Turning on messaging (later, only when ready)

Needs accounts, a registered sender ID and approved WhatsApp templates (texts in `docs/notifications.md`). Then, on Vercel,
add the variables of one channel at a time and finally `NOTIFY_LIVE=1`:

| Channel  | Provider                | Variables                                                                                                   |
| -------- | ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| SMS      | Notify.lk               | `NOTIFYLK_USER_ID`, `NOTIFYLK_API_KEY`, `NOTIFYLK_SENDER_ID`                                                |
| WhatsApp | Meta WhatsApp Cloud API | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` |
| Email    | Resend                  | `RESEND_API_KEY`, `EMAIL_FROM`, `RESEND_WEBHOOK_SECRET`                                                     |

First real message: send to **your own** phone only, then check the delivery history. These adapters have **never been run against
the real services**, so expect small adjustments. **SMS is the one that unlocks guardian activation and report codes.**

## E. Accounts and people

| ☐   | Item                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ☐   | Two admin-capable people if possible (the teacher and one trusted helper), so one lost Google account is not a lockout. Add via Admin → Staff and roles. Only the owner should be able to grant admin |
| ☐   | The Supabase, Vercel, GitHub and Google accounts use two-step verification and a recovery email/phone you control                                                                                     |
| ☐   | Record who holds each account (document 10, section 9)                                                                                                                                                |

## F. Smoke check after any change

`https://skm-maths-lms.vercel.app/api/health?deep=1` shows `"status":"ok"` and the deployed `commit`. Public pages load; `/admin`
asks you to sign in.
