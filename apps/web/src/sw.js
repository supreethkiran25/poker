const version = 'pokercircle-static-v1';
const offline = '/offline.html';
const publicFiles = new Set([offline, '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png']);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll([...publicFiles])));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('pokercircle-static-') && key !== version).map(key => caches.delete(key)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('message', event => {
  if (event.data === 'APPLY_UPDATE') event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/') || url.pathname === '/health') return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(offline)));
    return;
  }
  const hashedAsset = /^\/assets\/[\w-]+-[\w-]{8,}\.(js|css|woff2)$/.test(url.pathname);
  if (!hashedAsset && !publicFiles.has(url.pathname)) return;
  event.respondWith(caches.open(version).then(async cache => {
    const hit = await cache.match(request);
    if (hit) return hit;
    const response = await fetch(request);
    if (response.ok && response.type === 'basic' && !response.redirected && !response.headers.get('Content-Type')?.includes('text/html')) {
      await cache.put(request, response.clone());
      const keys = await cache.keys();
      if (keys.length > 60) await Promise.all(keys.filter(key => !publicFiles.has(new URL(key.url).pathname)).slice(0, keys.length - 60).map(key => cache.delete(key)));
    }
    return response;
  }));
});
