const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const js=fs.readFileSync(require('node:path').join(__dirname,'../shared/save-guard.js'),'utf8');
function fixture(){const map=new Map(),blocked=new Set();const storage={getItem:k=>map.get(k)??null,setItem(k,v){if(blocked.has(k))throw Error('quota');map.set(k,v);},removeItem:k=>map.delete(k)};const c={localStorage:storage};vm.createContext(c);vm.runInContext(js,c);return {api:c.GameSave,map,storage,blocked};}
const key='salary-save',data=n=>({money:n,roster:[{id:'a',st:{pow:40},cap:{pow:80},traits:[]}],co:{body:'会社'}}),prev=k=>'yuto-save-prev:'+k;
test('corrupted JSON and wrong shape restore only previous valid salary save',()=>{
 const {api,map}=fixture();assert.ok(api.write(key,data(100)));assert.ok(api.write(key,data(200)));
 for(const bad of ['{broken','{"roster":[null]}','{"roster":[],"money":"x"}']){map.set(key,bad);assert.equal(api.read(key,null).money,100);}
 assert.ok(api.write(key,data(150)));assert.equal(api.read(key,null).money,150);assert.equal(JSON.parse(map.get(prev(key))).money,100);
});
test('manual reset/import removes previous save and missing primary never resurrects backup',()=>{
 const {api,map}=fixture();api.write(key,data(100));api.write(key,data(200));assert.ok(api.replace(key,{roster:[]}));assert.equal(map.has(prev(key)),false);assert.equal(api.read(key,null).roster.length,0);
 api.write(key,data(300));map.delete(key);assert.equal(api.read(key,null),null);
});
test('quota failure retains existing valid primary; backup quota does not block current save',()=>{
 const {api,map,blocked}=fixture();api.write(key,data(100));blocked.add(prev(key));assert.ok(api.write(key,data(200)));blocked.add(key);assert.equal(api.write(key,data(300)),false);assert.equal(JSON.parse(map.get(key)).money,200);
});
test('party explicit quit clears old backup; preferences reject malformed data and dangerous keys',()=>{
 const {api,map}=fixture();const k='bappai-state';const s={v:8,players:[{n:'A',pt:1,x:0,used:[]},{n:'B',pt:0,x:0,used:[]}],log:[],tags:[],traps:[],choosers:[],picks:{},phase:'set'};
 assert.ok(api.write(k,s));assert.ok(api.write(k,{...s,phase:'pick'}));assert.ok(map.has(prev(k)));assert.ok(api.write(k,null));assert.equal(map.has(prev(k)),false);assert.equal(api.read(k,{}),null);
 assert.equal(api.valid('maxi-settings',JSON.parse('{"__proto__":{"polluted":true}}')),false);assert.equal(api.valid('jirai-conf',{names:[null]}),false);
});

test('failed save preserves the original valid backup even after a retry',()=>{
 const {api,map,blocked}=fixture();api.write(key,data(100));api.write(key,data(200));
 blocked.add(key);assert.equal(api.write(key,data(300)),false);
 assert.equal(JSON.parse(map.get(key)).money,200);assert.equal(JSON.parse(map.get(prev(key))).money,100);
 map.set(key,'{broken');assert.equal(api.write(key,data(300)),false);assert.equal(api.read(key,null).money,100);
});
