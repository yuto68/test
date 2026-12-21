const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {trackFor}=require('../shared/game-bgm'),{musicPath}=require('../shared/board-sound');
test('each game has its own original shipped BGM (12 unique files)',()=>{
 const paths=[trackFor('/test/'),trackFor('/test/2048.html'),trackFor('/test/party-dice.html','?game=chinchiro'),trackFor('/test/party-dice.html','?game=sugoroku'),...['shogi','four','reversi'].map(game=>musicPath({pathname:'/test/board.html',search:'?game='+game})),musicPath({pathname:'/test/holdem.html',search:''}),...['bappai','jirai','maxi','salary'].map(x=>'audio/original/'+x+'.mp3')];
 assert.equal(new Set(paths).size,12);paths.forEach(p=>assert.ok(fs.statSync(require('node:path').join(__dirname,'..',p)).size>100000,p));
});
test('BGM toggle persists shared settings, waits for gesture, pauses in background and reuses one player',async()=>{
 const store=new Map([['game-polish-common',JSON.stringify({music:true,musicVol:.4,seVol:.6,motion:false,vib:false})]]),evt={},wevt={},players=[],button={setAttribute(k,v){this[k]=v}},setting={};
 const document={hidden:false,getElementById:k=>k==='portal-bgm'?button:k==='music'?setting:null,addEventListener:(k,f)=>evt[k]=f};
 class Audio{constructor(src){this.src=src;this.paused=true;players.push(this);}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}}
 const window={document,location:{pathname:'/test/'},Audio,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},addEventListener:(k,f)=>wevt[k]=f};
 vm.runInNewContext(fs.readFileSync(require.resolve('../shared/game-bgm'),'utf8'),{window,URLSearchParams});
 assert.equal(players.length,0);assert.equal(button['aria-pressed'],'true');evt.pointerdown();await new Promise(r=>setImmediate(r));assert.equal(players.length,1);assert.equal(players[0].volume,.2);assert.equal(players[0].paused,false);
 document.hidden=true;evt.visibilitychange();assert.equal(players[0].paused,true);document.hidden=false;evt.visibilitychange();await new Promise(r=>setImmediate(r));assert.equal(players[0].paused,false);assert.equal(players.length,1);
 button.onclick();assert.equal(players[0].paused,true);assert.equal(setting.checked,false);assert.deepEqual(JSON.parse(store.get('game-polish-common')),{music:false,musicVol:.4,seVol:.6,motion:false,vib:false});wevt.pageshow();assert.equal(players[0].paused,true);
});
test('new BGM controller is loaded only by the three intended pages and precached offline',()=>{
 for(const name of ['index.html','2048.html','party-dice.html'])assert.match(fs.readFileSync(require.resolve('../'+name),'utf8'),/shared\/game-bgm\.js\?v=2/);
 assert.match(fs.readFileSync(require.resolve('../sw.js'),'utf8'),/\.\/shared\/game-bgm\.js\?v=2/);
});
