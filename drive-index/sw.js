// Pass-through service worker so Chrome treats Drive Index as an installable app.
// It caches nothing, so your Drive data never sits on the phone.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
