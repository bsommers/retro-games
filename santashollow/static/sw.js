// Offline play. The whole game is one HTML file, so the cache is tiny: serve from it at once, then refresh it
// from the network in the background so the next launch has the newest build.
const CACHE = 'santashollow-__BUILD__';
const FILES = ['./', 'manifest.webmanifest', 'favicon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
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
