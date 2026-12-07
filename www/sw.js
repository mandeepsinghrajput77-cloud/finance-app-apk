/* www/sw.js  -  Offline-first Service Worker (sirf same-origin / local files)
 * - Koi bhi CDN / external URL intercept ya cache nahi hota.
 * - Capacitor (Android WebView, https://localhost) me ise register NAHI karna hai
 *   (index.html snippet dekhein) kyunki APK ki files pehle se offline bundled hain.
 * - Ye sirf browser/PWA ke liye hai.
 */
const CACHE = 'finance-tracker-v4';

const CORE = [
  './',
  './index.html',
  './manifest.json',
  './css/tailwind.css',
  './css/fonts.css',
  './vendor/chart.umd.js',
  './vendor/lucide.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.allSettled(CORE.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // External (CDN etc.) requests ko bilkul touch nahi karte
  if (url.origin !== self.location.origin) return;

  // Page navigation: cache se index.html, fail hone par network
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => cached || fetch(req).catch(() => caches.match('./')))
    );
    return;
  }

  // Baaki local files: cache-first + background refresh
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
