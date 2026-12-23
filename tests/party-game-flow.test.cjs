const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(require('node:path').join(__dirname,'..',f),'utf8');
const slice=(h,a,b)=>{const i=h.indexOf(a),j=h.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return h.slice(i,j)};
const plain=x=>JSON.parse(JSON.stringify(x));
function world(file,n=2){
 const h=read(file),timers=[],c={S:null,conf:{},TSEL:[],PSEL:null,SEL:[],NET:{me:'0',status:'ok',members:Array.from({length:n},(_,i)=>({id:String(i),n:'P'+i}))},FR:{id:'ABCDEF'},COLORS:Array(n).fill('#123456'),HOST:()=>true,GUEST:()=>false,UX:{uid:(()=>{let i=0;return()=>String(++i)})()},names(){return c.NET.members.map(m=>m.n)},saveState(){},show(){},render(){},fxAll(){},sfx(){},recEnd(){},coverSet(){},coverMine(){},coverStart(){},coverPick(){},coverAll(){},buzz(){},toast(){},esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),document:{querySelector:()=>null},setTimeout:f=>{timers.push(f)},console};
 c.flush=()=>{for(let i=0;timers.length&&i<100;i++)timers.shift()();assert.equal(timers.length,0)};
 c.document.addEventListener=()=>{};vm.createContext(c);vm.runInContext(read("shared/game-guide.js"),c);
 if(file==='bappai.html'){
  vm.runInContext(slice(h,'function capRounds','function applyRec')+slice(h,'/* game state */','const chip=')+slice(h,'function view(s,id)','function memberOn')+slice(h,'function hostAct(id,m)','function fxAll')+slice(h,'function judge()','function endHTML()')+slice(h,'function endHTML()','function quit()'),c);
  // Rendering is not needed for rules, but actual result HTML is still verified separately.
  c.resultHTML=()=>'';c.nameHTML=i=>c.esc(c.S.players[i].n);
 }else{
  vm.runInContext(slice(h,'/* game */','function show()')+slice(h,'function view(s,id)','function memberOn')+slice(h,'function hostAct(id,m)','function fxAll')+slice(h,'function advance(s)','function endHTML()')+slice(h,'function endHTML()','function quit()'),c);
 }
 return c;
}
function act(c,i,x,extra={}){const S=c.S;c.hostAct(String(i),{matchId:S.uid,phase:S.phase,round:S.round,moves:S.moves,...x,...extra});}
test('bappai exhaustive room/rule combinations complete without deadlock and preserve score/trap invariants',()=>{
 let runs=0;
 for(let n=2;n<=11;n++)for(const mode of ['personal','shared','reuse'])for(const tags of [5,8,12])for(const traps of [1,Math.min(4,tags-1)])for(const instant of [false,true]){
  const c=world('bappai.html',n);Object.assign(c.conf,{mode,tags,traps,goal:50,out:9,laps:4,instant,allSafe:true,steal:true,best:true});c.newGame(0);
  while(!c.S.end){let S=c.S;assert.ok(S.round<=S.maxR&&S.maxR>0);const available=S.tags.map((t,i)=>t.used?-1:i).filter(i=>i>=0);
   act(c,S.setter,{a:'traps',v:available.slice(0,S.trapN)});assert.equal(S.phase,'pick');
   for(const i of S.choosers){const opts=available.filter(k=>mode!=='personal'||!S.players[i].used.includes(k));assert.ok(opts.length);act(c,i,{a:'pick',k:opts[(i+S.round)%opts.length]});}
   assert.equal(S.phase,'open');act(c,0,{a:'judge'});act(c,0,{a:'judge'});c.flush();assert.equal(S.phase,'result');assert.equal(S.log.length,S.round);
   assert.ok(S.players.every(p=>Number.isInteger(p.pt)&&p.pt>=0&&p.cups>=0));if(!S.end)act(c,0,{a:'next'});
  }
  assert.ok(c.S.end.w.length>0);assert.ok(c.S.endPaid);runs++;
 }assert.equal(runs,360);
});
test('bappai stale match/round/phase, duplicate judge, and hidden traps / picks are handled',()=>{
 const c=world('bappai.html',3);Object.assign(c.conf,{mode:'reuse',tags:6,traps:1,goal:100,out:5,laps:2});c.newGame(0);const S=c.S;
 act(c,0,{a:'traps',v:[0]},{matchId:'old'});assert.equal(S.phase,'trap');act(c,0,{a:'traps',v:[0]});assert.deepEqual(plain(c.view(S,'1').traps),[]);act(c,1,{a:'pick',k:1});assert.equal(c.view(S,'2').picks[1],-1);act(c,2,{a:'pick',k:2});act(c,0,{a:'judge'},{round:0});assert.equal(S.busy,undefined);act(c,0,{a:'judge'});act(c,0,{a:'judge'});c.flush();assert.equal(S.log.length,1);act(c,0,{a:'next'});act(c,1,{a:'traps',v:[3]},{round:1});assert.equal(S.phase,'trap');});
