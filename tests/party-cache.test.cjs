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
 assert.ok(!combined.includes('./bgm/league.mp3'));assert.ok(combined.includes('./assets/party/maxi-board.webp'));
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
 for(const path of ['./2048.html','./shared/number-merge.js?v=10','./shared/number-merge.css?v=4','./games.html','./shared/game-portal.js?v=13','./shared/game-portal.css?v=12'])assert.ok(f.hits[0].includes(path),path);
 const url='https://example.com/test/2048.html';f.cached.set(url,new Response('puzzle'));f.events.fetch({request:new Request(url+'?from=portal'),respondWith:r=>p=r});assert.equal(await(await p).text(),'puzzle');
});

test('three offline board variants share a precached shell and preserve URL query on navigation',async()=>{
 const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;
 for(const path of ['./board.html','./shared/board-sound.js?v=4','./shared/board-rules.js?v=7','./shared/board-ui.js?v=17','./shared/board-online.js?v=8','./shared/board-ui.css?v=12','./shared/friend-ranking.js?v=8'])assert.ok(f.hits[0].includes(path),path);
 const url='https://example.com/test/board.html';f.cached.set(url,new Response('board'));for(const game of ['reversi','shogi','four']){f.events.fetch({request:new Request(url+'?game='+game),respondWith:r=>p=r});assert.equal(await(await p).text(),'board');}
});
test('8-seat holdem shell and all its scripts are precached including room-link navigation',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;for(const path of ['./holdem.html','./shared/holdem-table.js?v=4','./shared/holdem-room.js?v=4','./shared/holdem-ui.js?v=13','./shared/holdem-table.css?v=6'])assert.ok(f.hits[0].includes(path),path);const url='https://example.com/test/holdem.html';f.cached.set(url,new Response('holdem'));f.events.fetch({request:new Request(url+'?room=ABC123'),respondWith:r=>p=r});assert.equal(await(await p).text(),'holdem');});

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
test('common records module is in core offline cache',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;assert.ok(f.hits[0].includes('./shared/player-records.js?v=6'));});
test('full backup validator and all its dependencies are in offline core',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;for(const k of ['all-game-transfer.js?v=6','party-transfer.js','save-guard.js?v=2','board-rules.js?v=7','board-online.js?v=8','holdem-table.js?v=4'])assert.ok(f.hits[0].includes('./shared/'+k),k);});
test('new portal model is precached for offline navigation',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;assert.ok(f.hits[0].includes('./shared/portal-model.js?v=18'));});
test('optional cache warmer caps parallel work at three and completes even after a failed asset',async()=>{const f=fixture();let active=0,peak=0,done=[];const files=['a','b','c','d','e','f'];await f.c.warmOptional({add:async file=>{peak=Math.max(peak,++active);await new Promise(r=>setImmediate(r));active--;done.push(file);if(file==='b')throw Error('missing');}},files);assert.equal(peak,3);assert.deepEqual(done.sort(),files);assert.equal(vm.runInContext('NAV_WAIT',f.c),900);});

test('both dice games use the same offline-ready shell with original query',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;for(const path of ['./party-dice.html','./shared/party-dice.js?v=13','./shared/party-dice-room.js?v=6','./shared/party-dice.css?v=5'])assert.ok(f.hits[0].includes(path));const url='https://example.com/test/party-dice.html';f.cached.set(url,new Response('dice'));for(const game of ['chinchiro','sugoroku']){f.events.fetch({request:new Request(url+'?game='+game),respondWith:r=>p=r});assert.equal(await(await p).text(),'dice');}});
test('shared friend center is available offline in all game types',async()=>{const f=fixture();let p;f.events.install({waitUntil:x=>p=x});await p;for(const path of ['./shared/friend-center.js?v=7','./shared/friend-center.css?v=1'])assert.ok(f.hits[0].includes(path));});
test('updates reuse exact versioned or fingerprinted assets only, while HTML and changed versions are fetched',async()=>{
 const f=fixture(),old=new Map(),copy=new Map(),fetched=[];const scope='https://example.com/test/';
 for(const path of ['shared/game-guide.js?v=7','shared/game-portal.js?v=12','index.html','assets/maxi/normal-01-91f723fdfc8c.jpg','assets/og-image.png'])old.set(scope+path,new Response('old:'+path));
 f.c.caches.keys=async()=>['maxi-v58','other-app'];f.c.caches.open=async name=>name==='maxi-v58'?{match:async k=>old.get(k)?.clone()}:{put:async(k,r)=>copy.set(k,r),addAll:async files=>fetched.push(...files),add:async file=>fetched.push(file)};
 let p;f.events.install({waitUntil:x=>p=x});await p;
 assert.ok(copy.has(scope+'shared/game-guide.js?v=7'));assert.ok(copy.has(scope+'assets/maxi/normal-01-91f723fdfc8c.jpg'));
 assert.ok(fetched.includes('./index.html'));assert.ok(fetched.includes('./assets/og-image.png'));assert.ok(fetched.includes('./shared/game-portal.js?v=13'));assert.ok(!fetched.includes('./shared/game-guide.js?v=7'));
});
