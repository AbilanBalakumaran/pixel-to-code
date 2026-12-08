const CACHE_NAME = 'forumforge-shell-v1';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/forumforge-icon.svg',
  '/icons/forumforge-icon-192.png',
  '/icons/forumforge-icon-512.png',
  '/branding/sanji-splash.svg',
  '/splash/forumforge-splash.svg',
  '/splash/forumforge-splash.png',
  '/fonts/ObelixProB-cyr-fr.ttf'
];
const LOCAL_STATIC_PATHS = new Set(APP_SHELL);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('forumforge-shell-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Les API, y compris /api sans slash final, restent toujours en réseau.
  if (url.origin !== self.location.origin || url.pathname === '/api' || url.pathname.startsWith('/api/')) return;
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match('/index.html')) || (await cache.match('/')) || Response.error();
    }));
    return;
  }

  // Ressources locales du build Vite et URL du shell ci-dessus seulement.
  const isBuiltAsset = url.pathname.startsWith('/assets/');
  if (!isBuiltAsset && !LOCAL_STATIC_PATHS.has(url.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
    return response;
  })());
});