test('bappai result escapes untrusted player names in end reason',()=>{const c=world('bappai.html');Object.assign(c.conf,{mode:'reuse',tags:5,traps:1,goal:100,out:1,laps:2});c.NET.members[1].n='<b>evil';c.newGame(0);act(c,0,{a:'traps',v:[0]});act(c,1,{a:'pick',k:0});act(c,0,{a:'judge'});c.flush();assert.ok(c.endHTML().includes('&lt;b&gt;evil'));assert.ok(!c.endHTML().includes('<b>evil'));});
test('jirai complete multiplayer games for 2–11 players, both owner rules and random order',()=>{
 let runs=0;for(let n=2;n<=11;n++)for(const end of [20,35,60])for(const ownSafe of [false,true])for(const random of [false,true]){
 const c=world('jirai.html',n);Object.assign(c.conf,{end,mines:Math.max(1,Math.min(3,Math.floor((end-2)/n))),ownSafe,random,showOwner:false});c.newGame(0);const S=c.S;
 for(let i=0;i<n;i++)act(c,i,{a:'mines',v:Array.from({length:S.M},(_,k)=>2+k)});assert.equal(S.phase,'play');
 let turns=0;while(!S.end_){const i=S.order[S.moves%n],step=Math.min(1+(turns%3),S.end-S.cur);act(c,i,{a:'step',s:step});act(c,i,{a:'step',s:step});c.flush();assert.ok(S.cur<=end);assert.ok(++turns<=end);}
 assert.equal(S.cur,end);assert.equal(S.log.length,turns);assert.equal(S.log.at(-1).end,true);assert.ok(S.players.every(p=>p.cups>=0&&p.dobon>=0));runs++;
 }assert.equal(runs,120);
});
test('jirai rejects stale, malformed and out-of-range steps; hides private mines and owners',()=>{
 const c=world('jirai.html');Object.assign(c.conf,{end:20,mines:1,ownSafe:false,showOwner:false});c.newGame(0);const S=c.S;act(c,0,{a:'mines',v:[2]});act(c,1,{a:'mines',v:[2]});assert.deepEqual(plain(c.view(S,'0').players[1].mines),[]);
 for(const x of [0,4,'2',NaN])act(c,0,{a:'step',s:x});assert.equal(S.cur,0);act(c,0,{a:'step',s:2},{moves:99});assert.equal(S.cur,0);act(c,0,{a:'step',s:2});c.flush();assert.equal(S.cur,2);assert.deepEqual(plain(c.view(S,'1').revealed[2]),[null,null]);assert.equal(S.players[0].cups,2);
 act(c,1,{a:'step',s:1},{matchId:'old'});assert.equal(S.cur,2);});
