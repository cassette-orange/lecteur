// Garde le lecteur dans le téléphone pour qu'il s'ouvre sans réseau.
const V = 'bolus-1e3ef5ad77', F = ['./', 'index.html', 'style.css', 'local.js', 'parler.js', 'ecriture.js', 'app.js', 'manifest.webmanifest', 'icone-180.png', 'icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('bolus-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
const POLICE = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
self.addEventListener('fetch', e => { if (e.request.method !== 'GET') return;
  if (POLICE.test(e.request.url)) return e.respondWith(caches.open('police').then(async c => await c.match(e.request) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })).catch(() => Response.error()));
  if (new URL(e.request.url).origin !== location.origin) return; e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : null) || fetch(e.request))); });
