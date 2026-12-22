// Cache-first service worker, so the installed game works offline. tools/build.mjs stamps the two placeholders.
const PREFIX = 'emmaus-';
const CACHE = 'emmaus-__BUILD_ID__';
const ASSETS = "__ASSETS__";

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(request);
      if (hit) return hit;
      try {
        return await fetch(request);
      } catch (error) {
        const page = request.mode === 'navigate' ? await cache.match('./index.html') : undefined;
        if (page) return page;
        throw error;
      }
    }),
  );
});
