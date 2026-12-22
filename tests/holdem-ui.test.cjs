const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto}=require('node:crypto'),R=require('../shared/board-rules'),T=require('../shared/holdem-table');
const html=fs.readFileSync(require.resolve('../holdem.html'),'utf8'),source=fs.readFileSync(require.resolve('../shared/holdem-ui'),'utf8');
function fixture(storage=new Map(),confirmAction=()=>true){const node=()=>({children:[],hidden:false,disabled:false,checked:true,value:'',style:{},attrs:{},append(...x){this.children.push(...x)},replaceChildren(){this.children=[]},setAttribute(k,v){this.attrs[k]=v},click(){if(!this.disabled)this.onclick?.();}});const ids=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>[x[1],node()]));ids.capacity.value='8';ids.difficulty.value='easy';ids.side.value='self';const document={getElementById:k=>ids[k],createElement:node};let timer,receive;const records=[],offers=[];const window={BoardRules:R,HoldemTable:T,BoardOnline:{profile:()=>({f:'ABC123',n:'テスト'}),friends:()=>[]},HoldemRoom:{connect:o=>{receive=o.update;return {close(){}}}},PlayerRecords:{record:(...args)=>records.push(args)},YutoHeader:{offerReplay:(...args)=>offers.push(args)},crypto:webcrypto};vm.runInNewContext(source,{window,document,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},location:{search:''},navigator:{},URLSearchParams,URL,Uint32Array,confirm:confirmAction,setTimeout:f=>{timer=f;return 1},clearTimeout:()=>{timer=null}});return {ids,storage,records,offers,receive:r=>receive(r),run:()=>{const f=timer;timer=null;f?.();}};}
test('8 seat CPU and local handoff UI, save/reload, rank guide',()=>{const f=fixture();f.ids['start-local'].click();assert.equal(f.ids.seats.children.length,8);let data=JSON.parse(f.storage.get('yuto-holdem-table-v1'));assert.equal(data.players.filter(p=>p.cpu).length,7);assert.equal(f.ids.table.hidden,false);for(let i=0;i<12;i++)f.run();const g=fixture(f.storage);assert.equal(g.ids.seats.children.length,8);g.ids.local.click();g.ids['local-count'].value='3';g.ids['start-local'].click();data=JSON.parse(g.storage.get('yuto-holdem-table-v1'));assert.equal(data.players.filter(p=>p.cpu).length,5);for(let i=0;i<10&&g.ids.handoff.hidden;i++)g.run();assert.equal(g.ids.handoff.hidden,false);assert.ok(g.ids['your-hand'].children.every(x=>x.textContent==='◆'));g.ids.handoff.click();assert.equal(g.ids.handoff.hidden,true);assert.ok(g.ids['your-hand'].children.some(x=>x.textContent!=='◆'));g.ids['rank-link'].click();assert.equal(g.ids['poker-ranks'].open,true);});
test('table setup collapses after start and resumes compactly after reload',()=>{const f=fixture();f.ids['start-local'].click();assert.equal(f.ids.setup.open,false);const g=fixture(f.storage);assert.equal(g.ids.setup.open,false);});


test('online poker records each human opponent and rank exactly once, not CPU seats',()=>{const f=fixture();f.ids.online.click();const players=[{id:'ABC123',name:'A'},{id:'DEF456',name:'B'},{id:'GHI789',name:'C'},{id:'cpu-3',name:'CPU',cpu:true}];let s=T.init(players,91,0);for(let j=0;j<300&&!s.matchOver;j++)s=s.phase==='result'?T.next(s):T.play(s,s.turn,{type:'call'});assert.ok(s.matchOver);const v=T.view(s,0),r={view:v,self:0,role:'guest',ready:true,match:'match1'};f.receive(r);f.receive(r);assert.equal(f.records.length,1);const [,id,mode,res,pairs,meta]=f.records[0];assert.equal(id,'match1');assert.equal(mode,'online');assert.deepEqual(Array.from(pairs,p=>p.code),['DEF456','GHI789']);assert.equal(meta.seats,4);assert.equal(meta.rank,1+s.stacks.filter(x=>x>s.stacks[0]).length);assert.equal(meta.chips,s.stacks[0]);});
test('bet slider does not recreate seats or cards; mode panel collapses on start',()=>{const f=fixture();f.ids.capacity.value='2';f.ids['start-local'].click();assert.equal(f.ids['mode-panel'].open,false);for(let i=0;i<8&&f.ids.bet.disabled;i++)f.run();const seat=f.ids.seats.children[0],card=f.ids['your-hand'].children[0];assert.ok(seat&&card);f.ids.bet.value='40';f.ids.bet.oninput();assert.equal(f.ids.seats.children[0],seat);assert.equal(f.ids['your-hand'].children[0],card);assert.equal(f.ids['turn-actions'].className,'in-play');});