test('maxi actual solver and resolution: both rules, classic and draft, legal cards consumed once and bounded outcomes',()=>{
 const h=read('maxi.html'),timer=[],c={G:null,stats:{},pika:false,nm:x=>x,NK:()=> 'ネイティ',sfx(){},buzz(){},render(){},showFx(){},checkTitles(){return[]},countFx(){},finishGame(){c.finished++},finished:0,setTimeout:f=>timer.push(f)};
 vm.createContext(c);vm.runInContext(slice(h,'const ENG=','if(typeof module')+slice(h,'const ORDER=','const POOL=')+'\nthis.classic=CLASSIC;this.engine=ENG;'+slice(h,'const codeOf=','const nm=')+slice(h,'const endKind=','function whoName')+slice(h,'function effect(a,b,r)','function countFx')+slice(h,'function resolve(a,b)','function finishGame'),c);
 const engine=c.engine;assert.equal(engine.cmp('X','K'),'KB');assert.equal(engine.cmp('K','X'),'KA');
 let seed=11;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 for(const rule of ['std','even'])for(const kind of ['classic','draft'])for(let i=0;i<60;i++){const pool=Object.values(c.classic).flat().sort(()=>rng()-.5),A=kind==='classic'?[...c.classic.A]:pool.slice(0,5),B=kind==='classic'?[...c.classic.B]:pool.slice(5);
  c.G={kind,rule,opp:'online',you:'A',left:{A,B},w:0,l:0,hist:[],winner:null};c.finished=0;
  while(!c.G.winner){const A=c.G.left.A,B=c.G.left.B,a=A[Math.floor(rng()*A.length)],b=B[Math.floor(rng()*B.length)];c.resolve(a,b);while(timer.length)timer.shift()();assert.equal(c.G.left.A.length,A.length-1);assert.equal(c.G.left.B.length,B.length-1);assert.ok(c.G.hist.length<=5);assert.ok(c.G.hist.at(-1).vBefore>=-1e-8&&c.G.hist.at(-1).vBefore<=1+1e-8);}
  assert.equal(c.finished,1);assert.ok(['A','B','D'].includes(c.G.winner));
 }
});
test('jirai chain mine local rule counts crossed and stopped mines exactly once, honors own-safe, and stacks finish penalty',()=>{
 const c=world('jirai.html',3);Object.assign(c.conf,{end:20,mines:2,ownSafe:true,chain:true});c.newGame(0);const S=c.S;assert.equal(S.chain,false,'online still uses legacy rule');S.online=false;S.chain=true;S.players[0].mines=[18,19];S.players[1].mines=[18,19];S.players[2].mines=[19];S.phase='play';S.cur=17;c.advance(3);c.flush();assert.equal(S.cur,20);assert.equal(S.players[0].cups,4);assert.equal(S.players[0].dobon,2);assert.equal(S.log[0].boom,3);assert.deepEqual(plain(S.log[0].tiles),[18,19]);assert.equal(S.log[0].end,true);
});
test('party actions require exact match/round and uncoerced integer selections',()=>{
 const a=world('bappai.html');Object.assign(a.conf,{mode:'reuse',tags:5,traps:1,goal:100,out:5,laps:2});a.newGame(0);
 a.hostAct('0',{a:'traps',v:[0]});assert.equal(a.S.phase,'trap');
 for(const v of [['0'],[0,0],[0,999],[null]])act(a,0,{a:'traps',v});assert.equal(a.S.phase,'trap');
 act(a,0,{a:'traps',v:[0]});act(a,1,{a:'pick',k:'1'});assert.equal(a.S.picks[1],undefined);
 const b=world('jirai.html');Object.assign(b.conf,{end:20,mines:1,ownSafe:false});b.newGame(0);
 b.hostAct('0',{a:'mines',v:[2]});assert.equal(b.S.players[0].ready,false);
 for(const v of [['2'],[2,2],[2,99],[null]])act(b,0,{a:'mines',v});assert.equal(b.S.players[0].ready,false);
 act(b,0,{a:'mines',v:[2]});assert.equal(b.S.players[0].ready,true);
});
test('party real host snapshots pass guest validator, malformed colors and unknown members fail',()=>{
 for(const file of ['bappai.html','jirai.html']){
  const c=world(file);Object.assign(c.conf,{mode:'reuse',tags:5,traps:1,goal:100,out:5,laps:2,end:20,mines:1});c.newGame(0);c.NET.room='ABCD';c.NET.me='1';
  vm.runInContext(read('shared/save-guard.js')+slice(read(file),'function acceptRoomState(m)','NET=createNet({prefix:'),c);
  const m={L:{room:'ABCD',members:c.NET.members,conf:{}},S:c.view(c.S,'1')};
  assert.equal(c.acceptRoomState(m),true,file);m.S.players[0].c='invalid';assert.equal(c.acceptRoomState(m),false);
 }
});
test('salary sanitizes remote teams and rejects missing/stale/illegal picks, valid real snapshot passes',()=>{
 const h=read('salary.html'),c={employeeName:s=>s,NET:{me:'guest',room:'ABCD',members:[{id:'host',n:'H'},{id:'guest',n:'G'}],sync(){}},S:null,tab:'battle',saveHost(){},renderLobby(){},vFight(){},hostResolve(){c.resolved++},resolved:0,RANKS:[],matchKey:s=>s.matchId,coName:()=>'',rankOf:()=>'',D:{},startOnline(){}};
 vm.createContext(c);vm.runInContext(slice(h,'const SF=','if(typeof module')+'\nthis.SF=SF;'+slice(h,'function snap(c)','/* 1手15秒')+slice(h,'function acceptRoomState(m)','NET=createNet({prefix:'),c);
 const SF=c.SF,a=SF.newChar('SSR'),b=SF.newChar('SR');const clean=c.clean(c.snap(a));assert.equal(clean.id,a.id);assert.ok(SF.DEPT.includes(clean.dept));assert.ok(Number.isFinite(SF.fighter(clean).atk));
 const malformed=c.clean({...c.snap(a),rar:'constructor',sp:'__proto__',dept:'invalid',traits:['constructor','怪力','怪力'],st:{pow:Infinity},weaponLv:{}});assert.equal(malformed.rar,'N');assert.equal(malformed.sp,'human');assert.deepEqual(plain(malformed.traits),['怪力']);assert.ok(Number.isFinite(SF.fighter(malformed).atk));
 c.S={matchId:'match',ids:['host','guest'],bt:SF.newBattle([a],[b]),picked:[null,null]};
 for(const m of [{a:'pick',v:'G'},{a:'pick',v:'G',matchId:'old',turn:0},{a:'pick',v:'G',matchId:'match',turn:1},{a:'pick',v:'bad',matchId:'match',turn:0}])c.hostAct('guest',m);
 assert.equal(c.S.picked[1],null);c.hostAct('guest',{a:'pick',v:'G',matchId:'match',turn:0});assert.equal(c.S.picked[1],'G');
 const m={L:{room:'ABCD',members:c.NET.members,teams:{host:[],guest:[]},cos:{}},S:c.S};assert.equal(c.acceptRoomState(m),true);m.S.bt.act=[9,0];assert.equal(c.acceptRoomState(m),false);
});

