const CACHE_VERSION = 'tmdt-exam-studio-v2';
const CORE_ASSETS = [
  './',
  './index.html',
  './css/tokens.css',
  './css/components.css',
  './css/views.css',
  './js/icons.js',
  './js/storage.js',
  './js/engine.js',
  './js/router.js',
  './js/components.js',
  './js/app.js',
  './js/views/dashboard.js',
  './js/views/exam-session.js',
  './js/views/results.js',
  './js/views/bank.js',
  './js/views/progress.js',
  './js/views/settings.js',
  './data/bank.json',
  './icons/icon.svg',
  './manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first for all same-origin assets so new deployments never serve stale code or data
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
