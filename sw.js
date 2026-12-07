const CACHE_VERSION = 'v5.0.1';
const CACHE_NAME = `redone-offline-${CACHE_VERSION}`;

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './manifest.json',
  './vendor/fontawesome/css/all.min.css',
  './vendor/qrcode.min.js',
  './js/core/app.js',
  './js/core/auth.js',
  './js/core/permissions.js',
  './js/core/router.js',
  './js/services/storageAdapter.js',
  './js/services/orderService.js',
  './js/services/qrService.js',
  './js/services/ticketService.js',
  './js/modules/dashboard/dashboardView.js',
  './js/modules/recepcion/recepcionView.js',
  './js/modules/control/controlView.js',
  './js/modules/cotizador/cotizadorView.js',
  './js/modules/pos/posView.js',
  './js/modules/inventario/inventarioView.js',
  './js/modules/streaming/streamingView.js',
  './js/modules/caja/cajaView.js',
  './js/modules/empleados/empleadosView.js',
  './js/modules/configuracion/configuracionView.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        PRECACHE_ASSETS.map((url) =>
          fetch(url, { cache: 'no-cache' })
            .then((res) => {
              if (res && res.ok) {
                return cache.put(url, res);
              }
              return null;
            })
            .catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('redone-offline-') && key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});