test('bappai starting setter rotates once per rematch while round order and legacy fallback remain valid',()=>{
 const c=world('bappai.html',4);Object.assign(c.conf,{mode:'reuse',tags:5,traps:1,goal:100,out:5,laps:2});c.newGame(0);
 const seats=[];for(let j=0;j<4;j++){seats.push(c.S.setter);c.S.end={w:[0]};act(c,0,{a:'again'});}
 assert.deepEqual(seats,[0,1,2,3]);assert.equal(c.S.setter,0);
 c.newGame(2);act(c,2,{a:'traps',v:[0]});for(const i of c.S.choosers)act(c,i,{a:'pick',k:1});act(c,0,{a:'judge'});c.flush();act(c,0,{a:'next'});assert.equal(c.S.setter,3);
 delete c.S.start;c.S.round=1;c.setupRound();assert.equal(c.S.setter,0);
});
test('jirai rankings and winner set agree when cups tie; exact ties remain shared',()=>{
 const c=world('jirai.html',4);Object.assign(c.conf,{end:20,mines:1,ownSafe:true});c.newGame(0);
 const scores=[[1,1],[1,0],[1,0],[2,0]];c.S.players.forEach((p,i)=>{p.cups=scores[i][0];p.dobon=scores[i][1];});c.S.end_={loser:0};
 assert.deepEqual(plain(c.leaders(c.S)),[1,2]);const html=c.endHTML();assert.equal((html.match(/>1位<\/span>/g)||[]).length,2);
 c.S.players[0].cups=0;assert.deepEqual(plain(c.leaders(c.S)),[0]);
});
test('salary CPU habit counters record each sample once even when no previous move exists',()=>{
 const h=read('salary.html'),c={};vm.createContext(c);vm.runInContext(slice(h,'const SF=','if(typeof module')+'\nthis.SF=SF;',c);
 const a=c.SF.newChar('N'),b=c.SF.newChar('N'),bt=c.SF.newBattle([a],[b]);
 c.SF.resolve(bt,'G','G');for(const side of [0,1])assert.equal(bt.hab[side]['0'].n,1);
 c.SF.resolve(bt,'G','G');for(const side of [0,1]){assert.equal(bt.hab[side]['0'].n,2);assert.equal(bt.hab[side]['0G'].n,1);}
});
test('party rematch waits for all original players and rejects stale previous-match requests',()=>{
 for(const file of ['bappai.html','jirai.html']){
  const c=world(file,3);Object.assign(c.conf,{mode:'reuse',tags:5,traps:1,goal:100,out:5,laps:2,end:20,mines:1});c.newGame(0);
  const prev=c.S,old=prev.uid; if(file==='bappai.html')prev.end={w:[0]};else prev.end_={loser:0};
  c.NET.members[2].on=false;act(c,0,{a:'again'});assert.equal(c.S,prev,file);
  c.NET.members[2].on=true;c.NET.status='reconnecting';act(c,0,{a:'again'});assert.equal(c.S,prev,file);
  c.NET.status='ok';const removed=c.NET.members.pop();act(c,0,{a:'again'});assert.equal(c.S,prev,file);
  c.NET.members.push(removed);act(c,0,{a:'again'});assert.notEqual(c.S.uid,old,file);const fresh=c.S;
  act(c,0,{a:'again'},{matchId:old});assert.equal(c.S,fresh,file);
 }
});

