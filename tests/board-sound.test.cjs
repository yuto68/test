const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {cueFor}=require('../shared/board-sound');
test('sound follows committed sequences only; terminal and reveal cues have priority',()=>{
 const a={key:'cpu:1',seq:3};assert.equal(cueFor(null,a),null);assert.equal(cueFor(a,a),null);assert.equal(cueFor(a,{key:'cpu:2',seq:4}),null);assert.equal(cueFor(a,{...a,seq:2}),null);
 assert.equal(cueFor(a,{...a,seq:4,check:true}), 'check');assert.equal(cueFor(a,{...a,seq:4,reveal:true}),'reveal');assert.equal(cueFor(a,{...a,seq:4,reveal:true,outcome:'win'}),'win');
});
test('gesture unlock, saved independent toggles, background pause, one cue per sequence',async()=>{
 const controls={'board-se':{},'board-bgm':{}},events={},played=[],audio=[],store=new Map([["game-polish-common",JSON.stringify({music:false})]]);
 const document={hidden:false,getElementById:k=>controls[k],addEventListener:(k,f)=>events[k]=f};
 class Audio{constructor(path){this.path=path;this.paused=true;audio.push(this);}play(){this.paused=false;played.push(this.path);return Promise.resolve();}pause(){this.paused=true;}}
 const window={document,Audio,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../shared/board-sound'),'utf8'),{window});
 const f=window.BoardSound.create(),s={key:'game',seq:0};f.observe(s);f.observe({...s,seq:1});assert.deepEqual(played,[]);
 events.pointerdown();f.observe({...s,seq:2,move:'flip'});f.observe({...s,seq:2,move:'flip'});assert.deepEqual(played,['audio/party/flip.mp3']);
 controls['board-bgm'].checked=true;controls['board-bgm'].onchange();assert.equal(audio.at(-1).loop,true);
 document.hidden=true;events.visibilitychange();assert.ok(audio.every(a=>a.paused));f.observe({...s,seq:3,outcome:'lose'});
 document.hidden=false;events.visibilitychange();assert.equal(played.at(-1),'audio/curated/reversi-v2.mp3');assert.equal(played.filter(p=>p.endsWith('lose.mp3')).length,0);
 controls['board-se'].checked=false;controls['board-se'].onchange();f.observe({...s,seq:4});assert.equal(played.length,3);
 assert.deepEqual(JSON.parse(store.get('yuto-board-sound-v1')),{enabled:false,music:true});assert.equal(window.BoardSound.create() && controls['board-se'].checked,false);
});
test('zero master volume allocates no audio and background observations never vibrate',()=>{let allocations=0,vibrations=0;const events={},document={hidden:false,getElementById:()=>null,addEventListener:(k,f)=>events[k]=f};const window={document,Audio:class{constructor(){allocations++;}},navigator:{vibrate(){vibrations++;}},localStorage:{getItem:k=>k==='game-polish-common'?JSON.stringify({music:true,musicVol:0,seVol:0,vib:true}):null}};vm.runInNewContext(fs.readFileSync(require.resolve('../shared/board-sound'),'utf8'),{window});const f=window.BoardSound.create();events.pointerdown();f.observe({key:'x',seq:1});f.observe({key:'x',seq:2});assert.equal(allocations,0);assert.equal(vibrations,1);document.hidden=true;f.observe({key:'x',seq:3});assert.equal(vibrations,1);});

test('finished, failed and superseded audio releases its media; stale callbacks cannot stop the next cue',async()=>{
 const audio=[],events={},windowEvents={};let rejectNext=false;
 const document={hidden:false,getElementById:()=>null,addEventListener:(k,f)=>events[k]=f};
 class Audio{constructor(path){this.path=path;this.paused=true;this.released=false;audio.push(this);}play(){this.paused=false;if(rejectNext){rejectNext=false;return Promise.reject(new Error('blocked'));}return Promise.resolve();}pause(){this.paused=true;}removeAttribute(k){assert.equal(k,'src');this.released=true;}load(){}}
 const window={document,Audio,addEventListener:(k,f)=>windowEvents[k]=f,localStorage:{getItem:k=>k==="game-polish-common"?JSON.stringify({music:false}):null}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../shared/board-sound'),'utf8'),{window});
 const f=window.BoardSound.create();events.pointerdown();f.observe({key:'repeat',seq:0});
 for(let i=1;i<=100;i++){f.observe({key:'repeat',seq:i});const a=audio.at(-1);assert.ok(audio.slice(0,-1).every(x=>x.released));a.onended();assert.ok(a.released&&a.paused);assert.equal(a.onended,null);}
 f.observe({key:'repeat',seq:101});const late=audio.at(-1).onended;f.observe({key:'repeat',seq:102});const current=audio.at(-1);late();assert.equal(current.released,false);
 current.onerror();assert.equal(current.released,true);
 rejectNext=true;f.observe({key:'repeat',seq:103});await new Promise(r=>setImmediate(r));assert.equal(audio.at(-1).released,true);
 f.observe({key:'repeat',seq:104});windowEvents.pagehide();assert.equal(audio.at(-1).released,true);
});
