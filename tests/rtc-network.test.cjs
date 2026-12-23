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
 for(const f of ['maxi','salary','bappai','jirai','board','holdem','party-dice','index','net-check'])assert.match(read(f+'.html'),/shared\/rtc-network\.js\?v=1/,f);
 assert.match(read('shared/game-header.js'),/net-check\.html/);assert.match(read('sw.js'),/\.\/net-check\.html/);
});
test('observer binds even if PeerJS creates its RTCPeerConnection after the DataConnection',()=>{
 const c={open:false},m=RTC.observe(c);assert.equal(m.snapshot().peerConnection,false);
 c.peerConnection={localDescription:{sdp:'a=candidate:1 1 udp 1 192.0.2.1 8 typ host'},iceGatheringState:'complete'};
 assert.equal(m.snapshot().peerConnection,true);assert.equal(m.snapshot().localCount,1);
});