test("Bappai resumes an in-progress game with the actual sound preference and initialized switch",()=>{const h=read("bappai.html"),ctx={window:{},conf:{sound:true}};vm.runInNewContext(slice(h,"window.YutoAudioEnabled=","const UX="),ctx);assert.equal(ctx.window.YutoAudioEnabled(),true);ctx.conf.sound=false;assert.equal(ctx.window.YutoAudioEnabled(),false);assert.match(h,/sndIcon\(\);show\(\);FR.boot\(\);/);});

test('bappai pass-and-play completes all three rules at two and eleven players',()=>{
 for(const n of [2,11])for(const mode of ['personal','shared','reuse']){
  const c=world('bappai.html',n);c.HOST=()=>false;c.coverSet=()=>c.S.phase='trap';c.coverPick=()=>c.S.phase='pick';c.coverAll=()=>c.S.phase='open';
  vm.runInContext(slice(read('bappai.html'),'const curChooser=','function show()')+slice(read('bappai.html'),'function confirmSel()','function judge()'),c);
  Object.assign(c.conf,{names:Array.from({length:n},(_,i)=>'P'+i),mode,tags:8,traps:2,goal:50,out:4,laps:3,allSafe:true,steal:true,best:true});
  c.newGame(0);while(!c.S.end){const S=c.S;S.phase='trap';const avail=S.tags.map((t,i)=>t.used?-1:i).filter(i=>i>=0);S.traps=avail.slice(0,S.trapN);c.confirmSel();for(const i of S.choosers){const opts=avail.filter(k=>mode!=='personal'||!S.players[i].used.includes(k));assert.ok(opts.length);S.sel=opts[(i+S.round)%opts.length];c.confirmSel();}assert.equal(S.phase,'open');c.judge();c.flush();assert.equal(S.phase,'result');if(!S.end)c.nextRound();}
  assert.ok(c.S.endPaid);assert.ok(c.S.end.w.length);
 }
});
test('jirai local legacy/chain rules finish for two and eleven players and both owner policies',()=>{
 for(const n of [2,11])for(const chain of [false,true])for(const ownSafe of [false,true]){
  const c=world('jirai.html',n);c.HOST=()=>false;Object.assign(c.conf,{names:Array.from({length:n},(_,i)=>'P'+i),end:35,mines:2,chain,ownSafe,random:false,showOwner:true});c.newGame(0);const S=c.S;
  assert.equal(S.chain,chain);S.players.forEach((p,i)=>{p.mines=[2+i,15+i];p.ready=true});S.phase='play';
  let turns=0;while(!S.end_){c.advance(Math.min(3,S.end-S.cur));c.flush();assert.ok(++turns<=35);}assert.equal(S.cur,35);assert.equal(S.log.at(-1).end,true);
 }
});
test('maxi actual finishing and next-game code handles 1, 2, 3 consecutive wins in CPU, local, and online modes',()=>{
 const h=read('maxi.html'),c={G:null,NET:{host:true},FR:{},UX:{record(){}},cfg:{skin:'plain'},pct(){},lab(){},nm(){},countFx(){},endEffect(){},saveStats(){},maxiPaused:()=>false,other:x=>x==='A'?'B':'A'};
 c.newGame=c.startOnline=o=>{c.next=o;};vm.createContext(c);vm.runInContext(slice(h,'function finishGame()','function nextGame')+slice(h,'function nextGame(swap)','function '+read('maxi.html').split('function nextGame(swap)')[1].match(/function (\w+)[(]/)[1]),c);
 for(const opp of ['cpu','local','online'])for(const matchK of [1,2,3]){
  c.stats={cpu:{master:{M:{w:0,l:0},N:{w:0,l:0}}},pvp:{M:0,N:0},online:{w:0,l:0,d:0},match:{w:0,l:0,local:0},streak:0,evenHard:0};
  for(let n=0;n<matchK;n++){c.G={kind:'classic',opp,you:'A',lv:'master',rule:'std',winner:'A',hist:[],matchK,matchA:n,w:3,l:0};c.finishGame();if(matchK>1){assert.equal(c.G.matchA,n+1);assert.equal(c.G.matchOver,n+1===matchK?'A':undefined);}c.nextGame(false);if(matchK>1)assert.equal(c.next.matchA,n+1===matchK?0:n+1);}
  if(matchK>1){c.G={kind:'classic',opp,you:'A',lv:'master',rule:'std',winner:'B',hist:[],matchK,matchA:1,w:1,l:3};c.finishGame();assert.equal(c.G.matchOver,'B');c.nextGame(false);assert.equal(c.next.matchA,0);}
 }
});
