const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../shared/number-merge.js'),'utf8'),markup=fs.readFileSync(path.join(__dirname,'../2048.html'),'utf8');
const KEY='yuto-number-merge-v1';
function fixture(storage=new Map(),visual=false){
 const frames=[],pending=[],timers=new Map();let nextTimer=0,cancelled=0;
 const el=()=>({dataset:{},children:[],attributes:{},events:{},classList:{toggle(){}},textContent:'',hidden:false,open:false,append(x){this.children.push(x)},replaceChildren(...x){this.children=x},setAttribute(k,v){this.attributes[k]=v},addEventListener(k,f){this.events[k]=f},focus(){},setPointerCapture(){},showModal(){this.open=true},close(){this.open=false},closest(){return null},fire(k,e={}){this.events[k]?.(e)}});
 const element=()=>{const x=el();if(visual){x.style={};x.classes=new Set();x.classList={add:k=>x.classes.add(k),remove:k=>x.classes.delete(k),toggle(){}};x.getBoundingClientRect=()=>({left:x.index*40||0,top:0,width:x===ids?.board?160:40,height:40});x.append=function(child){child.parent=this;child.index=this.children.length;this.children.push(child);};x.remove=function(){this.parent.children=this.parent.children.filter(c=>c!==this);};x.animate=(keyframes,opts)=>{frames.push({keyframes,opts});let finish;const finished=new Promise(r=>{finish=r;pending.push(r)});return{finished,cancel(){cancelled++;finish();}};};}return x;};
 const ids=Object.fromEntries([...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],element()]));const directions=['left','up','down','right'].map(d=>Object.assign(el(),{dataset:{dir:d}}));
 const document=Object.assign(el(),{getElementById:k=>ids[k],createElement:element,querySelectorAll:()=>directions,documentElement:el()});
 const win=Object.assign(el(),{document,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},navigator:{},location:{href:'https://example.com/test/2048.html'}});
 const ctx={window:win,document,navigator:win.navigator,location:win.location,setTimeout:f=>{const id=++nextTimer;timers.set(id,f);return id;},clearTimeout:id=>timers.delete(id),Math:Object.assign(Object.create(Math),{random:()=>0})};vm.runInNewContext(source,ctx);
 return {ids,directions,document,win,storage,frames,pending,timers,cancelled:()=>cancelled,state:()=>JSON.parse(storage.get(KEY))};
}
const initial=()=>new Map([[KEY,JSON.stringify({board:[2,2,0,0,...Array(12).fill(0)],score:0,best:10,won:false})]]);
test('UI renders grid rows, score, handles keyboard and saves before reload',()=>{
 const f=fixture(initial());assert.equal(f.ids.board.children.length,4);assert.equal(f.ids.board.children.flatMap(x=>x.children).length,16);
 let prevented=false;f.document.fire('keydown',{key:'ArrowLeft',target:f.ids.board,preventDefault(){prevented=true}});assert.ok(prevented);assert.equal(f.state().score,4);assert.equal(f.ids.score.textContent,'4');
 const reload=fixture(f.storage);assert.deepEqual(reload.state(),f.state());assert.equal(reload.ids.best.textContent,'10');assert.equal(reload.ids.score.textContent,'4');
});
test('swipe, direction buttons, reset confirmation/cancel and persisted theme/sound',()=>{
 const f=fixture(initial());f.ids.board.fire('pointerdown',{isPrimary:true,button:0,pointerId:1,clientX:150,clientY:80});f.ids.board.fire('pointerup',{pointerId:1,clientX:20,clientY:80});assert.equal(f.state().score,4);
 const before=f.state();f.directions.find(x=>x.dataset.dir==='down').fire('click');assert.notDeepEqual(f.state(),before);
 const current=f.state();f.ids.restart.fire('click');assert.equal(f.ids['restart-dialog'].open,true);f.ids['cancel-restart'].fire('click');assert.deepEqual(f.state(),current);f.ids.restart.fire('click');f.ids['confirm-restart'].fire('click');assert.equal(f.state().score,0);assert.equal(f.state().best,10);
 f.ids.sound.fire('click');f.ids.theme.fire('click');const reload=fixture(f.storage);assert.equal(reload.ids.sound.textContent,'効果音 OFF');assert.equal(reload.document.documentElement.dataset.theme,'light');
});
test('game over disables directions and allows restart',()=>{
 const s=initial();s.set(KEY,JSON.stringify({board:[2,4,2,4,4,2,4,2,2,4,2,4,4,2,4,2],score:42,best:42,won:false}));const f=fixture(s);assert.ok(f.directions.every(x=>x.disabled));assert.equal(f.ids.continue.hidden,false);assert.equal(f.ids.status.textContent,'ゲームオーバー');f.ids.continue.fire('click');assert.ok(f.directions.every(x=>!x.disabled));assert.equal(f.state().best,42);
});

test('drag previews moving tiles without committing, then animates exact remaining distance and commits once',async()=>{
 const f=fixture(initial(),true),b=f.ids.board;
 b.fire('pointerdown',{isPrimary:true,button:0,pointerId:1,clientX:150,clientY:80});b.fire('pointermove',{pointerId:1,clientX:90,clientY:80});assert.equal(f.state().score,0);assert.equal(b.classes.has('sliding'),true);assert.equal(b.children.length,6);assert.ok(b.children.slice(4).some(x=>x.style.transform.includes('-')));
 b.fire('pointerup',{pointerId:1,clientX:20,clientY:80});assert.equal(f.state().score,4);assert.equal(f.frames.length,2);assert.ok(f.frames.some(x=>x.keyframes[1].transform.includes('-40px')));assert.equal(b.classes.has('sliding'),true);
 f.pending.forEach(r=>r());await new Promise(r=>setImmediate(r));assert.equal(b.classes.has('sliding'),false);assert.equal(b.children.length,4);assert.equal(f.ids.score.textContent,'4');
});
test('reset saves score history and reload preserves it',()=>{const storage=initial(),f=fixture(storage);f.document.fire('keydown',{key:'ArrowLeft',target:f.ids.board,preventDefault(){}});f.ids.restart.fire('click');f.ids['confirm-restart'].fire('click');assert.equal(JSON.parse(storage.get(KEY+'-history'))[0].score,4);assert.match(f.ids['score-history'].children[0].textContent,/4点/);assert.match(fixture(storage).ids['score-history'].children[0].textContent,/4点/);});

