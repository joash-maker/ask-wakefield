// Ask Wakefield — minimal service worker
// Versioned cache so updates replace old shells cleanly.
// Never caches chat, submissions, or other API traffic.

const CACHE_PREFIX = 'ask-wakefield-shell-';
const CACHE_NAME = CACHE_PREFIX + 'aw-release-unbuilt';
const PRECACHE = [
  '/offline.html',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
  '/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE.map((path) => new Request(path, { cache: 'reload' })))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API traffic (chat, submissions, listings, status, etc.)
  if (url.pathname.startsWith('/api/')) return;

  // Navigations: network first, offline page as fallback. Do not serve a stale page as current.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match('/offline.html')) || Response.error();
      })
    );
    return;
  }

  // Static assets: cache-first for icons and favicon only
  if (url.pathname.startsWith('/icons/') || url.pathname === '/favicon.svg') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => (await cache.match(req)) || fetch(req))
    );
  }
});
