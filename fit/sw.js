// オフラインでも開けるようにする。ファイルを変えたら VERSION を上げる。
const VERSION = 'fit-5';
const FILES = ['./', 'style.css', 'app.js', 'logic.js', 'body.js', 'bodyui.js', 'plan.js', 'planui.js', 'manifest.webmanifest', 'numerals.woff2', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('fit-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const req = e.request.mode === 'navigate' && /\/fit\/(index\.html)?$/.test(url.pathname) ? './' : e.request;
  e.respondWith(caches.open(VERSION).then(c => c.match(req)).then(hit => hit || fetch(e.request)));
});
