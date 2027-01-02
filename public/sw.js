// Factory Manager PWA Service Worker
const CACHE_NAME = 'factory-manager-v3';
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
  '/pwa-maskable-512x512.png',
];

function isApiRequest(url) {
  return (
    url.pathname.includes('/api/') ||
    url.pathname.includes('/dgn_backend/') ||
    url.port === '34567'
  );
}

function isLocalStaticAsset(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/assets/') ||
      url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.woff2') ||
      url.pathname.endsWith('.woff') ||
      url.pathname.endsWith('.png') ||
      url.pathname.endsWith('.svg') ||
      url.pathname.endsWith('.ico') ||
      url.pathname.endsWith('.webmanifest'))
  );
}

async function cachePut(cache, request, response) {
  if (response && response.ok) {
    await cache.put(request, response);
  }
}

async function precacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(
    STATIC_ASSETS.map(async (asset) => {
      try {
        const res = await fetch(asset, { cache: 'no-cache' });
        await cachePut(cache, asset, res);
      } catch {
        // Keep installing even if one icon or the shell is temporarily unavailable.
      }
    })
  );

  try {
    const shell = await fetch('/index.html', { cache: 'no-cache' });
    if (!shell.ok) return;
    const html = await shell.clone().text();
    await cache.put('/index.html', shell.clone());
    await cache.put('/', shell);
    const assetUrls = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]);
    await Promise.all(
      [...new Set(assetUrls)].map(async (assetUrl) => {
        try {
          const res = await fetch(assetUrl, { cache: 'no-cache' });
          await cachePut(cache, assetUrl, res);
        } catch {
          // Asset can still be cached on first real request.
        }
      })
    );
  } catch {
    // Offline install: fall back to whatever is already cached.
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheAppShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : undefined)))
    ).then(async () => {
      const cache = await caches.open(CACHE_NAME);
      const requests = await cache.keys();
      await Promise.all(
        requests.map((req) => {
          const url = new URL(req.url);
          return isApiRequest(url) ? cache.delete(req) : undefined;
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method !== 'GET' || !url.protocol.startsWith('http')) {
    return;
  }

  if (isApiRequest(url)) {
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

  // App shell: show the cached page immediately, then refresh the cache in the background.
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = (await cache.match('/index.html')) || (await cache.match('/'));
        const networkFetch = fetch(req)
          .then(async (networkRes) => {
            if (networkRes.ok) {
              await cache.put('/index.html', networkRes.clone());
              await cache.put('/', networkRes.clone());
            }
            return networkRes;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkFetch);
          return cached;
        }

        const networkRes = await networkFetch;
        return networkRes || new Response('Offline - please reconnect to network', { status: 503 });
      })
    );
    return;
  }

  if (isLocalStaticAsset(url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) {
          event.waitUntil(
            fetch(req)
              .then((networkRes) => cachePut(cache, req, networkRes))
              .catch(() => undefined)
          );
          return cached;
        }
        try {
          const networkRes = await fetch(req);
          await cachePut(cache, req, networkRes.clone());
          return networkRes;
        } catch {
          return new Response('', { status: 504, statusText: 'Offline' });
        }
      })
    );
    return;
  }

  event.respondWith(
    fetch(req).catch(() => new Response('', { status: 504, statusText: 'Offline' }))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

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