test('turn indicator, exact bet cost and effective maximum stay consistent',()=>{
 const f=fixture();f.ids.online.click();const players=[{id:'ABC123',name:'A'},{id:'DEF456',name:'B'}];let s=T.init(players,42,0);const i=s.turn;s={...s,stacks:s.stacks.map((x,j)=>j===i?x:18)};const v=T.view(s,i),r={view:v,self:i,role:'guest',ready:true,match:'cost-test'};f.receive(r);
 assert.match(f.ids['table-turn'].textContent,/の手番/);assert.match(f.ids['turn-detail'].textContent,new RegExp('必要 '+v.legal.call));assert.equal(f.ids.all.textContent,'最大額');assert.equal(f.ids['bet-minus'].disabled,true);
 f.ids['bet-plus'].click();const next=v.legal.raise.min+1;assert.equal(+f.ids.bet.value,next);assert.match(f.ids['bet-detail'].textContent,new RegExp('投入合計 '+(v.paid[i]+next)+' · 残り '+(v.stacks[i]-next)));
 f.ids.all.click();assert.equal(+f.ids.bet.value,v.legal.raise.max);assert.equal(f.ids['bet-plus'].disabled,true);f.receive({...r,ready:false});assert.equal(f.ids.actions.hidden,true);assert.equal(f.ids['bet-controls'].hidden,true);assert.match(f.ids['turn-detail'].textContent,/通信/);
});
test('community reveal updates only new cards and result marks winners rather than refund recipients',()=>{
 const f=fixture();f.ids.online.click();const players=[{id:'ABC123',name:'A'},{id:'DEF456',name:'B'}];let s=T.init(players,42,0);const emit=()=>f.receive({view:T.view(s,0),self:0,role:'guest',ready:true,match:'reveal-test'});emit();const slots=f.ids.community.children.slice();while(s.street===0)s=T.play(s,s.turn,{type:'call'});emit();assert.equal(f.ids.community.children[0],slots[0]);assert.match(slots[0].className,/reveal/);assert.equal(slots[3].textContent,'◆');const firstClass=slots[0].className;emit();assert.equal(slots[0].className,firstClass);
 while(s.phase==='play')s=T.play(s,s.turn,{type:'call'});emit();const won=new Set(s.last.pots.filter(p=>!p.refund).flatMap(p=>p.winners));for(let i=0;i<2;i++)assert.equal(f.ids.seats.children[i].className.includes(' winner'),won.has(i));const result=f.ids.result.children[0];emit();assert.equal(f.ids.result.children[0],result,'repeated sync does not recreate result cards');
});

const saveKey='yuto-holdem-table-v1';
function replayFixture(seed,steps,mode='cpu'){
 const players=Array.from({length:4},(_,i)=>({id:i?'cpu-'+i:'local-0',name:i?'CPU '+i:'あなた',cpu:i>0}));
 let state=T.init(players,seed,0),history=[];
 for(const choose of steps){const i=state.turn,m=choose(state);assert.ok(m);const n=T.play(state,i,m);assert.ok(n);history.push({i,m});state=n;}
 return {state,storage:new Map([[saveKey,JSON.stringify({mode,players,seed,dealer:0,history,level:'easy',recorded:false})]])};
}
const call=()=>({type:'call'}),fold=()=>({type:'fold'}),allIn=s=>({type:'raise',amount:T.legal(s).raise.max});
function replaySaved(storage){const d=JSON.parse(storage.get(saveKey));let s=T.init(d.players,d.seed,d.dealer);for(const a of d.history){s=a.next?T.next(s):T.play(s,a.i,a.m);assert.ok(s);}return s;}
test('CPU fold skip stops at the current hand result and preserves participation in the next hand',()=>{
 const {storage}=replayFixture(7,[call,fold]),f=fixture(storage);
 assert.equal(f.ids['skip-result'].hidden,false);assert.match(f.ids['skip-result'].textContent,/ハンド結果/);
 f.ids['skip-result'].click();assert.equal(f.ids['skip-result'].disabled,true);for(let j=0;j<1000&&f.ids['skip-result'].disabled;j++)f.run();
 const s=replaySaved(storage);assert.equal(s.phase,'result');assert.equal(s.hand,0);assert.ok(s.stacks[0]>0);assert.equal(f.records.length,0);assert.equal(f.ids.next.hidden,false);
 f.ids.next.click();assert.equal(replaySaved(storage).hand,1);assert.equal(f.ids['skip-result'].hidden,true);
});
test('confirmed CPU elimination skips all remaining hands, records final ranking exactly once and reloads',()=>{
 let prepared;for(let seed=0;seed<100;seed++){const x=replayFixture(seed,[fold,allIn,call,fold]);if(x.state.phase==='result'&&!x.state.matchOver&&x.state.stacks[0]===0){prepared=x;break;}}
 assert.ok(prepared);const f=fixture(prepared.storage);assert.match(f.ids['skip-result'].textContent,/最終結果/);assert.equal(f.ids['skip-result'].hidden,false);
 f.ids['skip-result'].click();f.ids['skip-result'].click();for(let j=0;j<3000&&f.ids['skip-result'].disabled;j++)f.run();
 const s=replaySaved(prepared.storage);assert.equal(s.matchOver,true);assert.equal(s.stacks[0],0);assert.equal(T.sum(s.stacks),400);assert.equal(f.records.length,1);assert.equal(f.records[0][3],'l');assert.equal(f.records[0][5].rank,1+s.stacks.filter(x=>x>0).length);assert.equal(f.ids['skip-result'].hidden,true);assert.equal(f.ids.next.hidden,true);assert.equal(f.ids.result.children[0].textContent,'最終順位');assert.equal(f.ids.rematch.hidden,false);
 const reload=fixture(prepared.storage);assert.equal(reload.records.length,0);assert.equal(reload.offers.length,0);assert.equal(f.offers.length,1);assert.equal(reload.ids.result.children[0].textContent,'最終順位');assert.equal(JSON.parse(prepared.storage.get('yuto-board-holdem-v2')).stats.played,1);
});
test('skip is not offered during a live all-in or local and online matches',()=>{
 const {storage}=replayFixture(7,[fold,allIn]);const f=fixture(storage);assert.equal(f.ids['skip-result'].hidden,true);
 const local=fixture(replayFixture(7,[call,fold],'local').storage);assert.equal(local.ids['skip-result'].hidden,true);
 const g=fixture();g.ids.online.click();const {state}=replayFixture(7,[call,fold]);g.receive({view:T.view(state,0),self:0,role:'guest',ready:true,match:'no-skip'});assert.equal(g.ids['skip-result'].hidden,true);
});

