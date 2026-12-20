// Minimal offline shell (dummy-proof round 4).
//
// Honest scope: after the app has loaded once with a connection,
// reopening it offline shows the app shell and the last loaded
// copy instead of a browser error page. It does NOT make the
// account live offline: /api/ requests are never cached, so
// sign-in, messages, photo and video uploads, and Coach still need
// a connection. Progress logged offline saves on this device (the
// app's local copy and dirty flag) and syncs when the connection
// returns, same as before this worker existed.
//
// Strategy:
// - Navigations: network first, so a fresh deploy is picked up at
//   once; the cached shell is only the offline fallback.
// - Same-origin static assets (hashed JS/CSS, fonts, icons, images):
//   stale-while-revalidate. Hashed file names mean a cached asset
//   can never be the wrong version of a new deploy's asset.
// - Everything else, and anything under /api/: straight to network.
const CACHE = 'al-quest-shell-v2';
const SHELL = ['/', '/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Account data is never cached. Offline, these fail plainly and
  // the app's own not-saved and local-copy handling takes over.
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put('/', copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match('/', { ignoreSearch: true })),
    );
    return;
  }

  const isStatic =
    ['script', 'style', 'font', 'image'].includes(request.destination) ||
    /\.(?:js|css|woff2?|png|jpe?g|webp|svg|ico|webmanifest)$/.test(url.pathname);
  if (!isStatic) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
