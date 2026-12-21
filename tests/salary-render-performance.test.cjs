const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),h=read('salary.html');
function slice(a,b){const start=h.indexOf(a),end=h.indexOf(b,start+1);assert.ok(start>=0&&end>start);return h.slice(start,end);}
test('portrait markup is deterministic, invalidated by name, age and image availability, and stays bounded',()=>{
 const ctx={IMG:{ok:false},SF:{age:c=>c.age},imgPath:c=>'img/'+(c.age>=30?'30':'20')+'.jpg',esc:s=>s,svgAva:(c,sz)=>{ctx.calls++;return '<svg '+sz+'>'+c.name+' '+c.age+'</svg>'},calls:0};
 vm.createContext(ctx);vm.runInContext(slice('const AVATAR_CACHE','function svgAva('),ctx);
 const c={seed:1,sp:'human',gen:'m',age:22,name:'A'};const a=ctx.avatar(c,64);assert.equal(ctx.calls,1);assert.equal(ctx.avatar({...c},64),a);assert.equal(ctx.calls,1);
 c.name='B';assert.match(ctx.avatar(c,64),/B/);c.age=32;assert.match(ctx.avatar(c,64),/32/);ctx.IMG.ok=true;assert.match(ctx.avatar(c,64),/img\/30.jpg/);assert.match(ctx.avatar(c,26),/width="26"/);
 for(let i=0;i<400;i++)ctx.avatar({...c,seed:i,name:'p'+i},64);
 assert.equal(vm.runInContext('AVATAR_CACHE.size',ctx),256);
});
function fixture(){
 const ctx={};vm.createContext(ctx);vm.runInContext(read('shared/game-interaction.js'),ctx);vm.runInContext(read('shared/game-render.js'),ctx);vm.runInContext(slice('function renderFightFrame','function vFight'),ctx);
 const sections={};let writes=0;
 const ownerDocument={createElement(tag){assert.equal(tag,'template');const t={};Object.defineProperty(t,'innerHTML',{configurable:true,set(markup){const n=node(markup);t.content={firstElementChild:n,children:[n]};}});return t;}};
 const node=(markup,owner)=>({markup,replaceWith(next){owner.children[owner.children.indexOf(this)]=next;}});
 function section(arena=false){let writes=0,markup='';const el={children:[],dataset:{},ownerDocument,get writes(){return writes}};
 Object.defineProperty(el,'innerHTML',{get:()=>markup,set(value){writes++;markup=value;if(arena)el.children=[...value.matchAll(/<div[^>]*>[^<]*<\/div>/g)].map(m=>node(m[0],el));}});
 return el;}
 const view={querySelector:s=>sections[s]||null};Object.defineProperty(view,'innerHTML',{set(){writes++;sections['.sf-battle-arena']=section(true);sections['#sfFightPrefix']=section();sections['#sfFightActions']=section();sections['#sfFightNetwork']=section();}});
 // Real renderer uses replaceWith on detached template children; assign it when the fixture adopts a node.
 const make=ownerDocument.createElement;ownerDocument.createElement=tag=>{const t=make(tag);const prop=Object.getOwnPropertyDescriptor(t,'innerHTML');Object.defineProperty(t,'innerHTML',{set(markup){prop.set.call(t,markup);t.content.firstElementChild.replaceWith=function(next){const a=sections['.sf-battle-arena'];a.children[a.children.indexOf(this)]=next;};}});return t;};
 return {ctx,sections,view,get writes(){return writes}};
}
test('battle frame preserves the arena and unchanged sections when connection status or one fighter changes',()=>{
 const f=fixture(),{ctx,view,sections}=f,match={};
 const render=(turn,op,act='choose',net='connected',mid='turn')=>ctx.renderFightFrame(view,match,turn,'VS',`<div>${op}</div>`,'<div>me</div>',mid,act,net);
 render(1,'100');const arena=sections['.sf-battle-arena'],head=sections['#sfFightPrefix'],actions=sections['#sfFightActions'],net=sections['#sfFightNetwork'],nodes=arena.children.slice();
 assert.equal(nodes.length,3);render(1,'100','choose','reconnecting');assert.equal(f.writes,1);assert.equal(head.writes,1);assert.equal(actions.writes,1);assert.equal(net.writes,2);assert.deepEqual(arena.children,nodes);
 render(2,'80','choose','connected','next');assert.equal(f.writes,1);assert.equal(arena.children[1],nodes[1]);assert.notEqual(arena.children[0],nodes[0]);assert.notEqual(arena.children[2],nodes[2]);assert.equal(arena.dataset.turn,2);
 render(2,'80','waiting','connected','next');assert.equal(actions.writes,2);assert.equal(arena.writes,1);
});
test('battle renderer is offline precached and resets rematch availability after reconnect',()=>{
 assert.match(h,/src="shared\/game-render\.js\?v=1"/);
 assert.match(read('sw.js'),/"\.\/shared\/game-render\.js\?v=1"/);
 assert.match(h,/ag\.disabled=!ready;ag\.textContent=ready\?"もう一戦"/);
 assert.match(h,/setTimeout\(\(\)=>\{d\.remove\(\);if\(!el\.querySelector\("\.dmg"\)\)/);
});
