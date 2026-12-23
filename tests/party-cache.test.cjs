const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../sw.js'),'utf8');
function fixture(){const hits=[],events={},cached=new Map(),c={Request,Response,Headers,URL,setTimeout,clearTimeout,location:{origin:'https://example.com'},self:{location:'https://example.com/test/sw.js',addEventListener:(k,f)=>events[k]=f,skipWaiting:()=>Promise.resolve(),clients:{claim(){}}},caches:{open:async()=>({addAll:async a=>{hits.push(['core',...a])},add:async a=>{hits.push(['optional',a]);if(a.endsWith('boom.mp3'))throw Error('miss')},match:async key=>cached.get(key)?.clone(),put:async(key,res)=>{hits.push(['put',key]);cached.set(key,res)}}),match:async req=>cached.get(req.url)?.clone(),keys:async()=>[],delete:async()=>true},fetch:async()=>{throw Error('offline')}};vm.createContext(c);vm.runInContext(source,c);return{c,hits,events,cached};}
test('service worker installs essential files independently of optional failure',async()=>{const f=fixture();let task;f.events.install({waitUntil:p=>task=p});await task;assert.ok(f.hits[0].includes('./index.html'));assert.ok(f.hits.some(x=>x.includes('./audio/party/boom.mp3')));});
test('offline audio range requests return correct bytes and invalid ranges are rejected',async()=>{const f=fixture(),url='https://example.com/test/audio/party/test.mp3';f.cached.set(url,new Response(Uint8Array.from([1,2,3,4,5]),{headers:{'Content-Type':'audio/mpeg'}}));
 for(const [range,status,expected,cr]of [['bytes=1-3',206,[2,3,4],'bytes 1-3/5'],['bytes=-2',206,[4,5],'bytes 3-4/5'],['bytes=3-',206,[4,5],'bytes 3-4/5'],['bytes=7-',416,[],'bytes */5']]){let p;f.events.fetch({request:new Request(url,{headers:{range}}),respondWith:r=>p=r});const res=await p;assert.equal(res.status,status);assert.equal(res.headers.get('Content-Range'),cr);assert.deepEqual([...new Uint8Array(await res.arrayBuffer())],expected);}
});
test('online partial audio responses are not written to CacheStorage',async()=>{const f=fixture(),url='https://example.com/test/audio/party/test.mp3';f.c.fetch=async()=>new Response('ab',{status:206});let p;f.events.fetch({request:new Request(url,{headers:{range:'bytes=0-1'}}),respondWith:r=>p=r});assert.equal((await p).status,206);assert.equal(f.hits.length,0);});
test('initial service worker installation does not preload long music',async()=>{
 const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;const combined=f.hits.flat();
 for(const name of ['bappai','jirai','maxi'])assert.ok(!combined.includes('./audio/party/'+name+'.mp3'));
 assert.ok(!combined.includes('./bgm/league.mp3'));assert.ok(!combined.some(x=>x.includes('audio/original/')||x.includes('audio/curated/')));assert.ok(combined.includes('./assets/party/maxi-board.webp'));
});
test('repeat static resources use current cache without network; unknown query paths bypass cache',async()=>{
 const f=fixture(),url='https://example.com/test/shared/game-guide.js?v=7';f.cached.set(url,new Response('cached'));let requests=0;f.c.fetch=async()=>{requests++;return new Response('network')};
 let p;f.events.fetch({request:new Request(url),respondWith:r=>p=r});assert.equal(await (await p).text(),'cached');assert.equal(requests,0);
 p=null;f.events.fetch({request:new Request('https://example.com/test/shared/game-guide.js?random=1'),respondWith:r=>p=r});assert.equal(p,null);
});
test('slow offline reload returns cached canonical page, then refreshes cache in background',async()=>{
 const f=fixture(),url='https://example.com/test/index.html';f.cached.set(url,new Response('old'));let resolve,timer,bg;
 f.c.fetch=()=>new Promise(r=>resolve=r);f.c.setTimeout=fn=>{timer=fn;return 1};f.c.clearTimeout=()=>{};
 let p;f.events.fetch({request:new Request(url+'?peerhost=example.com'),respondWith:r=>p=r,waitUntil:r=>bg=r});
 await new Promise(r=>setImmediate(r));assert.equal(typeof timer,'function');timer();assert.equal(await (await p).text(),'old');
 resolve(new Response('new'));await bg;assert.equal(await f.cached.get(url).text(),'new');assert.equal(f.cached.has(url+'?peerhost=example.com'),false);
});
test('cached navigation falls back on server error but prefers a fresh successful response',async()=>{
 const f=fixture(),url='https://example.com/test/salary.html';f.cached.set(url,new Response('old'));f.c.fetch=async()=>new Response('bad gateway',{status:503});
 let p;f.events.fetch({request:new Request(url),respondWith:r=>p=r});assert.equal(await (await p).text(),'old');
 f.c.fetch=async()=>new Response('new');f.events.fetch({request:new Request(url),respondWith:r=>p=r});assert.equal(await (await p).text(),'new');
});

