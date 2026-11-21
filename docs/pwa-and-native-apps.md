# Installable app, Windows and Android: what exists and what does not

Status on 22 Nov 2026. The web site is the product; every client talks to the same Supabase
project, so the same authentication and RLS rules apply everywhere.

## 1. Installable web app (PWA): DELIVERED

Live at https://skm-maths-lms.vercel.app (commit `a39880c` and later).

| Piece                                                            | Where                                             |
| ---------------------------------------------------------------- | ------------------------------------------------- |
| Web app manifest (name, standalone display, icons, theme)        | `src/app/manifest.ts`                             |
| Icons 192/512, maskable 512, Apple touch icon (the brand Σ tile) | `public/icons/`, `scripts/generate-pwa-icons.mjs` |
| Minimal service worker (offline page only)                       | `public/sw.js`, `public/offline.html`             |
| Registration (production only)                                   | `src/components/site/pwa-register.tsx`            |
| Safety tests                                                     | `tests/security/pwa.test.ts`                      |

**What the service worker does and never does.** It caches only `/offline.html` and two icons.
It handles page navigations only, to show the offline page when the network is down. Every
other request (pages' data, Supabase, Google sign-in, PDFs, payment slips, lesson files) goes
straight to the network and is never stored by the app. A test fails if the worker starts
caching anything else. A new worker replaces the old one on the next load.

**Verified in the built-in browser on production:** manifest served (200, `application/manifest+json`),
`display: standalone`, 3 icons, Apple touch icon linked, service worker `activated` with scope `/`,
cache contains exactly the three shell files.

**NOT verified:** the actual install prompt on a real Windows or Android device, and the standalone
window's Google sign-in. Do this once on each device (instructions below).

### How to install

- **Android (Chrome):** open the site, menu (three dots) → "Install app" (or "Add to Home screen").
  Chrome builds an Android app (WebAPK) with the Σ icon.
- **Windows (Edge or Chrome):** open the site, click the install icon at the right of the address
  bar (or menu → Apps → "Install this site as an app"). It opens in its own window and appears in
  the Start menu.
- **iPhone/iPad (Safari):** Share → "Add to Home Screen".

Sign-in uses the normal Google web flow inside the browser engine, which Google allows.

## 2. Windows installer (Tauri): NOT BUILT

Reason: this machine has no Rust toolchain (`cargo`/`rustc`), and Tauri also needs the Microsoft C++
build tools and WebView2 packaging. Installing and building them here, on a machine that already runs
out of memory during `next build`, the night before launch, is not safe. No installer exists; do not
describe one as delivered.

Recommended design when it is built (after launch): Tauri shell that loads the production URL
(not an offline copy: the LMS needs the network for Supabase), an allow-list so only the site's own
origin loads in the window and everything else opens in the default browser, no keys inside the app
(the publishable key is already public; the service-role key never ships), Google sign-in in the
system browser with a deep-link return, and an updater signed with a key the owner keeps. The PWA
install above already gives a Start-menu app window today.

## 3. Android APK/AAB (Capacitor): NOT BUILT

Reasons:

1. **Google blocks OAuth inside a WebView** (`disallowed_useragent`). A Capacitor wrapper that loads the
   site would not be able to sign in with Google unless sign-in is moved to Chrome Custom Tabs with an
   Android App Link / custom-scheme return into the app, plus a Supabase redirect URL for it. That is
   real work with its own security review, not a packaging step.
2. A Play Store AAB needs a signing key and a Play Console account that only the owner can create.
3. The Android SDK pieces on this machine are incomplete for a Gradle release build.

Until then, the Chrome-installed PWA above is a real Android app (WebAPK) that signs in correctly.

## Known limitations

- Nothing works offline except the "you are offline" page, by design (privacy and payments).
- App updates arrive on the next load; there is no store update mechanism.
- Push notifications are not implemented.
