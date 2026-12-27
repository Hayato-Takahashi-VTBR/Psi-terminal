const CACHE_NAME = 'psi-terminal-v2';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './psi-trident.svg',
];

const MEDIA_EXT_REGEX = /\.(mp3|wav|ogg|m4a|aac|flac|opus|webm|mp4)(\?.*)?$/i;

const isCacheableStaticRequest = (request) => {
  if (request.method !== 'GET') return false;
  if (request.headers.has('range')) return false;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.endsWith('/sw.js')) return false;
  if (url.pathname.includes('/__/')) return false;
  if (MEDIA_EXT_REGEX.test(url.pathname)) return false;

  const dest = request.destination;
  if (dest === 'audio' || dest === 'video' || dest === 'track') return false;

  return true;
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_ASSETS.map((asset) => cache.add(new Request(asset, { cache: 'reload' })))
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Navigation requests: network-first so fresh GitHub Pages deploys load immediately
  if (request.mode === 'navigate') {
    if (request.method !== 'GET') return;
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          }
          return networkResponse;
        })
        .catch(async () => {
          const cachedIndex = await caches.match('./index.html');
          if (cachedIndex) return cachedIndex;
          return (await caches.match('./')) || Response.error();
        })
    );
    return;
  }

  // Skip cross-origin calls (Firebase, Auth, Google Fonts, external audio, Minecraft APIs),
  // non-GET requests, Range streaming, and media files so audio & live data never stall.
  if (!isCacheableStaticRequest(request)) {
    return;
  }

  // Same-origin static assets: stale-while-revalidate with safe 200-only caching
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return networkResponse;
        })
        .catch(() => cachedResponse || Response.error());

      return cachedResponse || fetchPromise;
    })
  );
});
