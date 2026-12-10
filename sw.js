/**
 * ============================================================================
 * REDONE — SERVICE WORKER OFFLINE-FIRST (GITHUB PAGES /RedOne/)
 * Archivo: sw.js
 * ============================================================================
 */

const CACHE_VERSION = 'v5.0.2';
const CACHE_NAME = `redone-offline-${CACHE_VERSION}`;

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './manifest.json',
  './assets/icon-192.png',
  './assets/logo-dark.png',
  './assets/logo-light.png',
  './js/core/app.js',
  './js/core/auth.js',
  './js/core/permissions.js',
  './js/core/router.js',
  './js/services/storageAdapter.js',
  './js/services/orderService.js',
  './js/services/qrService.js',
  './js/services/ticketService.js',
  './js/utils/money.js',
  './js/modules/dashboard/dashboardView.js',
  './js/modules/recepcion/recepcionView.js',
  './js/modules/control/controlView.js',
  './js/modules/cotizador/cotizadorView.js',
  './js/modules/pos/posView.js',
  './js/modules/inventario/inventarioView.js',
  './js/modules/caja/cajaView.js',
  './js/modules/reportes/reportesView.js',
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
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (!request || request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cachedIndex = await caches.match('./index.html');
          return cachedIndex || caches.match('./');
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
