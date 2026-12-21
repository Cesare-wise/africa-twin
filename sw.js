// Service worker: l'app funziona anche senza internet (i dati sono nel telefono)
const V = 'africatwin-tel-v10';
const MANUALE = 'africatwin-manuale-1';
const BASE = ['./', './index.html', './stile.css', './app.js', './icon-192.png', './icon-512.png', './manifest.webmanifest', './sfondo.jpg', './logo-honda.png', './logo-africatwin.png', './casco.png', './ico-giacca.png', './ico-pantaloni.png', './ico-guanti.png', './ico-stivali.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(BASE.map(u => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== MANUALE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  if (e.request.url.includes('/manuale/')) {   // pagine del manuale: prima dalla memoria del telefono
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const c = res.clone(); caches.open(MANUALE).then(x => x.put(e.request, c)); return res; })));
    return;
  }
  // app: sempre la versione più recente (senza aspettare la cache del browser), altrimenti quella salvata
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
// tocco sulla notifica "salva la copia": apre l'app con la richiesta di salvataggio
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    const c = l.find(x => x.url.startsWith(self.registration.scope));
    return c ? c.navigate(url).then(w => (w || c).focus()) : self.clients.openWindow(url);
  }));
});
