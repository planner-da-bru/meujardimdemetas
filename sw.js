// Guarda o app no aparelho para abrir sem internet. Busca a versão nova primeiro.
const CACHE = 'jardim-v1';
const LOCAIS = ['./', 'index.html', 'config.js', 'nuvem.js', 'manifest.webmanifest', 'icone-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(LOCAIS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const meu = url.origin === location.origin;
  const biblioteca = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname);
  if (e.request.method !== 'GET' || !(meu || biblioteca)) return; // dados do Supabase nunca ficam no cache
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok || r.type === 'opaque') { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: meu })));
});
