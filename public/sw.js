// Service worker minimal : il ne garde de côté qu'une page, « Pas de réseau », et la montre quand une page ne charge pas.
// Aucune autre page ni donnée n'est mise en cache : l'application reste toujours à jour.
const PAGE = new URL('hors-ligne.html', self.registration.scope).href;
const CACHE = 'hors-ligne:' + self.registration.scope + ':v1';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(PAGE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Ne supprime que les anciennes versions de SON cache (les autres applications du même site ont les leurs).
  const prefixe = 'hors-ligne:' + self.registration.scope + ':';
  e.waitUntil(caches.keys()
    .then((noms) => Promise.all(noms.filter((n) => n.startsWith(prefixe) && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => caches.match(PAGE)));
});
