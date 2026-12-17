const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function world(reduced=false){const ctx={matchMedia:()=>({matches:reduced})};vm.createContext(ctx);vm.runInContext(read('shared/game-interaction.js'),ctx);return ctx.GameInteraction;}
test('action gate blocks double-click, drops old match/turn, retries after timeout and ignores cancelled timers',()=>{
 const I=world(),timers=[],msgs=[],g=I.createGate({schedule:fn=>{timers.push(fn);return timers.length},cancel(){},changed:()=>msgs.push('retry')});let sends=0,send=()=>{sends++;return true};
 assert.ok(g.submit('a','pick',send));assert.equal(g.current('a').value,'pick');assert.equal(g.submit('a','other',send),false);assert.equal(sends,1);
 assert.equal(g.current('b'),null);assert.ok(g.submit('b','step',send));timers[0]();assert.equal(g.current('b').value,'step');assert.deepEqual(msgs,[]);
 timers[1]();assert.equal(g.current('b'),null);assert.deepEqual(msgs,['retry']);assert.ok(g.submit('b','step',send));g.clear();assert.equal(g.current('b'),null);
});
test('failed send does not lock, limit never silently replaces selected item, reduced motion uses shorter waits',()=>{
 const I=world(),g=I.createGate({schedule:()=>{throw Error('should not schedule')},cancel(){}});assert.equal(g.submit('a','pick',()=>false),false);assert.equal(g.current('a'),null);
 let a=[1,2];assert.equal(I.toggleLimited(a,3,2),false);assert.deepEqual(a,[1,2]);assert.ok(I.toggleLimited(a,1,2));assert.ok(I.toggleLimited(a,3,2));assert.deepEqual(a,[2,3]);
 assert.equal(I.delay(1300,180,true),1300);assert.equal(I.delay(1300,180,false),180);assert.equal(world(true).delay(1300,180,true),180);
});
test('focus is preserved only for still-enabled rebuilt button; never steals focus from a different control',()=>{
 const I=world(),doc={activeElement:null,body:{}},calls=[],button=(id)=>({tagName:'BUTTON',isConnected:false,disabled:false,getAttribute:k=>k==='data-k'?id:null,closest:()=>null,focus:o=>calls.push(o.preventScroll)});
 const old=button('2'),next=button('2'),other=button('3');doc.activeElement=old;
 const container={ownerDocument:doc,contains:()=>true,querySelectorAll:()=>[other,next]};const snap=I.captureFocus(container);
 doc.activeElement=doc.body;assert.equal(I.restoreFocus(container,snap),true);assert.deepEqual(calls,[true]);
 next.disabled=true;assert.equal(I.restoreFocus(container,snap),false);next.disabled=false;doc.activeElement=other;assert.equal(I.restoreFocus(container,snap),false);
});
test('all four pages include interaction helpers and mobile controls/styles are cached',()=>{
 for(const f of ['index.html','bappai.html','jirai.html','salary.html'])assert.ok(read(f).includes('shared/game-interaction.js?v=2'),f);
 assert.ok(read('sw.js').includes('./shared/game-interaction.js?v=2'));assert.ok(read('shared/game-polish.css').includes('#playArea[data-phase="mine"]{position:sticky'));
 assert.ok(read('salary.html').includes('grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.acts button'));
});
test('guest action integration for three host-authoritative games blocks rapid repeats and unlocks after acknowledgement',()=>{
 for(const [file,gate,func,init,ack] of [
  ['bappai.html','actionGate','doAct','{uid:"x",round:1,phase:"pick",picks:[null]}','S.picks[0]=2'],
  ['jirai.html','actionGate','act','{uid:"x",moves:0,phase:"mine",players:[{ready:false}]}','S.players[0].ready=true'],
  ['salary.html','onlineActionGate','act2','{uid:"x",bt:{t:1},picked:[null]}','S.picked[0]="attack"']
 ]){
  const source=read(file),prefix=source.slice(source.indexOf('const '+gate+'='),source.indexOf(file==='salary.html'?'let lastManualMove=0;':'const HOST=()=>',source.indexOf('const '+gate+'=')));
  const start=source.indexOf('function '+func+'(m)'),end=source.indexOf('\n',start);
  const ctx={setTimeout:()=>1,clearTimeout(){}};vm.createContext(ctx);vm.runInContext(read('shared/game-interaction.js'),ctx);
  vm.runInContext('let S='+init+',sent=0,renders=0;const myI=()=>0,matchKey=s=>s.uid,GUEST=()=>true,HOST=()=>false,NET={status:"ok",send:()=>{sent++;return true}},render=()=>renders++,vFight=render,toast=()=>{},tab="battle";'+prefix+source.slice(start,end),ctx);
  vm.runInContext(func+'({a:"pick"});'+func+'({a:"pick"});',ctx);assert.equal(vm.runInContext('sent',ctx),1,file);
  vm.runInContext(ack+';'+func+'({a:"pick"});',ctx);assert.equal(vm.runInContext('sent',ctx),2,file);
 }
});
test('battle disclosure keeps manual choice across routine renders and expands scores at conclusion',()=>{
 const I=world(),summary={dataset:{},textContent:'参加者'},score={open:true,querySelector:()=>summary},history={open:true},container={dataset:{},querySelector:s=>s==='#scoreDetails'?score:history};
 I.battleDetails(container,'round1',false,11);assert.equal(score.open,false);assert.equal(history.open,false);assert.equal(summary.textContent,'参加者（11人）');
 score.open=true;history.open=true;I.battleDetails(container,'round1',false,11);assert.equal(score.open,true);assert.equal(history.open,true);
 score.open=false;I.battleDetails(container,'round1',true,11);assert.equal(score.open,true);score.open=false;I.battleDetails(container,'round1',true,11);assert.equal(score.open,false);
 I.battleDetails(container,'round2',false,2);assert.equal(score.open,true);assert.equal(history.open,false);
});
test('mine board follows current tile by changing only its own scroll when offscreen',()=>{
 const I=world(),box={scrollTop:40,getBoundingClientRect:()=>({top:100,bottom:280})},tile=(top,bottom)=>({getBoundingClientRect:()=>({top,bottom})});
 assert.equal(I.revealInScroll(box,tile(110,145)),false);assert.equal(box.scrollTop,40);
 assert.equal(I.revealInScroll(box,tile(280,324)),true);assert.equal(box.scrollTop,92);
 assert.equal(I.revealInScroll(box,tile(78,122)),true);assert.equal(box.scrollTop,62);
 assert.equal(I.revealInScroll(box,null),false);
});
test('maxi selection never resolves until confirmation; draft, CPU, local and online all guard invalid input',()=>{
 const h=read('index.html'),a=h.indexOf('function canDraftSelect('),b=h.indexOf('$("nextBtn").onclick',a);
 const elements={},sent=[],moves=[],c={G:null,ORDER:['A','B'],maxiPaused:()=>false,sfx(){},render(){},other:x=>x==='A'?'B':'A',codes:()=>[],endKind:()=>'',codeOf:x=>x,ENG:{cpuCode:()=> 'b'},draftPick:x=>{moves.push(['draft',x]);c.G.sel=null;c.G.draft.pool=c.G.draft.pool.filter(y=>y!==x)},resolve:(a,b)=>moves.push([a,b]),coverFor:x=>moves.push(['cover',x]),send:m=>{sent.push(m);return true},maybeSendCard(){},$:id=>elements[id]||(elements[id]={addEventListener:(k,f)=>{elements[id][k]=f}})};
 vm.createContext(c);vm.runInContext(h.slice(a,b),c);
 const evt=id=>({target:{closest:()=>({dataset:{id},getAttribute:()=>'false'})}});
 c.G={opp:'cpu',stage:'pick',you:'A',left:{A:['a','c'],B:['b']},sel:null,locks:{},pend:{}};
 c.choose('a');assert.equal(moves.length,0);assert.equal(c.G.sel,'a');
 c.choose('a');assert.equal(c.G.sel,null);elements.setBtn.onclick();assert.equal(moves.length,0);
 c.choose('c');elements.setBtn.onclick();assert.deepEqual(moves,[['c','b']]);assert.equal(c.G.sel,null);
 c.G={opp:'local',stage:'pick',chooser:'A',left:{A:['a'],B:['b']},locks:{},pend:{}};
 c.choose('a');assert.equal(moves.length,1);elements.setBtn.onclick();assert.equal(c.G.pend.A,'a');assert.deepEqual(moves.at(-1),['cover','B']);
 c.G={opp:'online',stage:'pick',you:'A',left:{A:['a'],B:['b']},locks:{},pend:{},turn:2};c.choose('a');assert.equal(sent.length,0);elements.setBtn.onclick();assert.equal(sent.length,1);elements.setBtn.onclick();assert.equal(sent.length,1);
 c.G={opp:'online',stage:'draft',you:'A',draft:{k:0,pool:['a','b']},sel:null};
 elements.pool.click(evt('b'));assert.equal(c.G.sel,'b');assert.equal(sent.length,1);elements.draftSetBtn.onclick();assert.equal(sent.length,2);assert.deepEqual(moves.at(-1),['draft','b']);elements.draftSetBtn.onclick();assert.equal(sent.length,2);
});
test('battle markup puts turn status and important controls before optional scores and histories',()=>{
 for(const [file,action] of [['bappai.html','id="act"'],['jirai.html','id="playArea"']]){
  const h=read(file),start=h.indexOf('<section id="game"'),end=h.indexOf('</section>',start),game=h.slice(start,end);
  assert.ok(game.indexOf('id="gpState"')<game.indexOf(action));assert.ok(game.indexOf(action)<game.indexOf('id="scoreDetails"'));assert.ok(game.indexOf('id="scoreDetails"')<game.indexOf('id="battleHistory"'));assert.equal((game.match(/id="quit"/g)||[]).length,1);
 }
 const sf=read('salary.html');assert.ok(sf.includes('class="arena sf-battle-arena"'));assert.ok(sf.includes('本当にスキップ？'));assert.ok(sf.includes('if(B?.auto){B.auto=false;D.autoPref=false;'));
});
