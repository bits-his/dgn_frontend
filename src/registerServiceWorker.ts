// Service Worker Registration for PWA
export function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  // Vite dev serves unhashed modules. A cache-first worker would pin stale files.
  if (import.meta.env.DEV) {
    void navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((registration) => {
        void registration.unregister();
      });
    });
    if (typeof caches !== 'undefined') {
      void caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))));
    }
    return;
  }

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        console.log('[PWA] Service Worker registered with scope:', registration.scope);

        const refreshWorker = () => {
          void registration.update();
        };
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') refreshWorker();
        });
        window.addEventListener('focus', refreshWorker);

        registration.addEventListener('updatefound', () => {
          const installingWorker = registration.installing;
          if (installingWorker) {
            installingWorker.addEventListener('statechange', () => {
              if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('[PWA] New content is available; please refresh.');
                window.dispatchEvent(new CustomEvent('pwa-update-available', { detail: registration }));
              }
            });
          }
        });
      })
      .catch((error) => {
        console.warn('[PWA] Service Worker registration failed:', error);
      });

    // The shell is served cache-first, so after a deploy the page can keep running
    // the previous bundle. Reload exactly once when a NEW worker takes control;
    // skip the very first install (no existing controller at page load).
    let reloadOnNextController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!reloadOnNextController) return;
      reloadOnNextController = false;
      window.location.reload();
    });
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}
