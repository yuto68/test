const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('HTML size budgets and extracted asset fingerprints, no eager image/audio embedding',()=>{
 const maxi=read('index.html'),salary=read('salary.html');assert.ok(Buffer.byteLength(maxi)<150000);assert.ok(Buffer.byteLength(salary)<600000);
 const img=JSON.parse(maxi.match(/const IMG=(\{.*?\});/)[1]),se=JSON.parse(salary.match(/const SE_DATA=(\{.*?\});/)[1]);
 assert.equal(Object.keys(img).length,15);assert.equal(Object.keys(se).length,16);
 for(const [files,format] of [[img,'jpg'],[se,'mp3']])for(const f of Object.values(files)){const b=fs.readFileSync(path.join(__dirname,'..',f));const hash=crypto.createHash('sha256').update(b).digest('hex');assert.ok(f.endsWith('.'+format));assert.ok(path.basename(f).includes(hash.slice(0,format==='jpg'?12:16)));assert.ok(b.length>1000);}
 assert.equal(maxi.includes('data:image/jpeg;base64,'),false);assert.ok(salary.includes('const bytes=fetch(url,'));
});
test('salary transmits through both library endpoints with concurrent load dedup and reattempt after failure',async()=>{
 const h=read('salary.html'),scripts=[],timers=new Map();let id=0;
 const c={document:{createElement:()=>({remove(){this.removed=true}}),head:{appendChild(s){scripts.push(s)}}},setTimeout:f=>{timers.set(++id,f);return id},clearTimeout:id=>timers.delete(id)};c.window=c;vm.createContext(c);
 vm.runInContext(h.slice(h.indexOf('function loadPeerLibrary()'),h.indexOf('/* NETKIT:')),c);
 const p=c.loadPeerLibrary();assert.equal(c.loadPeerLibrary(),p);assert.match(scripts[0].src,/unpkg/);timers.values().next().value();assert.equal(scripts[0].removed,true);assert.match(scripts[1].src,/jsdelivr/);
 scripts[1].onerror();await assert.rejects(p);await Promise.resolve();const p2=c.loadPeerLibrary();assert.equal(scripts.length,3);c.Peer=function(){};scripts[2].onload();await p2;
});
test('maxi image result export avoids base64 copies and cleans up URL',()=>{
 const h=read('index.html'),src=h.slice(h.indexOf('/* result image */'),h.indexOf('/* ---------- online ---------- */'));assert.match(src,/c\.toBlob/);assert.match(src,/URL\.revokeObjectURL/);assert.match(src,/if\(G!==game\)return/);assert.doesNotMatch(src,/toDataURL/);
});
