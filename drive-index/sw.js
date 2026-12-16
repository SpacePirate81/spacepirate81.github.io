// Service worker so Chrome treats Drive Index as an installable app.
// It caches nothing. Opening the app always asks GitHub for the newest page,
// so an update shows right away instead of waiting out the 10-minute cache.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  if (r.mode === 'navigate' || /\/(config\.js|manifest\.webmanifest)$/.test(new URL(r.url).pathname)) {
    e.respondWith(fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => fetch(r)));
  }
});
