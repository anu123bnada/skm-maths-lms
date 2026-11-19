# Agent 08: Public website hand-off

Status: **ready to merge** (quality pass 2). Branch `claude/math-academy-website-309da8`
(not `agent/08-public-website`; merge this branch or cherry-pick its commits).
First pass: `980b2b5` (JSON-LD, per-page Open Graph).

## Changes in this pass

- **Mobile overflow fixed**: `/timetable` (and any page using `GradeFilter`) widened the whole
  page at 360 px (+51 to +86 px) because the chips' `sr-only` spans escaped the scrolling nav.
  The nav is now `relative`.
- **robots / indexing**: `isIndexable()` in `src/lib/public-seo.ts`. Only a real production
  deployment is indexable (`VERCEL_ENV=production`, or `NODE_ENV=production` when `VERCEL_ENV` is
  unset, and `NEXT_PUBLIC_SITE_URL` not localhost). Everywhere else `robots.txt` is `Disallow: /`
  and public pages send `noindex, nofollow`. Verified locally (`robots.txt`, `<meta robots>`).
- **Teacher details are now CMS-driven** (nothing invented, empty states stay):
  `site_settings` keys `teacher.qualifications` (array of strings or `{en, si}`) and
  `teacher.photo` (path inside the public `public-media` bucket) are read by `getSiteInfo()`;
  About page and home hero use `TeacherPortrait` (real photo with alt text, else the placeholder).
- **WhatsApp number** in the footer is a `wa.me` link when the number is plausible.
- **Accessibility**: footer links now have >= 24 px tap height; footer heading and copyright
  contrast raised (4.49:1 -> above 4.5:1).
- Tests: 91 unit tests pass (new: indexing rule, WhatsApp link, qualifications, media path).

## Verified

- `tsc`, `eslint src`, `prettier --check`, `vitest run src`, `npm run build` pass.
- Automated headless-Chrome audit (CDP) of `/ /about /classes /classes/10 /timetable /results
/gallery /resources /faq /contact /register /login /privacy /terms /nope` at 360, 768 and 1280 px
  in Sinhala and English: exactly one `h1` per page, no images without `alt`, no unnamed controls,
  no horizontal overflow except the timetable bug above (fixed and re-checked at 360 px).
- Every internal link found on `/ /about /classes /faq /contact /register /timetable` returns 200.
  `/classes/12` and unknown routes return 404.
- Sitemap and canonical URLs list the public routes (`/login` is excluded).
- Lighthouse 12, mobile emulation, production build on :3008: accessibility 96, best practices 100,
  SEO 66 (only failure `is-crawlable`, intentional because localhost is noindex).
  Performance 59 (`/`) and 65 (`/timetable`): LCP 3.7-3.9 s, TBT 1.3-2.1 s, CLS 0, total 426 KiB.
  This is measured under 4x CPU throttle on a busy Windows machine and the LCP is the header
  brand text waiting on the Sinhala web font (127 KB), so treat it as indicative; re-run on the
  deployed site. Remaining contrast hits were a header measurement artefact (header is
  dark over the hero in screenshots) and the footer headings now fixed.
- JSON-LD fields: name, url, description, founder name (from the project's own name), country,
  and email/phone/address/social only when set in Admin.

## Not verified

- Real staging data: this worktree has no `.env.local`, so classes, fees, timetable, testimonials,
  gallery, FAQs and results were seen as empty states only. Run `/` `/classes` `/timetable`
  `/gallery` `/results` `/faq` again with data at 360/768/1280 px.
- The contact form submit, registration and Google sign-in flows (owned by 02 / need staging).
- Keyboard/screen-reader walk-through beyond the automated checks.
- Open Graph image text is English only by design (renderer has no Sinhala glyphs).
- `npm run verify`: `tests/db/*` PGlite workers crash on this machine (exit 2147483651); unrelated.

## PLACEHOLDER / missing real content (needs the owner, via Agent 04 and 01)

| Item                                                          | Where it comes from                                      | Status                                |
| ------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------- |
| Teacher biography (en/si)                                     | `site_settings.teacher.bio`                              | seed says PLACEHOLDER -> empty state  |
| Teacher qualifications                                        | `site_settings.teacher.qualifications` (new)             | no admin field yet                    |
| Teacher photo                                                 | `site_settings.teacher.photo` (new, `public-media` path) | no admin upload yet                   |
| Phone, WhatsApp, email                                        | `site_settings.contact.*`                                | seed PLACEHOLDER                      |
| Address                                                       | `site_settings.contact.address`                          | not in seed, no admin field confirmed |
| YouTube / Facebook                                            | `site_settings.social.*`                                 | seed PLACEHOLDER                      |
| Results highlights, free resources                            | `results.highlights`, `resources.free`                   | empty                                 |
| Classes, schedules, venues, fees, FAQs, testimonials, gallery | admin tables                                             | must be created via Admin             |
| Logo                                                          | `site.logoSrc` (wordmark used)                           | not provided                          |
| Bank details                                                  | not shown publicly (`is_public=false`)                   | correct                               |

## Requests

- **Agent 04**: add Admin settings fields for `teacher.qualifications` (list, en/si), `teacher.photo`
  (upload to `public-media`, store the object path) and `contact.address`. Public side is ready.
- **Agent 01**: (1) ask the owner for the items in the table above; (2) root `layout.tsx`: consider
  `display: "swap"` plus a Sinhala font subset/preload to cut LCP; (3) set `NEXT_PUBLIC_SITE_URL`
  to the real domain; `VERCEL_ENV` is relied on to tell production from staging.
- **Agent 10**: make sure staging is NOT `VERCEL_ENV=production` (or its URL is localhost-like),
  or it will be indexable.
- **Agent 02**: `/login` metadata could use `pageMetadata()`.
- **Agent 09**: Sinhala copy still needs native-speaker review (all `si` strings in
  `src/i18n/dictionaries.ts`, esp. hero, about, FAQ, footer, timetable day names); `docs/qa` is yours.
