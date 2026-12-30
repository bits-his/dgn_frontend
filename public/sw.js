// Factory Manager PWA Service Worker
const CACHE_NAME = 'factory-manager-v2';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/factory-manager-icon.png',
  '/favicon.png',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png'
];

// Install: Cache critical static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

// Activate: Clean old caches and flush any stale API cache entries
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(async () => {
      // Clean any accidental API entries from current cache
      const cache = await caches.open(CACHE_NAME);
      const requests = await cache.keys();
      await Promise.all(
        requests.map((req) => {
          const u = req.url.toLowerCase();
          if (
            u.includes('/api/') ||
            u.includes('/dgn_backend/') ||
            u.includes('/factory-manager/') ||
            u.includes('brainstorm.ng') ||
            u.includes(':34567')
          ) {
            return cache.delete(req);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: Strategy depending on request type
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Ignore non-GET requests and browser extensions
  if (req.method !== 'GET' || !url.protocol.startsWith('http')) {
    return;
  }

  // API calls: STRICT NETWORK-ONLY (Never cache ERP/factory live operational data)
  const isApiRequest =
    url.pathname.includes('/api/') ||
    url.pathname.includes('/dgn_backend/') ||
    url.pathname.includes('/factory-manager/') ||
    url.hostname.includes('brainstorm.ng') ||
    url.port === '34567';

  if (isApiRequest) {
    event.respondWith(
      fetch(req).catch(() => {
        return new Response(JSON.stringify({ error: 'Offline', offline: true }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      })
    );
    return;
  }

  // SPA Navigation: Network-first, fallback to cached index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes.ok) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', resClone));
          }
          return networkRes;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match('/index.html');
          return cached || new Response('Offline - please reconnect to network', { status: 503 });
        })
    );
    return;
  }

  // Only cache local static assets (Vite assets, fonts, icons)
  const isLocalStaticAsset =
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.woff2') ||
      url.pathname.endsWith('.woff') ||
      url.pathname.endsWith('.png') ||
      url.pathname.endsWith('.svg') ||
      url.pathname.endsWith('.ico'));

  if (isLocalStaticAsset) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const fetchPromise = fetch(req).then((networkRes) => {
          if (networkRes && networkRes.status === 200) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        }).catch(() => null);

        return cached || fetchPromise.then((res) => res || new Response('', { status: 504, statusText: 'Offline' }));
      })
    );
    return;
  }

  // All other requests: direct fetch with safe offline fallback
  event.respondWith(
    fetch(req).catch(() => new Response('', { status: 504, statusText: 'Offline' }))
  );
});

// Allow app to trigger update immediately
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Background Web Push notifications (works even when the PWA/browser tab is closed)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Factory Manager',
    body: 'You have a new update.',
    url: '/alerts',
    tag: 'fm-notification',
    icon: '/pwa-192x192.png',
    badge: '/favicon-32x32.png',
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || '/pwa-192x192.png',
      badge: payload.badge || '/favicon-32x32.png',
      tag: payload.tag || 'fm-notification',
      data: { url: payload.url || '/alerts' },
    })
  );
});

// Open the right page when a notification is tapped/clicked
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/alerts';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) client.navigate(targetUrl);
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
