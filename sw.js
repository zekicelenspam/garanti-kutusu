// Çevrimdışı çalışma + otomatik güncelleme.
// İnternet varken her zaman sunucudaki güncel dosya kullanılır (ağ önce), yoksa önbellek.
// Yeni sürümde VERSION'ı artırmak yine iyi olur (eski önbellek temizlenir).
const VERSION = 'gk-v1.4.0';
const OCR_CACHE = 'gk-ocr-v1';
const ASSETS = ['./', './css/app.css', './icons/icon.svg', './icons/png/apple-touch-icon-180.png', './icons/png/icon-192.png', './icons/png/icon-512.png', './icons/png/icon-maskable-512.png', './index.html', './js/app.js', './js/backup.js', './js/dates.js', './js/db.js', './js/ics.js', './js/license.js', './js/notifications.js', './js/ocr.js', './js/pdf.js', './js/platform.js', './js/templates.js', './js/theme.js', './js/ui.js', './manifest.webmanifest', './tesseract-0.1.3.tar.gz', './vendor/jszip.min.js', './vendor/pdf-lib.min.js'];

self.addEventListener('install', (e) => {
  // cache: 'reload' → tarayıcının HTTP önbelleğindeki eski kopyaları değil, sunucudakini al
  e.waitUntil(caches.open(VERSION)
    .then((c) => Promise.all(ASSETS.map((u) => fetch(new Request(u, { cache: 'reload' })).then((r) => r.ok && c.put(u, r)))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== OCR_CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Okuma modülü (~10 MB): ilk kullanımda indirilir, sonra hep önbellekten
  if (url.pathname.includes('/vendor/ocr/')) {
    e.respondWith(caches.open(OCR_CACHE).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }))));
    return;
  }

  // Diğer her şey: ağ önce (güncel sürüm), çevrimdışıysa önbellek
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req.mode === 'navigate' ? './' : req, copy)); }
        return res;
      })
      .catch(() => caches.match(req.mode === 'navigate' ? './' : req, { ignoreSearch: true })),
  );
});
