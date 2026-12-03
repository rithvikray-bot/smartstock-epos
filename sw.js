/* SmartStock offline application shell. Bump cache version when changing worker behavior. */
const CACHE = 'smartstock-shell-v1';
const HOME = new URL('./', self.registration.scope).href;
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const response = await fetch(HOME, {cache: 'reload'});
    if (!response.ok || !(response.headers.get('content-type') || '').includes('text/html')) throw new Error('Cannot cache application');
    await cache.put(HOME, response);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('smartstock-shell-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.mode !== 'navigate' || url.origin !== self.location.origin) return;
  if (url.pathname !== new URL(HOME).pathname && url.pathname !== new URL('index.html', HOME).pathname) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok && (response.headers.get('content-type') || '').includes('text/html')) {
        await cache.put(HOME, response.clone());
        return response;
      }
      return (await cache.match(HOME)) || response;
    } catch (error) {
      return (await cache.match(HOME)) || new Response('SmartStock is not cached yet. Connect to the internet and open the app once.', {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}});
    }
  })());
});
