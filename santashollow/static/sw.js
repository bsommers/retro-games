// Offline play. The whole game is one HTML file, so the cache is tiny: serve from it at once, then refresh it
// from the network in the background. A new build is a new copy of this file (the cache name changes): it
// fills its own cache, takes over the open page at once, and the page restarts itself on it (src/main.ts).
const CACHE = 'santashollow-__BUILD__';
const FILES = ['./', 'manifest.webmanifest', 'favicon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  // straight from the network, past the browser's own HTTP cache: a new build must not be filled with old files
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('santashollow-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // the query string only carries play options (?era=, ?seed=): it never changes the file
  const key = url.origin + url.pathname.replace(/index\.html$/, '');
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(key);
    const fresh = fetch(req).then((res) => { if (res.ok) void cache.put(key, res.clone()); return res; });
    if (!hit) return fresh;
    e.waitUntil(fresh.catch(() => undefined));
    return hit;
  }));
});
