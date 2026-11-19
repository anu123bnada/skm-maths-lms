# Agent 08: Public website hand-off

Status: **ready to merge** (SEO slice only; the site itself was already built).

Worktree note: this session ran on branch `claude/math-academy-website-309da8`, not
`agent/08-public-website`. Merge this branch, or cherry-pick the commit onto the agent branch.

## Audit result

Homepage, teacher intro (about), Grades 6–11 classes, timetable, registration/login CTAs, fee
display on class cards, results/testimonials, gallery, FAQ, contact form, header/footer, sitemap,
robots and OG image already existed and read live CMS data (`site_settings`, classes, FAQs, etc.).
Nothing was rebuilt. Missing pieces found: structured data, and per-page Open Graph/Twitter tags
(pages inherited the home `og:url`/title).

## Built

- `src/lib/public-seo.ts` (+ tests): `pageMetadata()` keeps canonical, og:url, og:title and
  twitter tags in step on every public page; `organizationJsonLd()` builds an
  EducationalOrganization from real fields only (contact and social links are omitted when
  not set in Admin); `serializeJsonLd()` escapes `<`.
- JSON-LD injected in `src/app/(public)/layout.tsx`.
- All public pages (about, classes, classes/[grade], contact, faq, gallery, privacy, register,
  resources, results, terms, timetable) use `pageMetadata()`.

## Verified

- `prettier --check`, `eslint src`, `tsc --noEmit`, `vitest run src` (86 tests) and `npm run build`
  all pass.
- Dev server on port 3008: `/`, `/classes`, `/timetable`, `/faq`, `/contact` return 200 with the
  JSON-LD script and correct `og:url`.
- Home page at 360 px (Sinhala): no horizontal overflow, header and hero render.

## Not verified

- `npm run verify` fails here only in `tests/db/*` (PGlite worker crashes with exit code
  2147483651 on this machine); not related to these changes.
- Other pages at 360/768/1280 px, English locale, Lighthouse, and behaviour with staging data
  (no `.env.local` in this worktree, so pages showed empty states).
- Teacher photo, qualifications, logo, contact details are still placeholders: Admin must supply
  them. Nothing was invented.

## Requests

- Agent 01: `src/app/layout.tsx` root metadata hard-codes `openGraph.url: "/"`; fine for home,
  now overridden per page. Set `NEXT_PUBLIC_SITE_URL` in deployment (Agent 10) so canonical,
  sitemap and JSON-LD use the real domain.
- Agent 02: `/login` metadata could use `pageMetadata` (not changed, not my file).
- Owner: Sinhala strings still need a native-speaker check (`docs/qa/sinhala-review.md`
  is not yet written).
