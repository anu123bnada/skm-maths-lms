/*
 * Service worker for the installable app. Deliberately minimal and safe:
 *
 * - It caches ONLY the static offline page and the app icons. It never caches pages, API
 *   responses, sign-in redirects, payment slips, PDFs, lesson files or anything that belongs
 *   to a signed-in person.
 * - It only reacts to page navigations (to show the offline page when the network is down).
 *   Every other request (data, files, Supabase, auth) goes straight to the network untouched.
 * - A new version replaces the old one on the next load; the old cache is deleted.
 */
const VERSION = "skm-shell-v1";
const SHELL = ["/offline.html", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  event.respondWith(
    fetch(request).catch(async () => {
      const cache = await caches.open(VERSION);
      return (await cache.match("/offline.html")) ?? Response.error();
    }),
  );
});
