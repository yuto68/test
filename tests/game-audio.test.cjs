const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../shared/game-audio'),'utf8');
function fixture(page="",search=""){
 const ev={},wev={},fetches=[],starts=[],stops=[],store=new Map();let now=100,contextCount=0,allowed=true,delayed=false;const resumes=[];const attrs={};
 class AC{
  constructor(){contextCount++;this.state='suspended';this.sampleRate=32000;this.destination={};}
  resume(){if(!allowed)return Promise.reject(new Error('NotAllowedError'));if(delayed)return new Promise(r=>resumes.push(()=>{this.state='running';r();}));this.state='running';return Promise.resolve();}
  suspend(){this.state='suspended';return Promise.resolve();}
  createBufferSource(){return {connect(){},disconnect(){},start(){starts.push(this.buffer);},stop(){stops.push(1);}}}
  createGain(){return {gain:{value:0},connect(){},disconnect(){}}}
  createBuffer(ch,n){return {getChannelData:()=>new Float32Array(n)};}
  decodeAudioData(){return Promise.resolve({decoded:true});}
 }
 class Offline{decodeAudioData(){return Promise.resolve({decoded:true});}}
 const controls={};
 const doc={hidden:false,documentElement:{setAttribute(k,v){attrs[k]=v;}},getElementById:k=>controls[k]||null,addEventListener:(k,f)=>ev[k]=f};
 const window={document:doc,location:{pathname:"/test/"+page,search},AudioContext:AC,OfflineAudioContext:Offline,localStorage:{getItem:k=>store.get(k)||null},performance:{now:()=>now},fetch:async p=>{fetches.push(p);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(10)}},addEventListener:(k,f)=>wev[k]=f};
 vm.runInNewContext(source,{window,Promise,Date,Math,Number,Float32Array,Map,Set});
 const b={id:'test',disabled:false,getAttribute:()=>null,closest:()=>null};
 const event={target:{closest:()=>b},isTrusted:true,isPrimary:true,button:0};
 return {window,ev,wev,doc,attrs,starts,stops,fetches,store,controls,b,event,delay:()=>delayed=true,resume:()=>{delayed=false;resumes.splice(0).forEach(f=>f());},next:()=>now+=70,advance:ms=>now+=ms,allow:v=>allowed=v,contexts:()=>contextCount};
}
test('current-game cues predecode, tap first, without starting actual audio; pointer and gameplay tap deduplicate',async()=>{
 const f=fixture('holdem.html');await new Promise(r=>setImmediate(r));assert.equal(f.contexts(),0);assert.equal(new Set(f.fetches).size,7);assert.equal(f.fetches[0],'audio/party/tap.mp3');
 f.ev.pointerdown(f.event);assert.equal(f.contexts(),1);assert.equal(f.starts.length,1);assert.equal(f.starts[0].decoded,true);
 f.window.YutoAudio.play('audio/party/tap.mp3',.8);assert.equal(f.starts.length,1);
 f.window.YutoAudio.play('audio/party/chip.mp3',.8);assert.equal(f.starts.length,2);assert.equal(f.starts[1].decoded,true);
 f.next();f.ev.click({...f.event,type:"click",detail:1});assert.equal(f.starts.length,2);f.next();f.ev.click({...f.event,type:"click",detail:0});assert.equal(f.starts.length,3);f.next();f.ev.click({...f.event,type:"click",detail:0});assert.equal(f.starts.length,4);
});
test('mute, disabled controls, hidden documents, and rapid effect limits',async()=>{
 const f=fixture();await new Promise(r=>setImmediate(r));f.b.disabled=true;f.ev.pointerdown(f.event);assert.equal(f.starts.length,0);
 f.b.disabled=false;f.controls['board-se']={checked:false};f.ev.pointerdown(f.event);assert.equal(f.starts.length,0);
 f.controls['board-se'].checked=true;f.ev.pointerdown(f.event);assert.equal(f.starts.length,1);
 for(let i=0;i<10;i++){f.next();f.window.YutoAudio.play('audio/party/merge.mp3');}
 assert.ok(f.stops.length>=5);f.doc.hidden=true;f.ev.visibilitychange();const count=f.starts.length;f.window.YutoAudio.play('audio/party/boom.mp3');assert.equal(f.starts.length,count);
 f.doc.hidden=false;f.ev.visibilitychange();f.store.set('game-polish-common',JSON.stringify({seVol:0}));f.window.YutoAudio.play('audio/party/boom.mp3');assert.equal(f.starts.length,count);
});
test('every actual game and launcher load fast audio; service worker caches shared script',()=>{
 for(const game of ['index','maxi','bappai','jirai','salary','2048','board','holdem','party-dice'])assert.match(fs.readFileSync(require.resolve('../'+game+'.html'),'utf8'),/shared\/game-audio\.js\?v=6/);
 assert.match(fs.readFileSync(require.resolve('../sw.js'),'utf8'),/\.\/shared\/game-audio\.js\?v=6/);
});

