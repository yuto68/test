const C="maxi-v85";
const FILES=["./","./index.html","./manifest.webmanifest","./icon-192.png","./icon-512.png","./apple-touch-icon.png","./bappai.html","./jirai.html","./shared/game-polish.css?v=9","./shared/game-polish.js?v=13","./assets/party/bappai-board.webp","./assets/party/bappai-burst.webp","./assets/party/jirai-board.webp","./assets/party/jirai-burst.webp","./assets/party/maxi-board.webp","./assets/party/maxi-burst.webp","./audio/party/bappai.mp3","./audio/party/boom.mp3","./audio/party/drum.mp3","./audio/party/flip.mp3","./audio/party/hit.mp3","./audio/party/jirai.mp3","./audio/party/lose.mp3","./audio/party/maxi.mp3","./audio/party/safe.mp3","./audio/party/special.mp3","./audio/party/tap.mp3","./audio/party/tick.mp3","./audio/se/league-start.mp3","./audio/se/league-clear.mp3","./bgm/league.mp3","./audio/original/2048.mp3","./audio/original/bappai.mp3","./audio/original/chinchiro.mp3","./audio/original/four.mp3","./audio/original/holdem.mp3","./audio/original/jirai.mp3","./audio/original/maxi.mp3","./audio/original/portal.mp3","./audio/original/reversi.mp3","./audio/original/salary.mp3","./audio/original/shogi.mp3","./audio/original/sugoroku.mp3","./audio/party/chip.mp3","./audio/party/roll.mp3","./audio/party/land.mp3","./audio/party/step.mp3","./audio/party/merge.mp3","./audio/party/slide.mp3","./audio/party/shogi.mp3","./audio/party/four.mp3","./audio/curated/2048.mp3","./audio/curated/chinchiro.mp3","./audio/curated/four.mp3","./audio/curated/holdem.mp3","./audio/curated/bappai.mp3","./audio/curated/portal.mp3","./audio/curated/reversi-v2.mp3","./audio/curated/shogi-v2.mp3","./audio/curated/sugoroku.mp3"];
// Install core resources atomically. Missing optional assets must not invalidate core offline access.
const CORE=["./net-check.html","./shared/rtc-network.js?v=1","./shared/net-check.js?v=1","./shared/game-audio.js?v=6","./shared/game-bgm.js?v=4","./shared/game-header.css?v=5","./shared/game-header.js?v=5","./shared/site-config.js?v=2","./shared/friend-invite.js?v=4","./shared/friend-center.js?v=7","./shared/friend-center.css?v=1","./shared/game-navigation.css?v=1",...FILES.slice(0,10).filter(f=>f!=="./"),"./games.html","./maxi.html","./salary.html","./assets/og-image.png","./shared/game-portal.js?v=16","./shared/portal-model.js?v=24","./shared/game-portal.css?v=14","./2048.html","./party-dice.html","./shared/party-dice.js?v=18","./shared/party-dice-room.js?v=8","./shared/party-dice.css?v=6","./board.html","./holdem.html","./shared/holdem-table.js?v=4","./shared/holdem-room.js?v=6","./shared/holdem-ui.js?v=18","./shared/holdem-table.css?v=7","./shared/all-game-transfer.js?v=8","./shared/player-records.js?v=8","./shared/board-sound.js?v=11","./shared/board-ui.js?v=20","./shared/board-online.js?v=10","./shared/board-rules.js?v=7","./shared/board-ui.css?v=13","./shared/friend-ranking.js?v=8","./shared/number-merge.js?v=14","./shared/number-merge.css?v=4","./shared/party-transfer.js","./shared/save-guard.js?v=2","./shared/game-interaction.js?v=3","./shared/game-render.js?v=1","./shared/game-guide.js?v=7","./shared/game-guide.css?v=1"],OPTIONAL=[...FILES.slice(10),"./assets/board/shogi.webp","./assets/board/reversi.webp","./assets/board/four.webp","./assets/board/holdem.webp","./assets/board/win.webp","./assets/board/lose.webp","./assets/maxi/normal-01-91f723fdfc8c.jpg","./assets/maxi/normal-02-971d8082725e.jpg","./assets/maxi/normal-03-e6193638e4f2.jpg","./assets/maxi/normal-04-1b519b091d6d.jpg","./assets/maxi/normal-05-a5bce6ccc0d4.jpg","./assets/maxi/normal-06-af26ceae7c1f.jpg","./assets/maxi/normal-07-8b4e73a1ec46.jpg","./assets/maxi/normal-08-4977491b9d47.jpg","./assets/maxi/normal-09-df700d7c33fe.jpg","./assets/maxi/normal-10-4ea2efe3e6d2.jpg"].filter(f=>!/^\.\/(?:audio\/party\/(?:bappai|jirai|maxi)\.mp3|audio\/(?:original|curated)\/[a-z0-9-]+\.mp3|bgm\/league\.mp3)$/.test(f)); // Music is fetched on actual playback, not on initial install.
// Reuse only explicitly versioned or content-fingerprinted files across releases.
function reusable(file){return /\.(?:js|css)\?v=[a-zA-Z0-9._-]+$/.test(file)||/[-/][a-f0-9]{12,64}\.(?:jpg|png|webp|mp3)$/.test(file);}
async function previousCaches(){try{const keys=await caches.keys();return await Promise.all(keys.filter(k=>k.startsWith("maxi-")&&k!==C).reverse().map(k=>caches.open(k)));}catch{return [];}}
// Unversioned media is reused only after the origin confirms its validators.
// HEAD never downloads the media body; changed music remains lazy.
function mediaFile(file){return /^\.\/(?:assets|audio|bgm|img)\/[a-zA-Z0-9_./-]+\.(?:png|jpe?g|webp|mp3|ogg|wav)$/i.test(file);}
async function unchangedMedia(key,response){
 const etag=response.headers.get("etag"),modified=response.headers.get("last-modified");
 if(!etag&&!modified)return false;
 const headers=new Headers();if(etag)headers.set("If-None-Match",etag);else headers.set("If-Modified-Since",modified);
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),1200);
 try{const r=await fetch(key,{method:"HEAD",headers,cache:"no-store",signal:abort.signal});
  return r.status===304||(r.status===200&&!!etag&&r.headers.get("etag")===etag);
 }catch{return false;}finally{clearTimeout(timer);}
}
async function reuse(c,file,previous){
 const fixed=reusable(file);if(!fixed&&!mediaFile(file))return false;
 const key=new URL(file,self.location).href;
 for(const old of previous)try{const response=await old.match(key);if(response?.status===200&&(fixed||await unchangedMedia(key,response))){await c.put(key,response);return true;}}catch{}
 return false;
}
// Keep previously played/seen media on upgrades without preloading any new song or image.
// Cap low-priority validation work so a large old media cache cannot stall installation.
async function migrateMedia(c,previous,known){
 const scope=new URL("./",self.location),seen=new Set(known),jobs=[];
 for(const old of previous)try{for(const req of await old.keys()){
  const url=new URL(req.url||req);if(url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname)||url.search)continue;
  const file="./"+url.pathname.slice(scope.pathname.length);
  if(!mediaFile(file)||seen.has(file))continue;seen.add(file);jobs.push(file);
 }}catch{}
 const deadline=Date.now()+3000;let next=0;
 await Promise.all(Array.from({length:Math.min(4,jobs.length)},async()=>{while(next<jobs.length&&Date.now()<deadline){const file=jobs[next++];await reuse(c,file,previous);}}));
}
async function warmOptional(c,files,limit=3,previous=[]){let next=0;await Promise.all(Array.from({length:Math.min(limit,files.length)},async()=>{while(next<files.length){const file=files[next++];try{if(!await reuse(c,file,previous))await c.add(file);}catch{}}}));}
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(async c=>{const previous=await previousCaches(),missing=[];for(const file of CORE)if(!await reuse(c,file,previous))missing.push(file);await c.addAll(missing);await warmOptional(c,OPTIONAL,3,previous);await migrateMedia(c,previous,[...CORE,...OPTIONAL]);await self.skipWaiting();}));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("maxi-")&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
async function cachedResponse(request,cached){
 if(!cached)return null;
 const range=request.headers.get("range");if(!range)return cached;
 const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||!m[1]&&!m[2])return new Response(null,{status:416});
 const buf=await cached.blob(),size=buf.size;
 let from=m[1]?Number(m[1]):Math.max(0,size-Number(m[2])),to=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
 if(from>=size||from>to||!Number.isSafeInteger(from)||!Number.isSafeInteger(to))return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+size}});
 const headers=new Headers(cached.headers);headers.delete("Content-Encoding");headers.set("Content-Range","bytes "+from+"-"+to+"/"+size);headers.set("Content-Length",String(to-from+1));headers.set("Accept-Ranges","bytes");
 return new Response(buf.slice(from,to+1),{status:206,headers});
}
// Only cache project pages and static resources; room query strings do not create
// duplicate HTML entries. Versioned cache is isolated from previous releases.
const SCOPE=new URL("./",self.location);
const PAGES=new Set(["","index.html","maxi.html","salary.html","bappai.html","jirai.html","games.html","2048.html","party-dice.html","board.html","holdem.html"]);
function classify(url){
 if(!url.pathname.startsWith(SCOPE.pathname))return null;
 const relative=url.pathname.slice(SCOPE.pathname.length);
 if(PAGES.has(relative))return {page:true,key:new URL(relative||"index.html",SCOPE).href};
 if(!/^(?:assets|audio|bgm|img|shared)\/[a-zA-Z0-9_./-]+$/.test(relative)&&! /^(?:manifest\.webmanifest|(?:apple-touch-icon|icon-192|icon-512)\.png)$/.test(relative))return null;
 if(url.search&&!/^\?v=[a-zA-Z0-9._-]+$/.test(url.search))return null;
 return {page:false,key:url.href};
}
function network(e,cache,key){
 const work=fetch(e.request).then(r=>({r,saved:r.status===200&&!e.request.headers.has("range")?cache.put(key,r.clone()).catch(()=>{}):Promise.resolve()}));
 // Cache writes run in the background instead of delaying the response body.
 e.waitUntil?.(work.then(x=>x.saved,()=>{}));
 return work.then(x=>x.r);
}
// Small, known effects can be cached from the very first ranged playback.
// Long BGM continues as a normal range request and is never eagerly downloaded.
function smallCue(url){return /\/(?:audio\/salary\/[a-f0-9]{16}\.mp3|audio\/se\/[a-z0-9-]+\.mp3|audio\/party\/(?:boom|drum|flip|hit|lose|safe|special|tap|tick|chip|roll|land|step|merge|slide|shogi|four)\.mp3)$/i.test(new URL(url).pathname);}
const cueFlights=new Map();
function completeCue(e,cache,key){
 let work=cueFlights.get(key);
 if(!work){
  const headers=new Headers(e.request.headers);headers.delete("range");headers.delete("if-range");
  const full=new Request(e.request,{headers});
  work=fetch(full).then(r=>r.status===200?{r,saved:cache.put(key,r.clone()).catch(()=>{})}:null,()=>null);
  cueFlights.set(key,work);
  const done=()=>{if(cueFlights.get(key)===work)cueFlights.delete(key);};
  work.then(x=>x?.saved,()=>{}).then(done,done);
 }
 e.waitUntil?.(work.then(x=>x?.saved,()=>{}));
 return work.then(x=>x?cachedResponse(e.request,x.r.clone()):network(e,cache,key));
}
// A game link can warm its own track while the user is selecting it. A
// cache miss never waits for a full song: streaming takes priority and
// cancels unfinished prefetch, avoiding a second large download.
const WARM_MUSIC=new Set([...FILES.filter(f=>/^\.\/audio\/curated\//.test(f)).map(f=>f.slice(2)),"audio/party/jirai.mp3","audio/party/maxi.mp3","bgm/home.mp3"]);
let musicWarm=null;
function cancelMusicWarm(key){if(musicWarm&&(!key||musicWarm.key===key)){musicWarm.abort.abort();musicWarm=null;}}
function warmMusic(track){
 if(!WARM_MUSIC.has(track))return Promise.resolve();
 const key=new URL(track,SCOPE).href;
 if(musicWarm?.key===key)return musicWarm.task;
 cancelMusicWarm();
 const abort=new AbortController(),flight={key,abort,task:null};musicWarm=flight;
 flight.task=(async()=>{try{
  const c=await caches.open(C);if(abort.signal.aborted||await c.match(key)||abort.signal.aborted)return;
  const r=await fetch(key,{signal:abort.signal,cache:"force-cache"});if(r.status===200&&!abort.signal.aborted)await c.put(key,r);
 }catch{}finally{if(musicWarm===flight)musicWarm=null;}})();
 return flight.task;
}
self.addEventListener("message",e=>{if(e.data?.type==="YUTO_WARM_MUSIC"&&typeof e.data.track==="string"&&WARM_MUSIC.has(e.data.track))e.waitUntil(warmMusic(e.data.track));});
const NAV_WAIT=900;
async function serve(e,kind){
 const cache=await caches.open(C),cached=await cache.match(kind.key);
 if(!kind.page&&cached)return cachedResponse(e.request,cached);
 if(!kind.page&&musicWarm?.key===kind.key)cancelMusicWarm(kind.key);
 // Normal link navigation uses the installed version's page directly. Explicit
 // reloads, forced revalidation and uncached pages still go to the network.
 // The browser checks for a new service worker on navigation; each release
 // installs its complete versioned shell before activation.
 if(kind.page&&cached&&e.request.mode==="navigate"&&e.request.cache==="default"&&!e.request.headers.has("range")&&!/no-cache|no-store|max-age\s*=\s*0/i.test(e.request.headers.get("cache-control")||"")&&!/no-cache/i.test(e.request.headers.get("pragma")||""))return cached;
 if(!kind.page&&e.request.headers.has("range")&&smallCue(kind.key))return completeCue(e,cache,kind.key);
 if(kind.page&&e.request.headers.has("range"))return fetch(e.request);
 const request=network(e,cache,kind.key).catch(()=>null);
 if(!cached)return await request||Response.error();
 // Reloads remain network-first, but don't hang on a failing/slow connection.
 let timer;const timeout=new Promise(r=>{timer=setTimeout(()=>r(null),NAV_WAIT);});
 const online=await Promise.race([request,timeout]);clearTimeout(timer);
 return online&&online.status<500?online:cached;
}
self.addEventListener("fetch",e=>{
 const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin)return;
 const kind=classify(u);if(!kind)return;
 e.respondWith(serve(e,kind).catch(async()=>{try{return await fetch(e.request);}catch{return Response.error();}}));
});



