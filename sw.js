const C="maxi-v17";
const FILES=["./","./index.html","./manifest.webmanifest","./icon-192.png","./icon-512.png","./apple-touch-icon.png","./bappai.html","./jirai.html","./shared/game-polish.css?v=6","./shared/game-polish.js?v=5","./assets/party/bappai-board.webp","./assets/party/bappai-burst.webp","./assets/party/jirai-board.webp","./assets/party/jirai-burst.webp","./assets/party/maxi-board.webp","./assets/party/maxi-burst.webp","./audio/party/bappai.mp3","./audio/party/boom.mp3","./audio/party/drum.mp3","./audio/party/flip.mp3","./audio/party/hit.mp3","./audio/party/jirai.mp3","./audio/party/lose.mp3","./audio/party/maxi.mp3","./audio/party/safe.mp3","./audio/party/special.mp3","./audio/party/tap.mp3","./audio/party/tick.mp3","./audio/se/league-start.mp3","./audio/se/league-clear.mp3","./bgm/league.mp3"];
// Install core resources atomically. Missing optional assets must not invalidate core offline access.
const CORE=[...FILES.slice(0,10),"./games.html","./shared/game-portal.js?v=2","./shared/game-portal.css?v=3","./shared/party-transfer.js","./shared/save-guard.js?v=1","./shared/game-interaction.js?v=1","./shared/game-guide.js?v=1","./shared/game-guide.css?v=1"],OPTIONAL=FILES.slice(10).filter(f=>!/^\.\/(?:audio\/party\/(?:bappai|jirai|maxi)\.mp3|bgm\/league\.mp3)$/.test(f)); // Music is fetched on actual playback, not on initial install.
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(async c=>{await c.addAll(CORE);await Promise.allSettled(OPTIONAL.map(f=>c.add(f)));await self.skipWaiting();}));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("maxi-")&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
async function cachedResponse(request){
 const cached=await caches.match(request);if(!cached)return null;
 const range=request.headers.get("range");if(!range)return cached;
 const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||!m[1]&&!m[2])return new Response(null,{status:416});
 const buf=await cached.arrayBuffer(),size=buf.byteLength;
 let from=m[1]?Number(m[1]):Math.max(0,size-Number(m[2])),to=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
 if(from>=size||from>to||!Number.isSafeInteger(from)||!Number.isSafeInteger(to))return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size}});
 const headers=new Headers(cached.headers);headers.delete("Content-Encoding");headers.set("Content-Range","bytes "+from+"-"+to+"/"+size);headers.set("Content-Length",String(to-from+1));headers.set("Accept-Ranges","bytes");
 return new Response(buf.slice(from,to+1),{status:206,headers});
}
self.addEventListener("fetch",e=>{
 const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin)return;
 e.respondWith((async()=>{
  try{const r=await fetch(e.request);if(r.status===200&&!e.request.headers.has("range")){const cp=r.clone();try{await (await caches.open(C)).put(e.request,cp);}catch{}}return r;}
  catch{const r=await cachedResponse(e.request);if(r)return r;
   if(e.request.mode==="navigate"&&(u.pathname===new URL("./",self.location).pathname||u.pathname===new URL("./index.html",self.location).pathname)){const home=await caches.match("./index.html");if(home)return home;}
   return Response.error();}
 })());
});