test("first blocked touch resumes on release, later touch sounds immediately on contact",async()=>{
 const f=fixture();await new Promise(r=>setImmediate(r));const e={...f.event,pointerType:"touch",pointerId:1,clientX:10,clientY:12};
 f.allow(false);f.ev.pointerdown({...e,type:"pointerdown"});assert.equal(f.starts.length,0);
 f.allow(true);f.ev.pointerup({...e,type:"pointerup"});assert.equal(f.starts.length,1);f.ev.click({...e,type:"click"});assert.equal(f.starts.length,1);
 f.next();f.ev.pointerdown({...e,type:"pointerdown"});assert.equal(f.starts.length,2);
 f.ev.pointerup({...e,type:"pointerup"});f.ev.click({...e,type:"click"});assert.equal(f.starts.length,2);
});
test("running touch, pen and mouse presses sound once across a long hold and gameplay tap",async()=>{
 for(const pointerType of ["touch","pen","mouse"]){
  const f=fixture();await new Promise(r=>setImmediate(r));f.window.YutoAudio.unlock();
  const e={...f.event,pointerType,pointerId:1,clientX:10,clientY:12};
  f.ev.pointerdown({...e,type:"pointerdown"});assert.equal(f.starts.length,1,pointerType);
  f.advance(1000);f.ev.pointerup({...e,type:"pointerup"});f.ev.click({...e,type:"click"});
  f.window.YutoAudio.play("audio/party/tap.mp3");assert.equal(f.starts.length,1,pointerType);
  f.next();f.ev.pointerdown({...e,type:"pointerdown"});assert.equal(f.starts.length,2,pointerType);
 }
});
test("a blocked drag/cancel never queues a delayed tap; disabled and muted touch stays silent",async()=>{
 const f=fixture();await new Promise(r=>setImmediate(r));let e={...f.event,pointerType:"touch",pointerId:1,clientX:10,clientY:12};
 f.allow(false);f.ev.pointerdown({...e,type:"pointerdown"});f.allow(true);f.ev.pointerup({...e,clientX:70,type:"pointerup"});assert.equal(f.starts.length,0);
 f.allow(false);f.doc.hidden=true;f.ev.visibilitychange();f.doc.hidden=false;
 f.ev.pointerdown({...e,type:"pointerdown"});f.ev.pointercancel(e);f.allow(true);f.ev.pointerup({...e,type:"pointerup"});assert.equal(f.starts.length,0);
 f.b.disabled=true;f.ev.pointerdown(e);f.ev.pointerup(e);assert.equal(f.starts.length,0);
 f.b.disabled=false;f.store.set("game-polish-common",JSON.stringify({seVol:0}));f.ev.pointerdown(e);f.ev.pointerup(e);assert.equal(f.starts.length,0);
});
test("launcher prewarm maps all eleven games and never accepts external or unknown links",()=>{
 const {musicTrackForURL}=require('../shared/game-audio'),base="https://example.com/test/";
 const routes={"bappai.html":"audio/curated/bappai.mp3","jirai.html":"audio/party/jirai.mp3","maxi.html":"audio/party/maxi.mp3","party-dice.html?game=chinchiro":"audio/curated/chinchiro.mp3","party-dice.html?game=sugoroku":"audio/curated/sugoroku.mp3","board.html?game=reversi":"audio/curated/reversi-v2.mp3","board.html?game=shogi":"audio/curated/shogi-v2.mp3","board.html?game=four":"audio/curated/four.mp3","holdem.html":"audio/curated/holdem.mp3","salary.html":"bgm/home.mp3","2048.html":"audio/curated/2048.mp3","./":"audio/curated/portal.mp3"};
 for(const [url,path] of Object.entries(routes))assert.equal(musicTrackForURL(url,base),path,url);
 for(const url of ["https://other.example/test/board.html","/board.html","unknown.html","audio/curated/portal.mp3"])assert.equal(musicTrackForURL(url,base),null,url);
});
test("only selected music-enabled links send a deduplicated prewarm, data saver and mute skip it",()=>{
 const {installMusicWarm}=require('../shared/game-audio'); // execute the module in a realistic browser scope
 let p={music:true,musicVol:.35},sent=[],listeners={},connection={saveData:false,effectiveType:"4g"};
 const doc={hidden:false,addEventListener:(k,fn)=>listeners[k]=fn};
 const window={document:doc,location:{href:"https://example.com/test/index.html"},navigator:{connection,serviceWorker:{controller:{postMessage:m=>sent.push(m.track)}}},localStorage:{getItem:()=>JSON.stringify(p)}};
 vm.runInNewContext(source,{window,URL,Date});
 const e={isTrusted:true,isPrimary:true,button:0,target:{closest:()=>({href:"https://example.com/test/board.html?game=shogi"})}};
 listeners.pointerdown(e);listeners.focusin(e);listeners.click(e);assert.deepEqual(sent,["audio/curated/shogi-v2.mp3"]);
 const next={...e,target:{closest:()=>({href:"https://example.com/test/2048.html"})}};
 p.music=false;listeners.pointerdown(next);p.music=true;connection.saveData=true;listeners.pointerdown(next);
 connection.saveData=false;connection.effectiveType="2g";listeners.pointerdown(next);assert.equal(sent.length,1);
 connection.effectiveType="4g";listeners.pointerdown(next);assert.deepEqual(sent,["audio/curated/shogi-v2.mp3","audio/curated/2048.mp3"]);
});

