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
 for(const f of ['index.html','bappai.html','jirai.html','salary.html'])assert.ok(read(f).includes('shared/game-interaction.js?v=1'),f);
 assert.ok(read('sw.js').includes('./shared/game-interaction.js?v=1'));assert.ok(read('shared/game-polish.css').includes('#playArea[data-phase="mine"]{position:sticky'));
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
