// Service worker de A Torre dos Mil Andares — ATUALIZAÇÃO AUTOMÁTICA.
// Problema antigo: o cache 'torre-v1' servia o jogo velho (cache-first) e o
// app instalado nunca buscava a versão nova ao abrir.
// Agora: HTML/JS/CSS/manifest/version são NETWORK-FIRST (sempre tentam a rede,
// só usam o cache se estiver offline). Só ícones são cache-first.
// O nome do cache muda a cada versão (torre-v3), e o worker novo assume
// na hora com skipWaiting() + clients.claim().
const CACHE = 'torre-v33';
const ICONS = ['/icon-192.png', '/icon-512.png', '/icon.svg'];
const NETWORK_FIRST = ['/', '/index.html', '/client.js', '/sprites.js', '/tiles.js', '/style.css', '/manifest.json', '/version.json', '/sw.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ICONS).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/api/') || u.pathname.startsWith('/socket.io/')) return; // API e jogo ao vivo sempre vão à rede, sem cache
  // Arquivos do jogo: network-first — busca a versão nova sempre; só usa o cache offline.
  if (NETWORK_FIRST.includes(u.pathname)) {
    e.respondWith(
      fetch(e.request, { cache: 'no-store' }).then(r => {
        if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}); }
        return r;
      }).catch(() => caches.match(e.request))
    );
    return;
  }
  // Ícones e outros arquivos: cache-first (não mudam com a versão do jogo).
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
      if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}); }
      return r;
    }))
  );
});
