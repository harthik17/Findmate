// FindMate Service Worker
// Provides offline caching for the SPA shell and static assets.
// Caches OSM tiles for offline map viewing.

const CACHE_VERSION = 'v1';
const STATIC_CACHE = `findmate-static-${CACHE_VERSION}`;
const TILES_CACHE = `findmate-osm-tiles-${CACHE_VERSION}`;
const FIREBASE_CACHE = `findmate-firebase-${CACHE_VERSION}`;

const STATIC_URLS = [
  '/',
  '/index.html',
];

// Install: pre-cache the app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(STATIC_URLS))
  );
  self.skipWaiting();
});

// Activate: clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== STATIC_CACHE && k !== TILES_CACHE && k !== FIREBASE_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// Fetch strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // OSM tiles: Cache-first (long TTL)
  if (url.hostname === 'tile.openstreetmap.org') {
    event.respondWith(
      caches.open(TILES_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request).then((response) => {
            cache.put(request, response.clone());
            return response;
          });
        })
      )
    );
    return;
  }

  // Firebase Storage: Network-first
  if (url.hostname.includes('firebasestorage.googleapis.com')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(FIREBASE_CACHE).then((cache) => cache.put(request, clone));
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Navigation requests: SPA fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Static assets: Cache-first
  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});