test('menu and help dialog prevent keyboard, direction buttons and swipe moves',()=>{
 const f=fixture(initial());let open=true;f.document.querySelector=()=>open?{}:null;
 const before=f.state(),key={key:'ArrowLeft',target:f.ids.board,preventDefault(){}};
 f.document.fire('keydown',key);f.directions[0].fire('click');
 f.ids.board.fire('pointerdown',{isPrimary:true,button:0,pointerId:1,clientX:150,clientY:80});f.ids.board.fire('pointerup',{pointerId:1,clientX:20,clientY:80});assert.deepEqual(f.state(),before);
 open=false;f.document.fire('keydown',key);assert.equal(f.state().score,4);
});

test('finishing a 2048 board opens a replay offer and restarting preserves best score',()=>{
 const map=new Map([[KEY,JSON.stringify({board:[2,2,8,16,8,16,2,4,16,2,4,8,2,4,8,16],score:24,best:30,won:false})]]),f=fixture(map),offers=[];
 f.win.YutoHeader={offerReplay(...args){offers.push(args)}};f.directions.find(x=>x.dataset.dir==='left').fire('click');
 assert.equal(f.ids.continue.hidden,false);assert.equal(offers.length,1);assert.match(offers[0][0],/ゲームオーバー/);offers[0][2]();assert.equal(f.state().score,0);assert.equal(f.state().best,30);assert.equal(f.ids.continue.hidden,true);
});

test('completed slides clear their fallback timer and release animation handles',async()=>{
 const f=fixture(initial(),true);f.directions[0].fire('click');
 assert.equal(f.timers.size,1);f.pending.forEach(r=>r());await new Promise(r=>setImmediate(r));
 assert.equal(f.timers.size,0);assert.equal(f.cancelled(),2);assert.equal(f.ids.board.children.length,4);
});
test('undo interrupts slides and queued input without letting late callbacks alter the board',async()=>{
 const f=fixture(initial(),true);const original=f.state();
 f.directions[0].fire('click');f.directions[2].fire('click');const late=[...f.timers.values()][0];
 f.ids.undo.fire('click');assert.equal(f.timers.size,0);assert.equal(f.cancelled(),2);
 late();f.pending.forEach(r=>r());await new Promise(r=>setImmediate(r));assert.deepEqual(f.state(),original);assert.equal(f.ids.board.children.length,4);
});
test('reset cancels an in-flight gesture and a delayed pointerup cannot play the new board',()=>{
 const f=fixture(initial(),true),b=f.ids.board;
 b.fire('pointerdown',{isPrimary:true,button:0,pointerId:1,clientX:150,clientY:80});b.fire('pointermove',{pointerId:1,clientX:90,clientY:80});f.ids.restart.fire('click');
 const snapshot=f.state();b.fire('pointerup',{pointerId:1,clientX:20,clientY:80});assert.deepEqual(f.state(),snapshot);assert.equal(f.timers.size,0);
});

test('completed current 2048 board appears in score history before reset and reload without duplication',()=>{const storage=new Map([[KEY,JSON.stringify({board:[2,4,2,4,4,2,4,2,2,4,2,4,4,2,4,2],score:42,best:42,won:false})]]),f=fixture(storage);assert.equal(f.ids['score-history'].children.length,1);assert.match(f.ids['score-history'].children[0].textContent,/42点.*現在の記録/);assert.equal(storage.has(KEY+'-history'),false);const reload=fixture(storage);assert.equal(reload.ids['score-history'].children.length,1);reload.ids.continue.fire('click');assert.equal(reload.ids['score-history'].children.length,1);assert.doesNotMatch(reload.ids['score-history'].children[0].textContent,/現在の記録/);assert.equal(JSON.parse(storage.get(KEY+'-history')).length,1);});
test('undo after game over removes current history preview instead of storing a duplicate',()=>{const storage=new Map([[KEY,JSON.stringify({board:[2,2,8,16,8,16,2,4,16,2,4,8,2,4,8,16],score:24,best:30,won:false})]]),f=fixture(storage);f.directions[0].fire('click');assert.match(f.ids['score-history'].children[0].textContent,/現在の記録/);f.ids.undo.fire('click');assert.match(f.ids['score-history'].children[0].textContent,/まだ記録がありません/);assert.equal(storage.has(KEY+'-history'),false);});
test('offline readiness derives the current script and stylesheet URLs, all in the service worker core',()=>{const {offlineURLs}=require('../shared/number-merge'),srcs=[...markup.matchAll(/<script[^>]+src="([^"]+)"|<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)].map(m=>m[1]||m[2]);const doc={querySelectorAll:()=>srcs.map(s=>({getAttribute:n=>n==='src'?s:null}))},base='https://example.com/test/2048.html',urls=offlineURLs(doc,base),sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');assert.ok(urls.includes('https://example.com/test/shared/number-merge.js?v=14'));assert.ok(!urls.some(u=>u.endsWith('number-merge.js?v=11')));for(const url of urls)assert.ok(sw.includes('"./'+url.slice('https://example.com/test/'.length)+'"'),url);});
