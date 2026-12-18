const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('all four guides offer correct feedback and remain read-only',()=>{
 const c={};vm.createContext(c);vm.runInContext(read('shared/game-guide.js'),c);
 for(const [game,correct,wrong] of [['bappai',1,0],['jirai',1,0],['maxi',2,0],['salary',0,1]]){
  assert.equal(c.GameGuide.feedback(game,correct).correct,true);assert.equal(c.GameGuide.feedback(game,wrong).correct,false);assert.equal(c.GameGuide.feedback(game,99),null);
 }
 assert.equal(c.GameGuide.feedback('unknown',0),null);
});
test('quiz mounts semantic buttons with accessible announcement and permits retry',()=>{
 class El{constructor(d,tag){this.ownerDocument=d;this.tagName=tag;this.children=[];this.attrs={};this.dataset={};}append(...args){this.children.push(...args)}replaceChildren(...args){this.children=args}setAttribute(k,v){this.attrs[k]=v}addEventListener(k,fn){this[k]=fn}}
 const d={createElement(tag){return new El(d,tag)},addEventListener(){}};const c={document:d};vm.createContext(c);vm.runInContext(read('shared/game-guide.js'),c);
 const el=new El(d,'div');c.GameGuide.mount(el,'jirai');const [summary,ol,q,row,status]=el.children[0].children;assert.equal(summary.tagName,'summary');assert.equal(ol.children.length,3);assert.equal(row.children.length,2);assert.equal(status.attrs.role,'status');
 row.children[0].click();assert.equal(status.dataset.correct,'false');row.children[1].click();assert.equal(status.dataset.correct,'true');assert.equal(row.children[0].attrs['aria-pressed'],'false');assert.equal(row.children[1].attrs['aria-pressed'],'true');
});
test('maxi guest rematch: failed send, repeat tap, timeout retry, stale timer after new match',()=>{
 const h=read('index.html'),start=h.indexOf('function nextGame(swap)'),end=h.indexOf('/* ---------- render ---------- */',start);const timers=[],c={G:{opp:'online',you:'A',winner:'B',matchOver:'B'},NET:{host:false},cfg:{},other:x=>x==='A'?'B':'A',maxiPaused:()=>false,render(){},send:()=>false,setTimeout:f=>timers.push(f)};
 vm.createContext(c);vm.runInContext(h.slice(start,end),c);c.nextGame(false);assert.match(c.G.againError,/送れません/);assert.equal(timers.length,0);
 let sends=0;c.send=()=>{sends++;return true};c.nextGame(false);c.nextGame(false);assert.equal(sends,1);assert.equal(c.G.waitAgain,true);timers.shift()();assert.equal(c.G.waitAgain,false);assert.match(c.G.againError,/もう一度/);
 c.nextGame(true);assert.equal(sends,2);c.G={opp:'online',waitAgain:true};timers.shift()();assert.equal(c.G.waitAgain,true);
});
test('guide resources included by all games and offline cache',()=>{
 for(const file of ['bappai.html','jirai.html','index.html','salary.html']){const h=read(file);assert.ok(h.includes('shared/game-guide.js?v=3'));assert.ok(h.includes('shared/game-guide.css?v=1'));}
 assert.ok(read('sw.js').includes('./shared/game-guide.js?v=3'));assert.ok(read('sw.js').includes('./shared/game-guide.css?v=1'));
});
