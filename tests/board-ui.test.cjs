const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),R=require('../shared/board-rules');
const source=fs.readFileSync(path.join(__dirname,'../shared/board-ui.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../board.html'),'utf8');
function fixture(game,store=new Map(),rules=R){
 const node=()=>({children:[],classes:new Set(),attrs:{},hidden:false,disabled:false,textContent:'',style:{setProperty(k,v){this[k]=v}},classList:{values:new Set(),add(k){this.values.add(k)},remove(k){this.values.delete(k)},toggle(k,v){if(v)this.values.add(k);else this.values.delete(k)}},append(n){this.children.push(n)},replaceChildren(){this.children=[]},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,f){this[k]=f},click(){if(!this.disabled)(this.onclick||this.clickHandler)?.()},});
 const make=()=>{const n=node();n.addEventListener=function(k,f){if(k==='click')this.clickHandler=f;};return n;};
 const ids=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],make()]));
 const document={getElementById:k=>ids[k],createElement:make},navigator={},location={search:'?game='+game};let job=null;
 const offers=[],window={BoardRules:rules,YutoHeader:{offerReplay(...args){offers.push(args)}}};vm.runInNewContext(source,{window,document,location,navigator,URLSearchParams,Object,localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},setTimeout:f=>{job=f;return 1;},clearTimeout:()=>{job=null;},confirm:()=>true});
 return {ids,store,offers,read:()=>JSON.parse(store.get('yuto-board-'+game+(game==='holdem'?'-v2':'-v1'))),run:()=>{const f=job;job=null;f?.();}};
}
test('reversi UI legal move, scheduled CPU reply, and reload restores board',()=>{const f=fixture('reversi');assert.equal(f.ids.board.children.length,64);f.ids.board.children[19].click();assert.equal(f.read().log.length,1);assert.match(f.ids.status.textContent,/CPU/);f.run();assert.equal(f.read().log.length,2);const g=fixture('reversi',f.store);assert.equal(g.read().log.length,2);assert.match(g.ids.status.textContent,/あなた/);});
test('connect-four local UI switches mode and column buttons alternate turns',()=>{const f=fixture('four');f.ids.local.click();assert.equal(f.read().mode,'local');f.ids['column-controls'].children[1].click();f.ids['column-controls'].children[2].click();assert.deepEqual(f.read().log,[1,2]);assert.equal(f.ids.board.children.length,42);});
test('shogi UI selecting piece then legal destination saves a move and renders hands',()=>{const f=fixture('shogi');assert.equal(f.ids.board.children.length,25);f.ids.local.click();f.ids.board.children[15].click();f.ids.board.children[10].click();assert.equal(f.read().log.length,1);assert.equal(f.read().log[0].from,15);assert.equal(f.read().log[0].to,10);assert.equal(f.ids['hand-a'].hidden,false);assert.match(f.ids.status.textContent,/後手/);});
test('CPU second choice starts CPU first, persists side and difficulty',()=>{const f=fixture('four');f.ids.side.value='second';f.ids.side.onchange();assert.equal(f.read().humanSide,-1);assert.match(f.ids.status.textContent,/CPU/);f.run();assert.equal(f.read().log.length,1);assert.match(f.ids.status.textContent,/あなた/);f.ids.difficulty.value='hard';f.ids.difficulty.onchange();assert.equal(f.read().difficulty,'hard');const g=fixture('four',f.store);assert.equal(g.read().humanSide,-1);assert.equal(g.ids.difficulty.value,'hard');});
test('holdem local hides both hands during handoff then reveals only own hand',()=>{const f=fixture('holdem');f.ids.local.click();assert.equal(f.ids['poker-own'].children[0].textContent,'◆');f.ids['poker-pass'].click();assert.notEqual(f.ids['poker-own'].children[0].textContent,'◆');assert.equal(f.ids['poker-other'].children[0].textContent,'◆');f.ids['poker-show'].click();assert.equal(f.ids['poker-own'].children[0].textContent,'◆');assert.equal(f.read().log[0],0);f.ids['poker-pass'].click();f.ids['poker-show'].click();assert.equal(f.ids['poker-community'].children.filter(n=>n.textContent!=='◆').length,3);});
test('holdem bet slider, presets, rankings and hand result pause work',()=>{const f=fixture('holdem');f.ids.local.click();f.ids['poker-pass'].click();f.ids['poker-rank-link'].click();assert.equal(f.ids['poker-ranks'].open,true);f.ids['poker-bet'].value=15;f.ids['poker-bet'].oninput();assert.match(f.ids['poker-raise'].textContent,/15/);f.ids['poker-raise'].click();assert.equal(f.read().log[0],18);f.ids['poker-pass'].click();f.ids['poker-fold'].click();assert.equal(f.ids['poker-next'].hidden,false);assert.equal(f.ids['poker-show'].disabled,true);f.ids['poker-next'].click();assert.equal(f.ids['poker-next'].hidden,true);assert.equal(f.ids['poker-pass'].hidden,false);});
test('shogi check alert is visible for either side and clears after escaping check',()=>{const moves=[{from:15,to:10,promote:false},{from:0,to:5,promote:false},{from:24,to:9,promote:false}],store=new Map([['yuto-board-shogi-v1',JSON.stringify({mode:'local',log:moves,seed:1})]]);const f=fixture('shogi',store);assert.equal(f.ids['shogi-alert'].hidden,false);assert.match(f.ids['shogi-alert'].textContent,/王手/);const s=moves.reduce((s,m)=>R.rules.shogi.play(s,m),R.rules.shogi.init()),m=R.rules.shogi.moves(s).find(m=>!R.checked(R.rules.shogi.play(s,m).board,-s.turn));assert.ok(m);store.set('yuto-board-shogi-v1',JSON.stringify({mode:'local',log:[...moves,m],seed:1}));const g=fixture('shogi',store);assert.equal(g.ids['shogi-alert'].hidden,true);});
test('disabled board cells preserve full opacity and check king highlight exists',()=>{const css=fs.readFileSync(path.join(__dirname,'../shared/board-ui.css'),'utf8');assert.match(css,/\.board \.cell:disabled\{opacity:1/);assert.match(css,/\.shogi \.cell.king-threat/);});
test('shogi second player sees their pieces at the bottom and the board order reversed',()=>{const f=fixture('shogi');f.ids.side.value='second';f.ids.side.onchange();assert.equal(f.ids.board.children[0].style.order,'24');assert.equal(f.ids.board.children[24].style.order,'0');assert.match(f.ids['hand-a'].children[0].textContent,/後手/);assert.match(f.ids['hand-b'].children[0].textContent,/先手/);});

test("board settings collapse after a valid player move and on restoring a game",()=>{const f=fixture('reversi');assert.equal(f.ids['board-settings'].open,false);f.ids.board.children[19].click();assert.equal(f.ids['board-settings'].open,false);assert.equal(fixture('reversi',f.store).ids['board-settings'].open,false);});

test('difficulty changes during a match are marked mixed, restored; new match tracks new level',()=>{const f=fixture('four');f.ids.difficulty.value='easy';f.ids.difficulty.onchange();f.ids['column-controls'].children[3].click();assert.equal(f.read().matchLevel,'easy');f.ids.difficulty.value='hard';f.ids.difficulty.onchange();assert.equal(f.read().matchLevel,'mixed');const g=fixture('four',f.store);assert.equal(g.read().matchLevel,'mixed');g.ids.restart.click();assert.equal(g.read().matchLevel,null);g.ids['column-controls'].children[3].click();assert.equal(g.read().matchLevel,'hard');});
test('four preserves existing disc DOM when another disc is played',()=>{const f=fixture('four');f.ids.local.click();f.ids['column-controls'].children[1].click();const cell=f.ids.board.children[36],disc=cell.children[0];assert.ok(disc);f.ids['column-controls'].children[2].click();assert.equal(cell.children[0],disc);assert.ok(f.ids.board.children[37].children[0]);});

test('local undo reverses exactly one move and survives reload',()=>{const f=fixture('four');f.ids.local.click();f.ids['column-controls'].children[1].click();f.ids['column-controls'].children[2].click();f.ids['undo-turn'].click();assert.deepEqual(f.read().log,[1]);assert.deepEqual(fixture('four',f.store).read().log,[1]);});
test('CPU undo cancels pending reply and reverses completed human plus CPU turn',()=>{const f=fixture('four');f.ids['column-controls'].children[2].click();f.ids['undo-turn'].click();f.run();assert.deepEqual(f.read().log,[]);f.ids['column-controls'].children[1].click();f.run();assert.equal(f.read().log.length,2);f.ids['undo-turn'].click();assert.deepEqual(f.read().log,[]);assert.equal(f.ids['undo-turn'].disabled,true);});
test('undo is unavailable after a recorded game or when secret cards are involved',()=>{const f=fixture('four');f.ids.local.click();for(const k of [0,1,0,1,0,1,0])f.ids['column-controls'].children[k].click();assert.equal(f.ids['undo-turn'].disabled,true);assert.equal(fixture('holdem').ids['undo-turn'].hidden,true);});
test('completed connect-four review steps back without changing saved match',()=>{const f=fixture('four');f.ids.local.click();for(const i of [0,1,0,1,0,1,0])f.ids['column-controls'].children[i].click();assert.equal(f.ids['match-review'].hidden,false);f.ids['match-review'].open=true;f.ids['match-review'].ontoggle();assert.equal(f.ids['review-step'].textContent,'7 / 7 手');f.ids['review-prev'].click();assert.equal(f.ids['review-step'].textContent,'6 / 7 手');assert.equal(f.read().log.length,7);});

test('shogi limits selectable cells to legal sources, highlights destinations, and supports cancel without a move',()=>{
 const f=fixture('shogi');f.ids.local.click();const cells=f.ids.board.children;
 const legal=R.rules.shogi.moves(R.rules.shogi.init()),sources=new Set(legal.map(m=>m.from));assert.deepEqual(cells.map((c,i)=>!c.disabled?i:null).filter(i=>i!==null),[...sources].sort((a,b)=>a-b));
 cells[15].click();assert.equal(cells[15].attrs['aria-pressed'],'true');assert.equal(cells[10].disabled,false);assert.match(cells[10].attrs['aria-label'],/移動可能/);assert.equal(f.ids['clear-selection'].hidden,false);
 f.ids['clear-selection'].click();assert.equal(cells[10].disabled,true);assert.equal(cells[15].attrs['aria-pressed'],'false');assert.equal(f.read().log.length,0);
});
test('selecting and cancelling a shogi piece reuses legal moves and持ち駒 nodes',()=>{
 let count=0;const rules={...R,rules:{...R.rules,shogi:{...R.rules.shogi,moves(s){count++;return R.rules.shogi.moves(s)}}}};
 const f=fixture('shogi',new Map(),rules),before=count,hand=f.ids['hand-a'].children[0];f.ids.board.children[15].click();f.ids['clear-selection'].click();assert.equal(count,before);assert.equal(f.ids['hand-a'].children[0],hand);
});
test('review uses existing final state and checkpoints instead of replaying the whole history every time',()=>{
 let calls=0;const rules={...R,rules:{...R.rules,four:{...R.rules.four,play(s,m){calls++;return R.rules.four.play(s,m)}}}};
 const f=fixture('four',new Map(),rules);f.ids.local.click();for(const i of [0,1,0,1,0,1,0])f.ids['column-controls'].children[i].click();const before=calls;f.ids['match-review'].open=true;f.ids['match-review'].ontoggle();assert.equal(calls,before);
 f.ids['review-prev'].click();const after=calls;f.ids['review-next'].click();assert.equal(calls,after);assert.equal(f.read().log.length,7);
});

test('local board game offers a rematch once, and replay starts a fresh game',()=>{const f=fixture('four');f.ids.local.click();for(const i of [0,1,0,1,0,1,0])f.ids['column-controls'].children[i].click();assert.equal(f.offers.length,1);assert.equal(f.ids.rematch.hidden,false);f.offers[0][2]();assert.equal(f.read().log.length,0);assert.equal(f.ids.rematch.hidden,true);});

test('invalid move log cannot erase previously earned lifetime counters when starting a new match',()=>{
 for(const game of ['reversi','shogi','four']){
  const key='yuto-board-'+game+'-v1',stats={played:29,wins:18,draws:4},store=new Map([[key,JSON.stringify({mode:'cpu',seed:7,log:[999],stats})]]);
  const f=fixture(game,store);assert.match(f.ids['save-state'].textContent,/29戦 18勝 4分/);f.ids.restart.click();assert.deepEqual(f.read().stats,stats);assert.deepEqual(f.read().log,[]);
 }
});

test('connect four animates only the new disc from above the top of its column, even when stacked',()=>{
 const f=fixture('four');f.ids.local.click();const cells=f.ids.board.children;
 for(let i=0;i<42;i++)cells[i].getBoundingClientRect=()=>({top:140+Math.floor(i/7)*46,height:40});
 f.ids['column-controls'].children[1].click();const bottom=cells[36].children[0];
 assert.equal(bottom.style['--drop-from'],'-264px');assert.equal(bottom.style['--drop-ms'],'520ms');assert.ok(bottom.classList.values.has('four-dropping'));
 f.ids['column-controls'].children[1].click();const stacked=cells[29].children[0];assert.equal(stacked.style['--drop-from'],'-218px');assert.equal(cells[36].children[0],bottom);
 const restored=fixture('four',f.store);assert.ok(restored.ids.board.children.flatMap(c=>c.children).every(d=>!d.classList.values.has('four-dropping')));
 assert.match(fs.readFileSync(path.join(__dirname,'../shared/board-ui.css'),'utf8'),/@keyframes four-drop\{from\{transform:translateY\(var\(--drop-from/);
});
