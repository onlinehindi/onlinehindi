const C = 'oh-v2';
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/fonts/noto-sans-devanagari.woff2',
  '/fonts/noto-sans-latin.woff2',
  '/icon-192.png',
  '/placeholder.svg'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(C).then(c => Promise.allSettled(PRECACHE.map(u => c.add(u)))).catch(() => {})
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== C).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin || u.pathname.startsWith('/api/')) return;

  // Cache-first for static immutable fonts, CSS/JS bundles, and icons
  if (u.pathname.startsWith('/fonts/') || u.pathname.startsWith('/_astro/') || u.pathname.startsWith('/cats/') || u.pathname.startsWith('/authors/') || u.pathname.startsWith('/icon-')) {
    e.respondWith(
      caches.match(r).then(hit => hit || fetch(r).then(res => {
        if (res && res.ok) {
          const cp = res.clone();
          caches.open(C).then(c => c.put(r, cp));
        }
        return res;
      }))
    );
    return;
  }

  // Network-first with offline fallback for HTML navigations
  if (r.mode === 'navigate') {
    e.respondWith(
      fetch(r).then(res => {
        if (res && res.ok) {
          const cp = res.clone();
          caches.open(C).then(c => c.put(r, cp));
        }
        return res;
      }).catch(() => caches.match(r).then(m => m || caches.match('/')))
    );
  }
});
