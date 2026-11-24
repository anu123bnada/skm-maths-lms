# Notifications: architecture, providers and setup

Status (24 Nov 2026): the queue, worker, retry policy, settings, history and webhook verification are
built and tested against the staging database with fake providers. **No live provider has been run**:
no accounts, sender IDs or approved WhatsApp templates exist. Until they do, every channel shows
**NOT CONFIGURED** (production) or **TEST** (staging) and nothing is ever reported as sent.

## 1. How a message travels

1. An event (results published, a result corrected, staff press "Send report link") records a durable
   **job** in `notification_outbox` with only non-secret facts (kind, student, guardian, channel,
   assessment title/type, result id). It never contains a link, a code or a mark.
2. The **worker** (`src/lib/notify/worker.ts`) claims due jobs with `claim_due_notifications`
   (`FOR UPDATE SKIP LOCKED`, so two runs never take the same job), then for each job re-checks, at send
   time: channel switched on, message type switched on, the guardian's consent, the result still published,
   quiet hours (Sri Lanka time) and a per-channel rate limit (30/min). Quiet hours and rate limits only
   **defer** a job; they do not use up an attempt.
3. It creates a **fresh private report link** and renders the text in the language set in Settings, in
   memory only, then calls the channel adapter with a 15 s overall timeout.
4. Outcome: `sent`; temporary failure → back to `queued` with exponential backoff (1, 2, 4, 8, … minutes,
   max 60) until `max_attempts` (5) then `failed`; permanent failure → `failed` at once; **ambiguous**
   (timeout or 5xx from a provider without idempotency keys) → `unconfirmed` and **never retried
   automatically**, so nobody receives a message twice by accident; staff can **Resend** deliberately.
5. Provider webhooks later mark `sent` messages `delivered` or `failed`.

One-time codes (activation, report access) and activation links are different: their text contains a secret
the server holds only in memory, so they are sent once, immediately, never stored and never retried; codes
expire after 10 minutes (an expired code row is never delivered late). A guardian asks for a new code.

Idempotency: one unique key per event, guardian and channel (`marks_published:<result>:<guardian>:<channel>`;
a correction adds the edit time). Publishing twice, double clicks and duplicate jobs cannot send twice;
a manual resend is limited to one per job per minute.

## 2. Schedule

`vercel.json` calls `GET /api/cron/notifications` daily at 01:00 UTC (the only frequency every Vercel plan
accepts). Publishing and "Send report link" also run the worker immediately. For minute-level retries use
Vercel Pro (`*/5 * * * *`) or any scheduler that sends `Authorization: Bearer $CRON_SECRET` to that URL.
Set `CRON_SECRET` (at least 16 random characters); without it the endpoint answers 404.

## 3. Provider adapters (provider-independent interface)

| Channel  | Provider (default)                 | Environment variables (server only)                          |
| -------- | ---------------------------------- | ------------------------------------------------------------ |
| SMS      | Notify.lk (Sri Lanka SMS gateway)  | `NOTIFYLK_USER_ID`, `NOTIFYLK_API_KEY`, `NOTIFYLK_SENDER_ID` |
| WhatsApp | WhatsApp Business Cloud API (Meta) | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`          |
| Email    | Resend                             | `RESEND_API_KEY`, `EMAIL_FROM`                               |

Live delivery needs **`NOTIFY_LIVE=1`** and **every** variable of that channel; credentials alone change
nothing. `NOTIFY_MODE=mock` (staging only) records messages and reports them as TEST. Never set `NOTIFY_MODE`
in production. Another provider is added by writing one function with the `Adapter` signature in
`src/lib/notify/live-adapters.ts`.

Webhooks (all verified against the raw body before anything is read; otherwise 401):

| Provider | URL                             | Secret variables                                       | Check                                     |
| -------- | ------------------------------- | ------------------------------------------------------ | ----------------------------------------- |
| WhatsApp | `/api/webhooks/notify/whatsapp` | `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | `X-Hub-Signature-256` HMAC, GET challenge |
| Email    | `/api/webhooks/notify/email`    | `RESEND_WEBHOOK_SECRET`                                | Svix signature + 5-minute timestamp       |
| SMS      | `/api/webhooks/notify/sms`      | `SMS_WEBHOOK_SECRET`                                   | `X-Signature` hex HMAC                    |

The adapters follow each provider's public documentation but **have not been run against the real
services**. Expect small adjustments (Notify.lk sender ID registration, Meta template categories) when the
first real message is sent.

## 4. WhatsApp templates to submit for approval

Business-initiated WhatsApp messages must be approved templates. Names are `skm_<template>_<language>`;
`{{1}}` is the student's first name, `{{2}}` the private report link. Submit as category UTILITY:

| Name                     | Language | Text                                                          |
| ------------------------ | -------- | ------------------------------------------------------------- |
| `skm_marks_published_si` | si       | ඔබේ දරුවාගේ ({{1}}) නව ප්‍රතිඵල ප්‍රකාශ කර ඇත: {{2}}              |
| `skm_marks_published_en` | en       | New results have been published for your child ({{1}}): {{2}} |
| `skm_marks_corrected_si` | si       | ඔබේ දරුවාගේ ({{1}}) ප්‍රතිඵලයක් නිවැරදි කර ඇත: {{2}}                |
| `skm_marks_corrected_en` | en       | A result for your child ({{1}}) was corrected: {{2}}          |
| `skm_report_link_si`     | si       | ඔබේ දරුවාගේ ({{1}}) වාර්තාව බැලීමට: {{2}}                        |
| `skm_report_link_en`     | en       | View your child's ({{1}}) report: {{2}}                       |

The Sinhala wording needs a native-speaker proofread before submission. SMS and email use the same text.

## 5. Settings screen (admins) and consent

`/admin/notifications/settings`: channels on/off, daily/weekly/monthly/term papers, corrections,
message language, quiet hours, delivery status per channel (NOT CONFIGURED / TEST / LIVE), failed and
unconfirmed jobs with **Resend**, and "Run the worker now". Provider secrets are never shown or stored in
the database. Guardian consent is recorded per guardian and channel on the student profile; with no
consent a marks message is recorded as skipped ("no consent") and nothing is sent.

## 6. What is not done

Live provider runs; a per-guardian language preference (one global language today); delivery receipts for
SMS depend on the gateway offering a callback; minute-level retries need a scheduler (section 2).
