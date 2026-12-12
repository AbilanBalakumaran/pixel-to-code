const CACHE_NAME = 'forumforge-shell-v9';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/branding/autopod-icon.svg',
  '/icons/formpage-icon-192.png',
  '/icons/formpage-icon-512.png',
  '/branding/autopod-icon.svg',
  '/splash/formpage-splash.svg',
  '/splash/formpage-splash.png?v=2',
  '/fonts/ObelixProB-cyr-fr.ttf'
];
const LOCAL_STATIC_PATHS = new Set(APP_SHELL.map((path) => path.split('?')[0]));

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

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; }
    catch { data = { body: event.data?.text() || '' }; }
    await self.registration.showNotification(String(data.title || 'ForumForge'), {
      body: String(data.body || 'Un projet a avancé.'),
      icon: '/icons/formpage-icon-192.png',
      badge: '/icons/formpage-icon-192.png',
      tag: String(data.tag || `forumforge-${Date.now()}`),
      data: { url: String(data.url || '/') },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const requestedUrl = new URL(event.notification.data?.url || '/', self.location.origin);
    const targetUrl = requestedUrl.origin === self.location.origin ? requestedUrl.href : self.location.origin;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (existing) {
      await existing.focus();
      if (existing.url !== targetUrl) await existing.navigate(targetUrl);
      return;
    }
    await self.clients.openWindow(targetUrl);
  })());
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
    const isJavaScript = url.pathname.endsWith('.js');
    const isStylesheet = url.pathname.endsWith('.css');
    const hasExpectedType = (response) => {
      const contentType = response.headers.get('content-type') || '';
      return (!isJavaScript || contentType.includes('javascript'))
        && (!isStylesheet || contentType.includes('text/css'));
    };
    if (cached && hasExpectedType(cached)) return cached;
    if (cached) await cache.delete(request);
    const response = await fetch(request);
    if (response.ok && response.type === 'basic' && hasExpectedType(response)) {
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
