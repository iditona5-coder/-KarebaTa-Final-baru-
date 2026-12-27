const CACHE_NAME = 'karebata-v10';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(['/manifest.json?v=10']).catch(() => {});
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch handler: cache-first khusus file /assets/ ber-hash (dengan validasi Content-Type agar tidak pernah
// menyimpan HTML fallback sebagai JS/CSS saat terjadi deploy baru), navigasi tetap network-first.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  let reqUrl;
  try {
    reqUrl = new URL(event.request.url);
    if (reqUrl.pathname === '/version.json') return;
  } catch {
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const ct = response.headers.get('content-type') || '';
            if (ct.includes('text/html')) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => {});
            }
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match('/');
          return cached || new Response('Offline', { status: 503, statusText: 'Offline' });
        })
    );
    return;
  }

  if (reqUrl.origin === self.location.origin && reqUrl.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(event.request).then(async (cached) => {
        if (cached) {
          const cachedCt = cached.headers.get('content-type') || '';
          if (!cachedCt.includes('text/html')) {
            return cached;
          }
          // Hapus cache rusak jika sempat menyimpan HTML fallback
          const cache = await caches.open(CACHE_NAME);
          await cache.delete(event.request);
        }
        return fetch(event.request).then((response) => {
          const ct = (response && response.headers.get('content-type')) || '';
          if (
            response &&
            response.status === 200 &&
            response.type === 'basic' &&
            !ct.includes('text/html')
          ) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
          }
          return response;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request).catch(async () => {
      const cached = await caches.match(event.request);
      return cached || Response.error();
    })
  );
});