test("launcher fetches tap only; each game loads its own small cue plan",async()=>{const {cuePlan}=require("../shared/game-audio");const f=fixture();await new Promise(r=>setImmediate(r));assert.deepEqual(f.fetches,["audio/party/tap.mp3"]);for(const [page,search,max] of [["maxi.html","",9],["bappai.html","",9],["jirai.html","",9],["board.html","?game=shogi",6],["board.html","?game=four",6],["board.html","?game=reversi",6],["holdem.html","",7],["party-dice.html","?game=chinchiro",7],["party-dice.html","?game=sugoroku",7],["2048.html","",4],["salary.html","",1]]){const plan=cuePlan({pathname:"/test/"+page,search});assert.equal(plan[0],"audio/party/tap.mp3");assert.equal(plan.length,max);assert.equal(new Set(plan).size,plan.length);}});
test("resume that finishes too late cannot play an old queued tap; next gesture sounds normally",async()=>{const f=fixture();await new Promise(r=>setImmediate(r));f.delay();f.ev.pointerdown({...f.event,type:"pointerdown",pointerType:"mouse"});assert.equal(f.starts.length,0);f.advance(250);f.resume();await new Promise(r=>setImmediate(r));assert.equal(f.starts.length,0);f.ev.pointerdown({...f.event,type:"pointerdown",pointerType:"mouse",timeStamp:340});assert.equal(f.starts.length,1);assert.equal(f.attrs["data-yuto-se-sample"],"decoded");assert.equal(f.attrs["data-yuto-se-dispatch-ms"],"10.00");});
test("prompt activation can play once without scheduling into suspended context; hiding cancels pending effect",async()=>{for(const hidden of [false,true]){const f=fixture();await new Promise(r=>setImmediate(r));f.delay();f.ev.pointerdown({...f.event,type:"pointerdown",pointerType:"mouse"});assert.equal(f.starts.length,0);if(hidden){f.doc.hidden=true;f.ev.visibilitychange();}f.advance(25);f.resume();await new Promise(r=>setImmediate(r));assert.equal(f.starts.length,hidden?0:1);}});

