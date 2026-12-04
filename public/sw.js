const CACHE_NAME = 'kinetix-elite-v7.5';
const SHELL_URLS = ['/', '/index.html', '/manifest.json', '/pwa-192x192.png', '/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS).catch(() => {}))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  const parsedUrl = new URL(url);
  // Nunca interceptar llamadas externas (Supabase, CDN) ni rutas API de servidor (/api/*)
  if (!url.startsWith(self.location.origin) || parsedUrl.pathname.startsWith('/api/') || event.request.method !== 'GET') {
    return;
  }

  // Network-first siempre para navegación HTML, manifest y scripts/estilos (sin quedarse en versiones viejas)
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      })
      .catch(() =>
        caches.match(event.request).then((r) => r || (event.request.mode === 'navigate' ? caches.match('/index.html') : Response.error()))
      )
  );
});
