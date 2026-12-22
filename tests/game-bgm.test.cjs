const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {trackFor}=require('../shared/game-bgm'),{musicPath}=require('../shared/board-sound');
test('each game has its own distinct shipped BGM (12 unique files)',()=>{
 const paths=[trackFor('/test/'),trackFor('/test/2048.html'),trackFor('/test/party-dice.html','?game=chinchiro'),trackFor('/test/party-dice.html','?game=sugoroku'),...['shogi','four','reversi'].map(game=>musicPath({pathname:'/test/board.html',search:'?game='+game})),musicPath({pathname:'/test/holdem.html',search:''}),'audio/curated/bappai.mp3','audio/party/jirai.mp3','audio/party/maxi.mp3','bgm/home.mp3'];
 assert.equal(new Set(paths).size,12);paths.forEach(p=>assert.ok(fs.statSync(require('node:path').join(__dirname,'..',p)).size>100000,p));
});
test('BGM toggle persists shared settings, attempts playback on arrival, pauses in background and reuses one player',async()=>{
 const store=new Map([['game-polish-common',JSON.stringify({music:true,musicVol:.4,seVol:.6,motion:false,vib:false})]]),evt={},wevt={},players=[],button={setAttribute(k,v){this[k]=v}},setting={};
 const document={hidden:false,getElementById:k=>k==='portal-bgm'?button:k==='music'?setting:null,addEventListener:(k,f)=>evt[k]=f};
 class Audio{constructor(src){this.src=src;this.paused=true;players.push(this);}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}}
 const window={document,location:{pathname:'/test/'},Audio,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},addEventListener:(k,f)=>wevt[k]=f};
 vm.runInNewContext(fs.readFileSync(require.resolve('../shared/game-bgm'),'utf8'),{window,URLSearchParams});
 assert.equal(players.length,1);assert.equal(button['aria-pressed'],'true');evt.pointerdown();await new Promise(r=>setImmediate(r));assert.equal(players.length,1);assert.equal(players[0].volume,.2);assert.equal(players[0].paused,false);
 document.hidden=true;evt.visibilitychange();assert.equal(players[0].paused,true);document.hidden=false;evt.visibilitychange();await new Promise(r=>setImmediate(r));assert.equal(players[0].paused,false);assert.equal(players.length,1);
 button.onclick();assert.equal(players[0].paused,true);assert.equal(setting.checked,false);assert.deepEqual(JSON.parse(store.get('game-polish-common')),{music:false,musicVol:.4,seVol:.6,motion:false,vib:false});wevt.pageshow();assert.equal(players[0].paused,true);
});
test('new BGM controller is loaded only by the three intended pages and precached offline',()=>{
 for(const name of ['index.html','2048.html','party-dice.html'])assert.match(fs.readFileSync(require.resolve('../'+name),'utf8'),/shared\/game-bgm\.js\?v=4/);
 assert.match(fs.readFileSync(require.resolve('../sw.js'),'utf8'),/\.\/shared\/game-bgm\.js\?v=4/);
});
test('blocked arrival playback retries on real touch release without making a second player',async()=>{
 const callbacks={},players=[];
 const doc={hidden:false,getElementById:()=>null,addEventListener:(k,f)=>callbacks[k]=f};
 let allowed=false,attempts=0;
 class Audio{constructor(){this.paused=true;players.push(this);}play(){attempts++;if(!allowed)return Promise.reject(Object.assign(new Error('blocked'),{name:'NotAllowedError'}));this.paused=false;return Promise.resolve();}pause(){this.paused=true;}}
 const window={document:doc,location:{pathname:'/test/2048.html'},Audio,localStorage:{getItem:()=>JSON.stringify({music:true})},addEventListener(){}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../shared/game-bgm'),'utf8'),{window,URLSearchParams});
 await new Promise(r=>setImmediate(r));assert.equal(attempts,1);assert.equal(players[0].paused,true);
 allowed=true;callbacks.touchend();await new Promise(r=>setImmediate(r));assert.equal(attempts,2);assert.equal(players[0].paused,false);assert.equal(players.length,1);
});
test('fresh device automatically attempts BGM, reports actual block and retries, explicit OFF stays off',async()=>{for(const setting of [null,JSON.stringify({music:false})]){const callbacks={},players=[],states=[];let allowed=false;const doc={hidden:false,documentElement:{setAttribute(k,v){states.push(v)}},getElementById:()=>null,addEventListener:(k,f)=>callbacks[k]=f};class Audio{constructor(){this.paused=true;players.push(this)}play(){if(!allowed)return Promise.reject(Object.assign(new Error('blocked'),{name:'NotAllowedError'}));this.paused=false;return Promise.resolve();}pause(){this.paused=true}}const window={document:doc,location:{pathname:'/test/'},Audio,localStorage:{getItem:()=>setting},addEventListener(){}};vm.runInNewContext(fs.readFileSync(require.resolve('../shared/game-bgm'),'utf8'),{window,URLSearchParams});await new Promise(r=>setImmediate(r));if(setting){assert.equal(players.length,0);assert.equal(states.at(-1),'off');}else{assert.equal(players.length,1);assert.equal(states.at(-1),'blocked');allowed=true;callbacks.touchend();await new Promise(r=>setImmediate(r));assert.equal(states.at(-1),'playing');assert.equal(players.length,1);}}});
