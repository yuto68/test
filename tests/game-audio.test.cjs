const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../shared/game-audio'),'utf8');
function fixture(){
 const ev={},wev={},fetches=[],starts=[],stops=[],store=new Map();let now=100,contextCount=0;
 class AC{
  constructor(){contextCount++;this.state='suspended';this.sampleRate=32000;this.destination={};}
  resume(){this.state='running';return Promise.resolve();}
  suspend(){this.state='suspended';return Promise.resolve();}
  createBufferSource(){return {connect(){},disconnect(){},start(){starts.push(this.buffer);},stop(){stops.push(1);}}}
  createGain(){return {gain:{value:0},connect(){},disconnect(){}}}
  createBuffer(ch,n){return {getChannelData:()=>new Float32Array(n)};}
  decodeAudioData(){return Promise.resolve({decoded:true});}
 }
 class Offline{decodeAudioData(){return Promise.resolve({decoded:true});}}
 const controls={};
 const doc={hidden:false,getElementById:k=>controls[k]||null,addEventListener:(k,f)=>ev[k]=f};
 const window={document:doc,AudioContext:AC,OfflineAudioContext:Offline,localStorage:{getItem:k=>store.get(k)||null},performance:{now:()=>now},fetch:async p=>{fetches.push(p);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(10)}},addEventListener:(k,f)=>wev[k]=f};
 vm.runInNewContext(source,{window,Promise,Date,Math,Number,Float32Array,Map,Set});
 const b={id:'test',disabled:false,getAttribute:()=>null,closest:()=>null};
 const event={target:{closest:()=>b},isTrusted:true,isPrimary:true,button:0};
 return {window,ev,wev,doc,starts,stops,fetches,store,controls,b,event,next:()=>now+=70,contexts:()=>contextCount};
}
test('all short effects predecode before first gesture without starting actual audio; pointer tap and same gameplay tap deduplicate',async()=>{
 const f=fixture();await new Promise(r=>setImmediate(r));assert.equal(f.contexts(),0);assert.equal(new Set(f.fetches).size,19);
 f.ev.pointerdown(f.event);assert.equal(f.contexts(),1);assert.equal(f.starts.length,1);assert.equal(f.starts[0].decoded,true);
 f.window.YutoAudio.play('audio/party/tap.mp3',.8);assert.equal(f.starts.length,1);
 f.window.YutoAudio.play('audio/party/chip.mp3',.8);assert.equal(f.starts.length,2);assert.equal(f.starts[1].decoded,true);
 f.next();f.ev.click({...f.event,type:"click",detail:0});assert.equal(f.starts.length,2);for(let i=0;i<5;i++)f.next();f.ev.click({...f.event,type:"click",detail:0});assert.equal(f.starts.length,3);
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
 for(const game of ['index','maxi','bappai','jirai','salary','2048','board','holdem','party-dice'])assert.match(fs.readFileSync(require.resolve('../'+game+'.html'),'utf8'),/shared\/game-audio\.js\?v=2/);
 assert.match(fs.readFileSync(require.resolve('../sw.js'),'utf8'),/\.\/shared\/game-audio\.js\?v=2/);
});

test("touch release plays a tap once; following click is deduplicated",async()=>{const f=fixture();await new Promise(r=>setImmediate(r));const e={...f.event,pointerType:"touch",clientX:10,clientY:12};f.ev.pointerdown({...e,type:"pointerdown"});assert.equal(f.starts.length,0);f.ev.pointerup({...e,type:"pointerup"});assert.equal(f.starts.length,1);f.ev.click({...e,type:"click"});assert.equal(f.starts.length,1);});
