# Monthly operating costs

**Read this first.** Prices change and depend on plan, region and exchange rate. The figures below are published list prices as
I know them; they are **estimates to confirm on each provider's pricing page before you commit**. Items where I do not know the
price (SMS and WhatsApp per-message rates in Sri Lanka) are shown as a formula, not a number. Amounts are US dollars; convert at
the day's rate. Nothing here is a quote.

## 1. What each service is for

| Service        | Role                                                                            | Free option                                                                | Paid option                                                                           |
| -------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Vercel         | Hosts the website                                                               | Hobby: free, **for personal / non-commercial use**                         | Pro: about **$20 per user per month**                                                 |
| Supabase       | Database, logins, private files                                                 | Free: $0 but **no backups** and an inactive free project can be **paused** | Pro: about **$25 per month** (daily backups, no pausing); more only if you outgrow it |
| Domain name    | Your own web address (optional today; the site works at the vercel.app address) | n/a                                                                        | Roughly **$10-20 per year** for a .com; .lk prices differ, ask the registrar          |
| Google sign-in | "Continue with Google"                                                          | Free                                                                       | n/a                                                                                   |
| SMS            | One-time codes (needed for guardian activation and reports) and notices         | n/a                                                                        | **Per message**, see section 3                                                        |
| WhatsApp       | Report notices to guardians (optional)                                          | n/a                                                                        | **Per template message**, set by Meta, varies by country and category                 |
| Email          | Optional notices                                                                | Resend free tier is about 3,000 emails a month                             | Resend Pro about $20 a month                                                          |
| GitHub         | Code storage                                                                    | Free                                                                       | n/a                                                                                   |

## 2. Three realistic set-ups

| Set-up                               | Monthly (USD)                                                                                | Notes                                                                                                                                                                                        |
| ------------------------------------ | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Demo / pilot**                  | about **$0** (plus about $1/month if you buy a domain)                                       | Vercel Hobby + Supabase Free. Acceptable for a short pilot with a few friendly students. **Risks:** Hobby terms exclude commercial use; Supabase Free has no backups and can pause when idle |
| **B. Recommended for real students** | about **$45 per month** ($20 Vercel Pro + $25 Supabase Pro) plus the domain (about $1/month) | Backups, no pausing, commercial use allowed. Add SMS usage (section 3)                                                                                                                       |
| **C. B plus messaging**              | **$45 + SMS + optional WhatsApp/email**                                                      | Needed for guardian codes. Resend free tier usually covers email                                                                                                                             |

Storage and traffic for one teacher with a few hundred students fit comfortably in these plans (PDF notes and payment-slip photos are small).
Video is not stored here: it is a YouTube or Vimeo link, which costs nothing on this system.

## 3. SMS and WhatsApp: how to estimate

Look up your provider's current price per SMS in Sri Lanka (Notify.lk shows its rate card after you register), then:

`monthly SMS cost = messages per month × price per SMS`

| Event                                   | SMS each         | Example for 100 students                      |
| --------------------------------------- | ---------------- | --------------------------------------------- |
| Activate a login (one-time code)        | 1 (+1 if resent) | Only when a family is first set up            |
| Password reset                          | 1-2              | Occasional                                    |
| Report access (code per visit)          | 1                | A family opening the report                   |
| "Results published" notice per guardian | 1 per paper      | 100 guardians × 4 weekly papers = 400 a month |

So a class of 100 sending a notice for every weekly paper plus occasional codes is of the order of **500 SMS a month**. Multiply by the
provider's price. WhatsApp is priced per message by Meta by category (utility, authentication, marketing) and country; use Meta's
current rate card. **Reduce cost** by publishing fewer notices (Admin → Notification settings lets you switch off daily, weekly,
monthly, term or correction notices separately) and by relying on the family opening the report from one link.

## 4. What costs nothing extra

Admin accounts, any number of students and papers, Google sign-in, the installable web app, XLSX/CSV import, and all the screens.
Costs rise with: paid plan tiers, SMS and WhatsApp volume, and storage only if you upload very large files.

## 5. One-time or occasional

| Item                                      | Cost                                                                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain registration/renewal               | yearly, see section 1                                                                                                                                               |
| Native Windows / Android apps (not built) | Android Play Store developer account is a one-time fee (about $25); Windows needs a signing certificate if distributed outside the Microsoft Store. See document 08 |
| Developer time for changes after launch   | not included here                                                                                                                                                   |

## 6. Recommendation

Move to set-up **B** before real families enrol (backups matter once real payment slips and results exist), connect **one SMS
provider** (it unlocks guardian activation and report codes), and add WhatsApp only if guardians prefer it, after SMS works.
