/* A Torre dos Mil Andares — service worker (versão antiga) */
const CACHE='torre-antiga-v2';
const ASSETS=['./','./index.html','./style.css','./client.js','./manifest.json'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  // nunca cacheia API nem socket
  if(url.pathname.startsWith('/api')||url.pathname.includes('socket.io'))return;
  e.respondWith(
    caches.match(e.request).then(hit=>{
      const net=fetch(e.request).then(res=>{
        if(res&&res.ok&&e.request.method==='GET'){
          const copy=res.clone();
          caches.open(CACHE).then(c=>c.put(e.request,copy));
        }
        return res;
      }).catch(()=>hit);
      return hit||net;
    })
  );
});
