// Makes the web version open with no internet: every file is saved on the first visit. A new version is fetched in the
// background, and used once updates.js says so or the next time HoneyTalk is opened: never during a lesson.
// scripts/build-web.mjs fills in these two lines.
const VERSION = 'dev';
const FILES = [];

const APP = `app-${VERSION}`;
/** Files with a content hash in their name never change, so an update copies them instead of downloading them again. */
const HASHED = /[.-][0-9a-f]{32}\./;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(APP);
  await Promise.all(FILES.map(async (file) => {
    const saved = HASHED.test(file) && await caches.match(file);
    const res = saved || await fetch(file, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    await cache.put(file, res);
  }));
})()));

self.addEventListener('message', () => self.skipWaiting()); // from updates.js: use this version now

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  // Only older copies of the app: the speech model (sensevoice-…) stays.
  const old = (await caches.keys()).filter((k) => k.startsWith('app-') && k !== APP);
  await Promise.all(old.map((k) => caches.delete(k)));
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const { method, mode, url } = e.request;
  if (method !== 'GET' || !url.startsWith(self.registration.scope)) return;
  // Every screen is the same page. Saved copies are looked up across the app and the speech model.
  const file = mode === 'navigate' ? self.registration.scope : url;
  e.respondWith(caches.match(file).then((saved) => saved || fetch(e.request)));
});