test("rapid intentional presses each play while duplicate game tap is suppressed",async()=>{const f=fixture();await new Promise(r=>setImmediate(r));for(let i=0;i<3;i++){const e={...f.event,pointerType:"mouse",pointerId:1};f.ev.pointerdown({...e,type:"pointerdown"});f.ev.pointerup({...e,type:"pointerup"});f.ev.click({...e,type:"click",detail:1});f.window.YutoAudio.play("audio/party/tap.mp3");f.advance(20);}assert.equal(f.starts.length,3);assert.equal(f.attrs["data-yuto-se-cue"],"audio/party/tap.mp3");});

function retryFixture(){
 const listeners={},timers=new Map(),attrs={};let banner=null,id=0;
 const doc={documentElement:{setAttribute(k,v){attrs[k]=v;}},querySelector:()=>({insertAdjacentElement(_pos,b){banner=b;}}),createElement:()=>({style:{}}),getElementById:()=>banner,addEventListener:(k,fn)=>{(listeners[k]??=[]).push(fn);}};
 const window={document:doc,setTimeout:(fn,delay)=>{timers.set(++id,{fn,delay});return id;},clearTimeout:k=>timers.delete(k)};
 vm.runInNewContext(source,{window,Map,Set});
 const dispatch=(type,props={})=>{for(const fn of listeners[type]||[])fn({isTrusted:true,isPrimary:true,button:0,...props});};
 const flush=()=>{for(const [k,t] of [...timers]){timers.delete(k);t.fn();}};
 return {status:window.YutoBGMStatus,dispatch,flush,banner:()=>banner,attrs,timers};
}
test("BGM state updates immediately but retry layout cannot move a pressed game control before its click",()=>{
 for(const pointerType of ["mouse","touch","pen"]){
  const f=retryFixture();f.status("blocked");assert.equal(f.banner().hidden,false);
  f.dispatch("pointerdown",{pointerType});f.status("loading");f.status("playing");
  assert.equal(f.attrs["data-yuto-bgm-state"],"playing");assert.equal(f.banner().hidden,false);
  f.dispatch("pointerup",{pointerType});assert.equal(f.banner().hidden,false);
  f.dispatch("click",{pointerType});assert.equal(f.banner().hidden,false);
  assert.deepEqual([...f.timers.values()].map(t=>t.delay),[0]);f.flush();assert.equal(f.banner().hidden,true);
 }
});
test("retry appearance also waits during a gesture; canceled or clickless gestures settle the latest status",()=>{
 const f=retryFixture();f.dispatch("pointerdown");f.status("blocked");assert.equal(f.banner(),null);
 f.dispatch("pointercancel");f.flush();assert.equal(f.banner().hidden,false);
 f.dispatch("pointerdown");f.status("playing");f.dispatch("pointerup");assert.deepEqual([...f.timers.values()].map(t=>t.delay),[400]);f.flush();assert.equal(f.banner().hidden,true);
 f.dispatch("keydown",{key:"Enter"});f.status("blocked");assert.equal(f.banner().hidden,true);f.dispatch("click");f.flush();assert.equal(f.banner().hidden,false);
});
