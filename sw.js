/**
 * sw.js — lightweight zero-dependency Service Worker for Whaley AR.
 *
 * Strategy (per modern-web-guidance & opt-in loading principle):
 *   - Zero pre-caching on install: nothing downloads before the user taps Start.
 *   - NetworkFirst for HTML navigations so deploys roll out immediately while
 *     falling back to the cached shell if offline.
 *   - CacheFirst for same-origin /assets/ GET requests (fonts, vendored JS,
 *     Spine atlas/JSON/PNG, MindAR .mind targets, card previews) so repeat
 *     card scans open near-instantly and consume ~0 VPS bandwidth.
 *   - Bypasses cache when request.cache === 'reload' (e.g. corrupt asset retry).
 */

const CACHE_PREFIX = 'whaley-ar-';
const CACHE_NAME = 'whaley-ar-v2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
        .map(name => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 1. HTML navigations: NetworkFirst (fresh deploys immediately, offline fallback)
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') {
          cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cached = await cache.match(request) || await cache.match('./index.html');
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

  // 2. Same-origin static assets: CacheFirst (lazy runtime cache after user opts in)
  if (!url.pathname.includes('/assets/')) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const bypassCache = request.cache === 'reload' || request.cache === 'no-store';
    if (!bypassCache) {
      const cached = await cache.match(request);
      if (cached) return cached;
    }
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') {
      cache.put(request, response.clone());
    }
    return response;
  })());
});
