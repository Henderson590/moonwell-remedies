// Network first, so updates show up; cache is the offline fallback.
const CACHE = 'moonwell-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  await self.clients.claim();
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  const c = await caches.open(CACHE);
  const page = await fetch('./', { cache: 'no-cache' });
  const text = await page.clone().text();
  await c.put(new URL('./', self.location), page);
  await c.addAll([...text.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(m => m[1]));
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r ?? Response.error())));
});
