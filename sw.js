// Hors connexion : tout est gardé sur l'appareil. La version est calculée par « node outils/publier.mjs ».
const VERSION = 'arabe-7c69cc7a91';
const FICHIERS = ['./', 'style.css', 'app.js', 'moteur.js', 'stockage.js', 'lien.js', 'micro.js', 'studio.js', 'studio/', 'studio/studio.webmanifest', 'contenu.json', 'manifest.webmanifest', 'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('arabe-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const page = new URL(e.request.url).pathname.slice(new URL(self.registration.scope).pathname.length);
  if (page === 'studio') return e.respondWith(Response.redirect(self.registration.scope + 'studio/'));
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request.mode === 'navigate' ? page.startsWith('studio/') ? 'studio/' : './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
