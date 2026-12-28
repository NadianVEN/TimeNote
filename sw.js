// Garde TimeNote sur le téléphone : il s'ouvre sans réseau. La liste et la version sont remplies par scripts/iphone.mjs.
const VERSION = 'timenote-7f318e55203c', FILES = ["./", "app.js", "decors.js", "editor.js", "fond.js", "fonts/LICENSE", "fonts/bricolage-grotesque-latin-ext-wght-normal.woff2", "fonts/bricolage-grotesque-latin-wght-normal.woff2", "icone-180.png", "icone-192.png", "icone-512.png", "index.html", "lib/dates.js", "lib/ics.js", "lib/model.js", "lib/parse.js", "lib/partage.js", "lib/recur.js", "lib/shifts.js", "manifest.webmanifest", "nouveautes.js", "partage.js", "shifts.js", "state.js", "style.css", "telephone.js", "views.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('timenote-') && k !== VERSION).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
