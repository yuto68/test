const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{EventEmitter}=require('node:events');
const src=fs.readFileSync(require.resolve('../shared/rtc-network'),'utf8'),RTC=require('../shared/rtc-network');
test('late ICE observation counts pre-existing SDP candidates without retaining addresses',async()=>{
 class PC extends EventEmitter{addEventListener(k,f){this.on(k,f);}}
 const pc=new PC(),c={peerConnection:pc,open:false};
 pc.localDescription={sdp:'a=candidate:1 1 udp 123 192.168.0.3 4321 typ host\r\na=candidate:2 1 udp 123 203.0.113.9 9876 typ srflx\r\n'};
 pc.remoteDescription={sdp:'a=candidate:3 1 udp 123 203.0.113.42 9876 typ relay\r\n'};
 pc.iceGatheringState='complete';pc.iceConnectionState='checking';const m=RTC.observe(c);
 assert.equal(m.snapshot().localCount,2);assert.equal(m.snapshot().remoteCount,1);
 pc.emit('icecandidate',{candidate:{type:'host'}});pc.emit('icecandidateerror',{errorCode:701,url:'stun:private.example'});
 assert.equal(m.snapshot().localCount,2,'do not double count SDP and events');assert.deepEqual(m.snapshot().iceErrorCodes,[701]);
 const report=new Map([['a',{type:'local-candidate',candidateType:'relay',protocol:'tcp',address:'private'}],['b',{type:'remote-candidate',candidateType:'host'}],['p',{type:'candidate-pair',localCandidateId:'a',remoteCandidateId:'b',nominated:true,state:'succeeded',currentRoundTripTime:.03}],['t',{type:'transport',selectedCandidatePairId:'p'}]]);
 pc.getStats=async()=>report;const r=await m.refresh();assert.deepEqual(r.selectedPair,{local:'relay',remote:'host',protocol:'tcp',rttMs:30});assert.equal(r.localCandidates.relay,1);assert.doesNotMatch(JSON.stringify(r),/192\.168|203\.0\.113|private|9876|sdp|credential/i);
});
test('diagnostic distinguishes absent signaling, room, no candidates, direct and relay failures',()=>{
 const base={serverOpen:true,peerConnection:true,gathering:'complete',ice:'failed',elapsedMs:26000};
 assert.equal(RTC.classify({elapsedMs:13000}),'signaling-failed');assert.equal(RTC.classify({...base,error:'peer-unavailable'}),'room-unavailable');
 assert.equal(RTC.classify(base),'no-local-candidates');assert.equal(RTC.classify({...base,localCount:1}),'no-remote-candidates');assert.equal(RTC.classify({...base,localCount:1,remoteCount:1}),'direct-path-failed');assert.equal(RTC.classify({...base,localCount:1,remoteCount:1,localCandidates:{relay:1}}),'relay-or-path-failed');assert.equal(RTC.classify({...base,channelOpen:true}),'connected');
 assert.equal(RTC.classify({serverOpen:true,role:'host',elapsedMs:60000}),'waiting-for-guest');
});
function fixture(endpoint,fetch){const root={SiteConfig:{RTC_ICE_ENDPOINT:endpoint},fetch,location:{href:'https://example.test/game.html'}};const ctx={window:root,URL,AbortController,setTimeout,clearTimeout,Date};vm.runInNewContext(src,ctx);return root.YutoRTC;}
test('optional short-lived TURN credentials are fetched once, validated, memory-only; STUN stays enabled',async()=>{
 let calls=0;const r=fixture('https://relay.example/ice',async(url,opts)=>{calls++;assert.equal(opts.credentials,'omit');assert.equal(opts.cache,'no-store');return {ok:true,json:async()=>({ttlSeconds:120,iceServers:[{urls:['turn:relay.example:3478?transport=udp','turns:relay.example:443?transport=tcp','https://invalid'],username:'u',credential:'s'},{urls:'turn:bad.example',username:'',credential:'x'}]})};});
 await Promise.all([r.prepare(),r.prepare()]);assert.equal(calls,1);assert.equal(r.relayStatus,'ready');const config=r.config();assert.equal(config.iceServers.length,4);assert.equal(config.iceServers[3].urls.length,2);config.iceServers[3].urls.push('bad');assert.equal(r.config().iceServers[3].urls.length,2);assert.doesNotMatch(JSON.stringify(r.observe({}).snapshot()),/"u"|"s"|relay\.example/);
});
test('no relay fetch when no endpoint or URL contains credentials; outage falls back to STUN',async()=>{
 for(const endpoint of [null,'http://relay.example/ice','https://u:p@relay.example/ice','https://relay.example/ice?key=secret']){const r=fixture(endpoint,()=>{throw Error('must not fetch');});await r.prepare();assert.equal(r.config().iceServers.length,3);}
 const r=fixture('https://relay.example/ice',async()=>{throw Error('unavailable');});await r.prepare();assert.equal(r.relayStatus,'unavailable');assert.equal(r.config().iceServers.length,3);
});
test('all online game shells load the shared network helper; diagnostic link and offline cache exist',()=>{
 const read=p=>fs.readFileSync(require('node:path').join(__dirname,'..',p),'utf8');
 for(const f of ['maxi','salary','bappai','jirai','board','holdem','party-dice','index','net-check'])assert.match(read(f+'.html'),/shared\/rtc-network\.js\?v=2/,f);
 assert.match(read('shared/game-header.js'),/net-check\.html/);assert.match(read('sw.js'),/\.\/net-check\.html/);
});
test('observer binds even if PeerJS creates its RTCPeerConnection after the DataConnection',()=>{
 const c={open:false},m=RTC.observe(c);assert.equal(m.snapshot().peerConnection,false);
 c.peerConnection={localDescription:{sdp:'a=candidate:1 1 udp 1 192.0.2.1 8 typ host'},iceGatheringState:'complete'};
 assert.equal(m.snapshot().peerConnection,true);assert.equal(m.snapshot().localCount,1);
});
test('diagnostic retries a stalled guest offer after the host becomes available, retaining the failure summary',async()=>{
 const nodes=new Map(),timers=new Map(),intervals=new Map(),peers=[];let now=1000,id=0;
 const doc={getElementById(k){if(!nodes.has(k))nodes.set(k,{});return nodes.get(k);},documentElement:{dataset:{}}};
 class Peer extends EventEmitter{constructor(){super();peers.push(this);}connect(){const c=new EventEmitter();c.open=false;c.close=()=>{};return c;}destroy(){}}
 const root={Peer,addEventListener(){},YutoRTC:{...RTC,prepare:async()=>{},observe:()=>({refresh:async()=>{},snapshot:()=>({peerConnection:true,ice:'new',gathering:'complete',localCount:5,remoteCount:0})})}};
 const ctx={window:root,document:doc,location:{href:'https://example.test/net-check.html',hash:'#join=1234567890ABCDEF1234'},URL,URLSearchParams,Date:{now:()=>now},crypto:{getRandomValues(x){return x;}},setTimeout(fn,ms){timers.set(++id,{fn,ms});return id;},clearTimeout(i){timers.delete(i);},setInterval(fn){intervals.set(++id,fn);return id;},clearInterval(i){intervals.delete(i);}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../shared/net-check.js'),'utf8'),ctx);
 const settle=()=>new Promise(resolve=>setImmediate(resolve)),read=()=>JSON.parse(doc.getElementById('report').textContent);
 doc.getElementById('join').onclick();await settle();peers[0].emit('open');
 now+=29000;await [...intervals.values()][0]();assert.equal(read().diagnosis,'no-remote-candidates');
 assert.equal(timers.size,1);const t=[...timers.values()][0];assert.equal(t.ms,3000);t.fn();await settle();assert.equal(peers.length,2);
 assert.equal(read().attempt,2);assert.equal(read().previousAttempt.diagnosis,'no-remote-candidates');assert.equal(read().previousAttempt.localCount,5);
 doc.getElementById('stop').onclick();assert.equal(read().attempt,0);
});
test('actual user report: network candidates exist, connection fails even if ICE is disconnected, 701 remains advisory',()=>{
 const r={serverOpen:true,channelOpen:false,peerConnection:true,ice:'disconnected',connection:'failed',gathering:'complete',localCount:6,remoteCount:2,localCandidates:{host:4,srflx:2},remoteCandidates:{host:1,srflx:1},iceErrorCodes:[701],elapsedMs:49894};
 assert.equal(RTC.classify(r),'direct-path-failed');assert.match(RTC.explain(r),/双方.*直接通信できません/);assert.match(RTC.explain(r),/一部.*701/);
 assert.equal(RTC.classify({...r,elapsedMs:1000,gathering:'gathering'}),'direct-path-failed');
 assert.equal(RTC.classify({...r,connection:'connected',ice:'connected',channelOpen:true,exchange:false,channelOpenMs:13000}),'no-exchange');
 assert.equal(RTC.classify({...r,channelOpen:true,exchange:true}),'connected');
});
test('tracker retains anonymous previous failure during retry',()=>{
 const tracker=RTC.track(),pc={localDescription:{sdp:'a=candidate:1 1 udp 1 192.0.2.1 8 typ host'},remoteDescription:{sdp:'a=candidate:2 1 udp 2 203.0.113.2 9 typ srflx'},iceConnectionState:'disconnected',connectionState:'failed',iceGatheringState:'complete'};
 tracker.watch({peerConnection:pc});const r=tracker.failed({role:'guest',serverOpen:true,channelOpen:false});
 assert.equal(r.diagnosis,'direct-path-failed');tracker.watch({});const retry=tracker.report({role:'guest',serverOpen:true});assert.equal(retry.previousAttempt.diagnosis,'direct-path-failed');
 assert.doesNotMatch(JSON.stringify(retry),/192\.0\.2|203\.0\.113/);tracker.clear();assert.equal(tracker.report().previousAttempt,null);
});
test('single device STUN probe gathers candidates and closes without camera, relay or a peer',async()=>{
 let instance;class PC extends EventEmitter{
  constructor(config){super();instance=this;this.config=config;this.iceGatheringState='new';}
  addEventListener(k,f){this.on(k,f);}
  createDataChannel(){this.channel=true;}
  async createOffer(){return {type:'offer'};}
  async setLocalDescription(){this.localDescription={sdp:'a=candidate:1 1 udp 1 192.0.2.1 8 typ host\na=candidate:2 1 udp 2 203.0.113.2 9 typ srflx'};this.emit('icecandidateerror',{errorCode:701,url:'stun:private'});this.iceGatheringState='complete';this.emit('icegatheringstatechange');}
  close(){this.closed=true;}
 }
 const root={RTCPeerConnection:PC},ctx={window:root,URL,AbortController,setTimeout,clearTimeout,Date};vm.runInNewContext(src,ctx);
 const r=await root.YutoRTC.preflight();assert.equal(r.diagnosis,'external-candidates');assert.equal(r.localCount,2);assert.equal(r.iceErrorCodes[0],701);assert.ok(instance.closed&&instance.channel);assert.ok(instance.config.iceServers.every(x=>x.urls.startsWith('stun:')));assert.doesNotMatch(JSON.stringify(r),/192\.0\.2|203\.0\.113|private/);
});
test('a lost selected candidate pair is no longer displayed after stats remove it',async()=>{
 const pc={getStats:async()=>new Map([['a',{type:'local-candidate',candidateType:'host'}],['b',{type:'remote-candidate',candidateType:'srflx'}],['p',{type:'candidate-pair',localCandidateId:'a',remoteCandidateId:'b',nominated:true,state:'succeeded'}]])},m=RTC.observe({peerConnection:pc});
 assert.ok((await m.refresh()).selectedPair);pc.getStats=async()=>new Map();assert.equal((await m.refresh()).selectedPair,null);
});
test('all online room screens visibly link to the no-account diagnostic',()=>{
 for(const f of ['maxi','salary','bappai','jirai','board','holdem','party-dice'])assert.match(fs.readFileSync(require('node:path').join(__dirname,'..',f+'.html'),'utf8'),/net-check\.html/,f);
 assert.match(fs.readFileSync(require('node:path').join(__dirname,'..','net-check.html'),'utf8'),/端末単体の通信チェック/);
});