test('same-state online sync retains seat and stage nodes, but a connection change can refresh seats',()=>{const f=fixture();f.ids.online.click();const players=[{id:'ABC123',name:'A'},{id:'DEF456',name:'B'}],s=T.init(players,9,0),r={view:T.view(s,0),self:0,role:'guest',ready:true,match:'reuse'};f.receive(r);const seat=f.ids.seats.children[0],stage=f.ids.stages.children[0];f.receive({...r,ready:false});assert.equal(f.ids.seats.children[0],seat);assert.equal(f.ids.stages.children[0],stage);assert.equal(f.ids.actions.hidden,true);});

test('a result between hands is still an unfinished match: cancel restart or mode switch preserves it',()=>{
 const {storage,state}=replayFixture(7,[fold,fold,fold]);assert.equal(state.phase,'result');assert.equal(state.matchOver,false);
 let confirms=0;const f=fixture(storage,()=>{confirms++;return false;});const before=storage.get(saveKey);
 f.ids.restart.click();f.ids.local.click();f.ids.online.click();
 assert.equal(confirms,3);assert.equal(storage.get(saveKey),before);assert.equal(f.ids.next.hidden,false);assert.equal(f.ids['holdem-mode-label'].textContent,'CPU戦');
 f.ids.next.click();assert.equal(replaySaved(storage).hand,1);
});

test('portrait arena rotates every supported seat count around the viewer without renumbering game seats',()=>{
 for(let n=2;n<=8;n++){
  const f=fixture();f.ids.online.click();
  const players=Array.from({length:n},(_,i)=>({id:'seat-'+i,name:'Seat '+i,cpu:i!==0}));
  const s=T.init(players,42,0);
  for(let viewer=0;viewer<n;viewer++){
   f.receive({view:T.view(s,viewer),self:viewer,role:'guest',ready:true,match:'layout-'+n});
   const seats=f.ids.seats.children;
   assert.equal(seats.length,n);
   assert.equal(seats[viewer].style.left,'50%');
   assert.equal(seats[viewer].style.top,'87%');
   assert.match(seats[viewer].className,/ self/);
   assert.equal(seats.filter(e=>e.className.includes(' self')).length,1);
   assert.equal(new Set(seats.map(e=>e.style.left+','+e.style.top)).size,n);
   seats.forEach((e,j)=>{
    assert.equal(e.children[0].textContent,players[j].name);
    assert.equal(e.children[1].textContent,String(s.stacks[j]));
    assert.ok(parseFloat(e.style.left)>=13&&parseFloat(e.style.left)<=87);
    if(j!==viewer)assert.ok(parseFloat(e.style.top)<=65);
   });
   assert.equal(f.ids.community.children.length,5);
   assert.ok(f.ids.community.children.every(e=>e.className.includes('empty-slot')));
  }
 }
});
test('table groups seats and community, hand is separate and main actions precede optional bet controls',()=>{
 const table=html.slice(html.indexOf('id="table"'),html.indexOf('id="poker-ranks"'));
 assert.match(table,/class="poker-arena"[\s\S]*?id="seats"[\s\S]*?id="community"[\s\S]*?class="poker-player-hand"/);
 assert.ok(table.indexOf('id="actions"')<table.indexOf('id="bet-controls"'));
 assert.match(table,/<details id="bet-controls" hidden><summary>/);
});

test('launch button reflects chosen seat count and cannot start an online lobby as a local match',()=>{
 const f=fixture();assert.equal(f.ids['start-local'].textContent,'8席で対戦開始');f.ids.capacity.value='4';f.ids.capacity.onchange();assert.equal(f.ids['start-local'].textContent,'4席で対戦開始');f.ids['start-local'].click();assert.equal(f.ids.seats.children.length,4);assert.equal(f.ids['start-local'].hidden,true);
 const online=fixture();online.ids.online.click();assert.equal(online.ids['start-local'].hidden,true);
});
