const C="maxi-v5";
const FILES=["./","./index.html","./manifest.webmanifest","./icon-192.png","./icon-512.png","./apple-touch-icon.png","./bappai.html","./jirai.html","./shared/game-polish.css?v=1","./shared/game-polish.js?v=1"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)).catch(()=>{}));self.skipWaiting();});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("maxi-")&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET"||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));}return r;})
    .catch(async()=>{const r=await caches.match(e.request);if(r)return r;
      if(e.request.mode==="navigate"&&(u.pathname===new URL("./",self.location).pathname||u.pathname===new URL("./index.html",self.location).pathname)){
        const home=await caches.match("./index.html");if(home)return home;
      }
      return Response.error();}));
});