test('number puzzle and portal depend only on precached core resources, including canonical offline query navigation',async()=>{
 const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;
 for(const path of ['./2048.html','./shared/number-merge.js?v=14','./shared/number-merge.css?v=4','./games.html','./shared/game-portal.js?v=16','./shared/game-portal.css?v=14'])assert.ok(f.hits[0].includes(path),path);
 const url='https://example.com/test/2048.html';f.cached.set(url,new Response('puzzle'));f.events.fetch({request:new Request(url+'?from=portal'),respondWith:r=>p=r});assert.equal(await(await p).text(),'puzzle');
});

test('three offline board variants share a precached shell and preserve URL query on navigation',async()=>{
 const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;
 for(const path of ['./board.html','./shared/board-sound.js?v=11','./shared/board-rules.js?v=7','./shared/board-ui.js?v=20','./shared/board-online.js?v=10','./shared/board-ui.css?v=13','./shared/friend-ranking.js?v=8'])assert.ok(f.hits[0].includes(path),path);
 const url='https://example.com/test/board.html';f.cached.set(url,new Response('board'));for(const game of ['reversi','shogi','four']){f.events.fetch({request:new Request(url+'?game='+game),respondWith:r=>p=r});assert.equal(await(await p).text(),'board');}
});
test('8-seat holdem shell and all its scripts are precached including room-link navigation',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;for(const path of ['./holdem.html','./shared/holdem-table.js?v=4','./shared/holdem-room.js?v=6','./shared/holdem-ui.js?v=18','./shared/holdem-table.css?v=7'])assert.ok(f.hits[0].includes(path),path);const url='https://example.com/test/holdem.html';f.cached.set(url,new Response('holdem'));f.events.fetch({request:new Request(url+'?room=ABC123'),respondWith:r=>p=r});assert.equal(await(await p).text(),'holdem');});

test("shared return navigation styles are available offline",async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;assert.ok(f.hits[0].includes("./shared/game-navigation.css?v=1"));});


test('all six board artworks are cached, while CSS grid stays independent',async()=>{
 const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;
 for(const name of ['shogi','reversi','four','holdem','win','lose']){
  const asset='./assets/board/'+name+'.webp';
  assert.ok(f.hits.flat().includes(asset),asset);
  const url='https://example.com/test/'+asset.slice(2);f.cached.set(url,new Response('art'));
  f.events.fetch({request:new Request(url),respondWith:r=>p=r});assert.equal(await(await p).text(),'art');
 }
});
test('common records module is in core offline cache',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;assert.ok(f.hits[0].includes('./shared/player-records.js?v=8'));});
test('full backup validator and all its dependencies are in offline core',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;for(const k of ['all-game-transfer.js?v=8','party-transfer.js','save-guard.js?v=2','board-rules.js?v=7','board-online.js?v=10','holdem-table.js?v=4'])assert.ok(f.hits[0].includes('./shared/'+k),k);});
test('new portal model is precached for offline navigation',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;assert.ok(f.hits[0].includes('./shared/portal-model.js?v=24'));});
test('optional cache warmer caps parallel work at three and completes even after a failed asset',async()=>{const f=fixture();let active=0,peak=0,done=[];const files=['a','b','c','d','e','f'];await f.c.warmOptional({add:async file=>{peak=Math.max(peak,++active);await new Promise(r=>setImmediate(r));active--;done.push(file);if(file==='b')throw Error('missing');}},files);assert.equal(peak,3);assert.deepEqual(done.sort(),files);assert.equal(vm.runInContext('NAV_WAIT',f.c),900);});

