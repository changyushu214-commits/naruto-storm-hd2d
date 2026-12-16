/* NARUTO STORM HD-2D v12 service worker — cache-first HD assets, network-first page */
const VERSION = 'v12';
const ASSET_CACHE = 'storm-v12-assets-' + VERSION;
const PAGE_CACHE = 'storm-v12-page-' + VERSION;
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PAGE_CACHE).then((c) => c.addAll(['./', './index.html']).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('storm-v12-') && k !== ASSET_CACHE && k !== PAGE_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.includes('/assets/v12/')) {
    e.respondWith(caches.open(ASSET_CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }))));
  } else if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
    e.respondWith(fetch(req).then((r) => { const cp = r.clone(); caches.open(PAGE_CACHE).then((c) => c.put(req, cp)); return r; }).catch(() => caches.match(req).then((m) => m || caches.match('./index.html'))));
  }
});
