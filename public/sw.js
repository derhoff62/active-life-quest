// Minimal offline shell (dummy-proof round 4; v4 Dec 20, 2026,
// with phone notification handlers at the bottom).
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
// v3 fixes from the Dec 20 perf audit:
// - Install precaches the hashed JS/CSS chunks from the Vite
//   manifest. Before, only the HTML shell was precached and the
//   first load's JS/CSS were fetched before this worker controlled
//   the page, so a first-visit-then-offline reopen showed a blank
//   page. Lazy tab chunks are precached too, so an offline first
//   tap on Train/Journey/Gear still opens.
// - A navigation error response (404/500) is no longer cached as
//   the shell.
// - Activate keeps the previous cache beside the new one: a page
//   still running the old bundle can lazy-load its old tab chunks
//   after a deploy instead of failing until reload. Older caches
//   than that are pruned.
//
// Strategy:
// - Navigations: network first, so a fresh deploy is picked up at
//   once; the cached shell is only the offline fallback.
// - Same-origin static assets (hashed JS/CSS, fonts, icons, images):
//   stale-while-revalidate. Hashed file names mean a cached asset
//   can never be the wrong version of a new deploy's asset.
// - Everything else, and anything under /api/: straight to network.
const CACHE = 'al-quest-shell-v4';
const SHELL = ['/', '/manifest.webmanifest', '/icon.svg'];

async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL);
  try {
    const res = await fetch('/.vite/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const manifest = await res.json();
    const urls = new Set();
    for (const entry of Object.values(manifest)) {
      if (!entry || typeof entry !== 'object') continue;
      if (typeof entry.file === 'string' && /\.(?:js|css)$/.test(entry.file)) urls.add(`/${entry.file}`);
      for (const css of entry.css || []) urls.add(`/${css}`);
    }
    // One missing chunk must not fail the whole install.
    await Promise.all([...urls].map((u) => cache.add(u).catch(() => {})));
  } catch {
    /* shell alone still beats a browser error page */
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        const ours = keys.filter((k) => k.startsWith('al-quest-shell-'));
        // Keep the current cache and the newest previous one.
        const keep = new Set([CACHE, ...ours.filter((k) => k !== CACHE).slice(-1)]);
        return Promise.all(ours.filter((k) => !keep.has(k)).map((k) => caches.delete(k)));
      })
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
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put('/', copy)).catch(() => {});
          }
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

// ---------- phone notifications (Web Push, Dec 20, 2026) ----------
// The server sends a small JSON payload: title, body, url (hash
// route), tag. Anything unreadable still shows a plain Quest
// notification, because a silent push can get the subscription
// revoked by the browser. Tapping opens the right screen,
// focusing the app if it is already open.

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === 'string' && data.title
    ? data.title
    : 'Active Life Quest';
  const options = {
    body: typeof data.body === 'string' && data.body
      ? data.body
      : 'Open Quest to see your next step.',
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: typeof data.tag === 'string' && data.tag ? data.tag : 'alq',
    data: {
      url: typeof data.url === 'string' && data.url.startsWith('/#/')
        ? data.url
        : '/#/today',
    },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/#/today';
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ('focus' in client) {
            if ('navigate' in client) client.navigate(url).catch(() => {});
            return client.focus();
          }
        }
        return self.clients.openWindow(url);
      }),
  );
});

// Browsers can rotate a subscription. Re-subscribe with the same
// server key and save the new endpoint to the account, so
// notifications keep working without the client doing anything.
// Best effort: if the client is signed out, the next visit to
// Settings shows the device as ready to turn on again.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const res = await fetch('/api/push/config', { credentials: 'same-origin' });
        if (!res.ok) return;
        const config = await res.json();
        if (!config.configured || !config.publicKey) return;
        const clean = config.publicKey.replace(/-/g, '+').replace(/_/g, '/');
        const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
        const binary = atob(padded);
        const key = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) key[i] = binary.charCodeAt(i);
        const sub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
        await fetch('/api/push/subscribe', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription: sub.toJSON() }),
        });
      } catch {
        /* Settings will offer Turn on again */
      }
    })(),
  );
});
