// Service worker: l'app funziona anche senza internet (i dati sono nel telefono)
const V = 'africatwin-tel-v5';
const BASE = ['./', './index.html', './stile.css', './app.js', './icon-192.png', './icon-512.png', './manifest.webmanifest', './sfondo.jpg', './logo-honda.png', './logo-africatwin.png', './casco.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(BASE))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