test('both dice games use the same offline-ready shell with original query',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;for(const path of ['./party-dice.html','./shared/party-dice.js?v=18','./shared/party-dice-room.js?v=8','./shared/party-dice.css?v=6'])assert.ok(f.hits[0].includes(path));const url='https://example.com/test/party-dice.html';f.cached.set(url,new Response('dice'));for(const game of ['chinchiro','sugoroku']){f.events.fetch({request:new Request(url+'?game='+game),respondWith:r=>p=r});assert.equal(await(await p).text(),'dice');}});
test('shared friend center is available offline in all game types',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;for(const path of ['./shared/friend-center.js?v=7','./shared/friend-center.css?v=1'])assert.ok(f.hits[0].includes(path));});
test('updates reuse exact versioned or fingerprinted assets only, while HTML and changed versions are fetched',async()=>{
 const f=fixture(),old=new Map(),copy=new Map(),fetched=[];const scope='https://example.com/test/';
 for(const path of ['shared/game-guide.js?v=7','shared/game-portal.js?v=12','index.html','assets/maxi/normal-01-91f723fdfc8c.jpg','assets/og-image.png'])old.set(scope+path,new Response('old:'+path));
 f.c.caches.keys=async()=>['maxi-v58','other-app'];f.c.caches.open=async name=>name==='maxi-v58'?{match:async k=>old.get(k)?.clone()}:{put:async(k,r)=>copy.set(k,r),addAll:async files=>fetched.push(...files),add:async file=>fetched.push(file)};
 let p;f.events.install({waitUntil:x=>p=x});await p;
 assert.ok(copy.has(scope+'shared/game-guide.js?v=7'));assert.ok(copy.has(scope+'assets/maxi/normal-01-91f723fdfc8c.jpg'));
 assert.ok(fetched.includes('./index.html'));assert.ok(fetched.includes('./assets/og-image.png'));assert.ok(fetched.includes('./shared/game-portal.js?v=16'));assert.ok(!fetched.includes('./shared/game-guide.js?v=7'));
});
test('unchanged mutable artwork is copied across releases after HEAD 304, changed artwork is downloaded normally',async()=>{
 const f=fixture(),scope='https://example.com/test/',old=new Map(),writes=new Map(),fetched=[],heads=[];
 f.c.AbortController=AbortController;
 const keep='assets/board/four.webp',change='assets/board/holdem.webp';
 old.set(scope+keep,new Response('same',{headers:{etag:'"four-original"'}}));
 old.set(scope+change,new Response('old',{headers:{etag:'"holdem-original"'}}));
 f.c.caches.keys=async()=>['maxi-v65'];
 f.c.caches.open=async name=>name==='maxi-v65'?{match:async k=>old.get(k)?.clone(),keys:async()=>[...old.keys()].map(url=>({url}))}:{match:async k=>writes.get(k)?.clone(),put:async(k,r)=>writes.set(k,r),addAll:async files=>fetched.push(...files),add:async file=>fetched.push(file)};
 f.c.fetch=async(url,opts)=>{heads.push([url,opts.method,opts.headers.get('If-None-Match')]);return url.endsWith(keep)?new Response(null,{status:304}):new Response(null,{headers:{etag:'"new"'}});};
 let p;f.events.install({waitUntil:x=>p=x});await p;
 assert.equal(await writes.get(scope+keep).text(),'same');assert.ok(!fetched.includes('./'+keep));assert.ok(fetched.includes('./'+change));assert.ok(!writes.has(scope+change));
 assert.deepEqual(heads.sort(),[[scope+keep,'HEAD','"four-original"'],[scope+change,'HEAD','"holdem-original"']].sort());
});
test('upgrade preserves already downloaded music and portraits without fetching new music or copying changed media',async()=>{
 const f=fixture(),scope='https://example.com/test/',old=new Map(),writes=new Map(),fetched=[],heads=[];
 f.c.AbortController=AbortController;
 const keep='bgm/battle.mp3',changed='bgm/home.mp3',portrait='img/robot_1.png',noValidator='img/robot_2.png';
 for(const file of [keep,changed,portrait])old.set(scope+file,new Response(file,{headers:{etag:'"'+file+'"'}}));
 old.set(scope+noValidator,new Response('unverified'));
 f.c.caches.keys=async()=>['maxi-v65'];f.c.caches.open=async name=>name==='maxi-v65'?{match:async k=>old.get(k)?.clone(),keys:async()=>[...old.keys()].map(url=>({url}))}:{match:async k=>writes.get(k)?.clone(),put:async(k,r)=>writes.set(k,r),addAll:async files=>fetched.push(...files),add:async file=>fetched.push(file)};
 f.c.fetch=async(url,opts)=>{assert.equal(opts.method,'HEAD');heads.push(url);return url.endsWith(changed)?new Response(null,{status:200,headers:{etag:'"changed"'}}):new Response(null,{status:304});};
 let p;f.events.install({waitUntil:x=>p=x});await p;
 for(const path of [keep,portrait])assert.equal(await writes.get(scope+path).text(),path);
 for(const path of [changed,noValidator,'bgm/chairman.mp3'])assert.equal(writes.has(scope+path),false);
 assert.deepEqual(heads.sort(),[keep,changed,portrait].map(p=>scope+p).sort());assert.ok(!fetched.some(p=>p.startsWith('./bgm/')));
});
test('first ranged playback of small effects caches the complete file, subsequent offline ranges work',async()=>{
 const f=fixture(),url='https://example.com/test/audio/salary/80721e60321b742f.mp3';let net=0,p,bg;
 f.c.fetch=async request=>{net++;assert.equal(request.headers.has('range'),false);return new Response(Uint8Array.from([10,20,30,40,50]),{headers:{'Content-Type':'audio/mpeg'}});};
 f.events.fetch({request:new Request(url,{headers:{range:'bytes=1-3'}}),respondWith:r=>p=r,waitUntil:r=>bg=r});
 let r=await p;await bg;assert.equal(r.status,206);assert.equal(r.headers.get('Content-Range'),'bytes 1-3/5');assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[20,30,40]);assert.ok(f.cached.has(url));
 f.c.fetch=async()=>{throw Error('offline');};f.events.fetch({request:new Request(url,{headers:{range:'bytes=0-1'}}),respondWith:r=>p=r});r=await p;assert.equal(r.status,206);assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[10,20]);assert.equal(net,1);
});
test('long music remains streaming and never caches a partial response',async()=>{
 const f=fixture(),url='https://example.com/test/bgm/battle.mp3';let p;
 f.c.fetch=async request=>{assert.equal(request.headers.get('range'),'bytes=0-10');return new Response('audio',{status:206});};
 f.events.fetch({request:new Request(url,{headers:{range:'bytes=0-10'}}),respondWith:r=>p=r});assert.equal((await p).status,206);assert.equal(f.hits.length,0);
});
test('overlapping first requests for the same sound share one full download',async()=>{
 const f=fixture(),url='https://example.com/test/audio/se/hire-ur.mp3';let downloads=0,resolve;const responses=[];
 f.c.fetch=()=>{downloads++;return new Promise(r=>resolve=r);};
 for(const range of ['bytes=0-1','bytes=2-3'])f.events.fetch({request:new Request(url,{headers:{range}}),respondWith:r=>responses.push(r)});
 await new Promise(r=>setImmediate(r));assert.equal(downloads,1);resolve(new Response(Uint8Array.from([1,2,3,4])));
 const results=await Promise.all(responses);assert.deepEqual(await Promise.all(results.map(async r=>[...new Uint8Array(await r.arrayBuffer())])),[[1,2],[3,4]]);assert.equal(downloads,1);
});
test('normal cached link navigations return immediately without a network request, including invite queries',async()=>{
 const f=fixture(),url='https://example.com/test/board.html';f.cached.set(url,new Response('installed board'));let requests=0;
 f.c.fetch=async()=>{requests++;return new Response('network');};
 const req=new Request(url+'?game=shogi&room=ABC123');Object.defineProperty(req,'mode',{value:'navigate'});
 let p;f.events.fetch({request:req,respondWith:r=>p=r});assert.equal(await (await p).text(),'installed board');assert.equal(requests,0);
});
test('explicit reload and forced revalidation retain network-first behavior',async()=>{
 const f=fixture(),url='https://example.com/test/index.html';f.cached.set(url,new Response('installed'));let requests=0;
 f.c.fetch=async()=>{requests++;return new Response('latest');};
 for(const options of [{cache:'reload'},{headers:{'cache-control':'max-age=0'}},{headers:{pragma:'no-cache'}}]){
  const req=new Request(url,options);Object.defineProperty(req,'mode',{value:'navigate'});let p;f.events.fetch({request:req,respondWith:r=>p=r});assert.equal(await (await p).text(),'latest');
 }assert.equal(requests,3);
});
test('uncached normal navigation still fetches the requested page',async()=>{
 const f=fixture(),url='https://example.com/test/salary.html';f.c.fetch=async()=>new Response('first visit');
 const req=new Request(url);Object.defineProperty(req,'mode',{value:'navigate'});let p;f.events.fetch({request:req,respondWith:r=>p=r});assert.equal(await (await p).text(),'first visit');
});

