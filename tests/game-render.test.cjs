const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
function world(){
 const c={};vm.createContext(c);vm.runInContext(read('shared/game-render.js'),c);
 const el={children:[],assignments:0,replacements:0,ownerDocument:{createElement(tag){
   assert.equal(tag,'template');const t={content:{children:[]}};
   Object.defineProperty(t,'innerHTML',{set(markup){const x=node(markup);this.content={children:[x],firstElementChild:x};}});return t;
 }}};
 function node(markup){return {markup,replaceWith(next){el.children[el.children.indexOf(this)]=next;el.replacements++;}};}
 Object.defineProperty(el,'innerHTML',{set(markup){el.assignments++;el.children=(markup.match(/<button[^>]*>.*?<\/button>|<span[^>]*>.*?<\/span>/g)||[]).map(node);}});
 return {R:c.GameRender,el};
}
test('60-cell board changes only current and previous tiles, preserving unchanged nodes',()=>{
 const {R,el}=world(),make=n=>Array.from({length:60},(_,i)=>'<span class="'+(i===n?'cur':'')+'">'+i+'</span>');
 assert.equal(R.rows(el,make(1),'match1'),60);const nodes=el.children.slice();
 assert.equal(R.rows(el,make(1),'match1'),0);assert.equal(R.rows(el,make(2),'match1'),2);
 assert.equal(el.assignments,1);assert.equal(el.replacements,2);
 for(let i=0;i<60;i++)assert.equal(el.children[i]===nodes[i],i!==1&&i!==2);
 assert.equal(R.rows(el,make(2),'match2'),60);assert.equal(el.assignments,2);
});
test('selection, deselection, and switch between button and span preserve the correct markup',()=>{
 const {R,el}=world();const m=(p,tag='button')=>Array.from({length:3},(_,i)=>'<'+tag+' aria-pressed="'+(i===p)+'">'+i+'</'+tag+'>');
 R.rows(el,m(0));const n=el.children[2];assert.equal(R.rows(el,m(1)),2);assert.equal(el.children[2],n);assert.match(el.children[0].markup,/false/);assert.match(el.children[1].markup,/true/);
 assert.equal(R.rows(el,m(-1,'span')),3);assert.ok(el.children.every(n=>n.markup.startsWith('<span')));
 assert.equal(R.rows(el,m(-1,'span').slice(0,2)),2);assert.equal(el.children.length,2);
});
test('history table is not generated again until display key changes',()=>{
 const {R,el}=world();let calls=0;const build=()=>{calls++;return '<span>history</span>';};
 assert.equal(R.section(el,'r1',build),true);assert.equal(R.section(el,'r1',build),false);assert.equal(R.section(el,'r2',build),true);assert.equal(calls,2);
});
test('three pages use incremental board renderer loaded before inline code and available offline',()=>{
 for(const [p,ids] of [['bappai.html',['scores','tags']],['jirai.html',['scores']],['maxi.html',['pool','hand']]]){
   const h=read(p);assert.match(h,/src="shared\/game-render\.js\?v=1"/);for(const id of ids)assert.ok(h.includes('GameRender.rows($("'+id+'")'));
 }
 assert.match(read('jirai.html'),/GameRender\.rows\(tiles,h,S\.uid\)/);
 assert.match(read('sw.js'),/"\.\/shared\/game-render\.js\?v=1"/);
});
