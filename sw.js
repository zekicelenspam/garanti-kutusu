// Çevrimdışı çalışma: uygulama dosyalarını önbellekte tutar.
// Yeni sürüm yayınlarken VERSION'ı artır ki telefonlar güncellemeyi alsın.
const VERSION = 'gk-v1.2.0';
const ASSETS = ['./', './css/app.css', './icons/icon.svg', './icons/png/apple-touch-icon-180.png', './icons/png/icon-192.png', './icons/png/icon-512.png', './icons/png/icon-maskable-512.png', './index.html', './js/app.js', './js/backup.js', './js/dates.js', './js/db.js', './js/ics.js', './js/license.js', './js/notifications.js', './js/ocr.js', './js/pdf.js', './js/platform.js', './js/templates.js', './js/theme.js', './js/ui.js', './manifest.webmanifest', './tesseract-0.1.3.tar.gz', './vendor/jszip.min.js', './vendor/pdf-lib.min.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== 'gk-ocr-v1').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Önce önbellek, yoksa ağ; sayfa gezintilerinde ağ önce (yeni sürüm hemen gelsin), çevrimdışıysa önbellek
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // CDN istekleri tarayıcıya kalsın (yerel kopya yedekte)
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put('./', copy)); return res; })
      .catch(() => caches.match('./')));
    return;
  }
  // Okuma modülü (~10 MB) kurulumda değil, ilk kullanımda önbelleğe alınır
  if (url.pathname.includes('/vendor/ocr/')) {
    e.respondWith(caches.open('gk-ocr-v1').then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
