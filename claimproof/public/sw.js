/* SABOOT Suite — hardened offline-first service worker (PWA shell cache).
 * - Network-first for navigation HTML and shell manifests (never stuck on stale deploy)
 * - Stale-while-revalidate for static hashed assets (instant repeat loads on slow Wi-Fi)
 * - Never caches API, Supabase, Razorpay, or non-GET responses
 * - Clean deletion of old cache versions on activate
 * Note: CACHE version and CORE assets are populated at build time by Vite. */
const CACHE = 'saboot-__SW_VERSION__';
const CORE = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg' /* __CORE_ASSETS__ */];

const NEVER_CACHE_HOSTS = ['supabase.co', 'razorpay.com'];
const NEVER_CACHE_PATHS = ['/api/', '/functions/', '/rest/', '/auth/'];
const NETWORK_FIRST_PATHS = new Set(['/', '/index.html', '/manifest.webmanifest', '/404.html', '/sw.js']);

function shouldBypassCache(request, url) {
  if (request.method !== 'GET') return true;
  if (url.origin !== self.location.origin) return true;
  if (NEVER_CACHE_HOSTS.some((h) => url.hostname.endsWith(h))) return true;
  if (NEVER_CACHE_PATHS.some((p) => url.pathname.startsWith(p))) return true;
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then((response) => {
      if (response && response.status === 200 && (response.type === 'basic' || response.type === 'cors')) {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => undefined);

  if (cached) return cached;
  const fresh = await networkPromise;
  if (fresh) return fresh;
  return Response.error();
}

async function networkFirst(request) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (response && response.status === 200 && response.type === 'basic') {
      const cache = await caches.open(CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (request.mode === 'navigate') {
      return (await caches.match('/index.html')) || Response.error();
    }
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (shouldBypassCache(event.request, url)) return;

  if (event.request.mode === 'navigate' || NETWORK_FIRST_PATHS.has(url.pathname)) {
    event.respondWith(networkFirst(event.request));
    return;
  }

  /* Static build assets use stale-while-revalidate for fast repeat loads. */
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname.endsWith('.woff') ||
    url.pathname.endsWith('.ttf')
  ) {
    event.respondWith(staleWhileRevalidate(event.request));
  }
});
