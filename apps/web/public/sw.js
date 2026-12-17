/*
 * Service worker (P02-03). Deliberately conservative: it makes the app installable, shows an
 * offline page, and speeds up static files. It never stores anything personal.
 *
 *   - Page navigations: always the network. No HTML is ever cached. Offline: /offline.html.
 *   - /_next/static/* (content-hashed, immutable): cache first.
 *   - /fonts/* and /icons/*: stale-while-revalidate.
 *   - Everything else, including every /api/* request, media and evidence: not touched.
 *   - Only plain same-origin 200 responses without `private`/`no-store` are ever stored.
 *
 * Updates: bump VERSION. The new worker waits; the page offers "Reload", which sends
 * SKIP_WAITING. Old caches are deleted on activate. Because HTML is never cached, a user can't
 * be stuck on an old version of the app even if this worker never updates.
 *
 * Web Push (Phase 04) adds `push` and `notificationclick` listeners here; nothing else changes.
 */
// v2 (P02-06): the offline page was restyled. A new version makes existing installs fetch it
// again; activation then deletes the v1 caches (including the old offline document).
const VERSION = 'v2';
const STATIC_CACHE = `efp-static-${VERSION}`;
const OFFLINE_CACHE = `efp-offline-${VERSION}`;
const OFFLINE_URL = '/offline.html';
const MAX_STATIC_ENTRIES = 300;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      // The offline page is a static file with no account data; fetched without cookies.
      .then((cache) =>
        cache.add(new Request(OFFLINE_URL, { credentials: 'omit', cache: 'reload' })),
      ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('efp-') && k !== STATIC_CACHE && k !== OFFLINE_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function storable(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') return false;
  const cc = (response.headers.get('Cache-Control') || '').toLowerCase();
  return !cc.includes('no-store') && !cc.includes('private');
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_STATIC_ENTRIES; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (storable(response)) {
    await cache.put(request, response.clone());
    void trim(cache);
  }
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (storable(response)) void cache.put(request, response.clone());
      return response;
    })
    .catch(() => hit);
  return hit || network;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // never: private data, sessions, evidence

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error()),
    );
    return;
  }
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(staleWhileRevalidate(request));
  }
  // Anything else goes to the network as if there were no service worker.
});