test("selected music prewarm is allowlisted, deduplicated, and serves cached audio ranges",async()=>{
 const f=fixture(),track="audio/curated/reversi-v2.mp3",url="https://example.com/test/"+track;f.c.AbortController=AbortController;
 let downloads=0,resolve,a,b;
 f.c.fetch=async u=>{downloads++;assert.equal(u,url);return new Promise(r=>resolve=r);};
 f.events.message({data:{type:"YUTO_WARM_MUSIC",track:"https://other.example/audio.mp3"},waitUntil:()=>{throw Error("untrusted");}});
 f.events.message({data:{type:"YUTO_WARM_MUSIC",track},waitUntil:p=>a=p});
 f.events.message({data:{type:"YUTO_WARM_MUSIC",track},waitUntil:p=>b=p});
 await new Promise(r=>setImmediate(r));assert.equal(downloads,1);
 resolve(new Response(Uint8Array.from([1,2,3,4]),{headers:{"Content-Type":"audio/mpeg"}}));await Promise.all([a,b]);
 let res;f.events.fetch({request:new Request(url,{headers:{range:"bytes=0-1"}}),respondWith:p=>res=p});
 assert.equal((await res).status,206);assert.deepEqual([...new Uint8Array(await (await res).arrayBuffer())],[1,2]);assert.equal(downloads,1);
});
test("playback never waits for unfinished selected music; background warm aborts and range streams",async()=>{
 const f=fixture(),track="audio/curated/shogi-v2.mp3",url="https://example.com/test/"+track;f.c.AbortController=AbortController;
 let warm,signal,ranges=0;
 f.c.fetch=(req,opts)=>{
  if(typeof req==="string"){signal=opts.signal;return new Promise((resolve,reject)=>signal.addEventListener("abort",()=>reject(Error("aborted")),{once:true}));}
  ranges++;assert.equal(req.headers.get("range"),"bytes=0-10");return Promise.resolve(new Response("stream",{status:206}));
 };
 f.events.message({data:{type:"YUTO_WARM_MUSIC",track},waitUntil:p=>warm=p});await new Promise(r=>setImmediate(r));
 let response;f.events.fetch({request:new Request(url,{headers:{range:"bytes=0-10"}}),respondWith:p=>response=p});
 assert.equal((await response).status,206);await warm;assert.equal(signal.aborted,true);assert.equal(ranges,1);assert.equal(f.cached.has(url),false);
});
