const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const h=fs.readFileSync(require('node:path').join(__dirname,'../salary.html'),'utf8');
test('salary recorded effects cap concurrent nodes and release every filter/gain on stop',()=>{
 const c={};vm.createContext(c);vm.runInContext(h.slice(h.indexOf('const SE_ACTIVE='),h.indexOf('function tone('))+'\nthis.active=SE_ACTIVE;',c);
 const sources=[];for(let i=0;i<40;i++){const s={stops:0,disconnects:0,stop(){this.stops++},disconnect(){this.disconnects++}};const filter={disconnects:0,disconnect(){this.disconnects++}},gain={disconnects:0,disconnect(){this.disconnects++}};sources.push({s,filter,gain});c.trackSE(s,filter,gain);}
 assert.equal(c.active.size,24);assert.equal(sources[0].s.stops,1);assert.equal(sources[0].filter.disconnects,1);
 c.stopSfx();assert.equal(c.active.size,0);assert.ok(sources.every(x=>x.s.stops===1&&x.filter.disconnects===1&&x.gain.disconnects===1));
 sources[0].s.onended();assert.equal(sources[0].gain.disconnects,1);
});
test('salary warmup decodes just three frequently used effects and resumes only on demand',()=>{
 const calls=[],c={D:{sound:true},seLoad:n=>calls.push(n)};vm.createContext(c);vm.runInContext(h.slice(h.indexOf('let seWarmed=false'),h.indexOf('["pointerdown","keydown"].forEach(ev=>document.addEventListener(ev,warmSE'))+'\nthis.warm=warmSE;',c);
 c.warm();c.warm();assert.deepEqual(calls,['tap','hit','win']);
});
test('decoded sound LRU retains only 8MiB and promotes recently used sounds',()=>{
 const c={};vm.createContext(c);vm.runInContext(h.slice(h.indexOf('const SE_BUF='),h.indexOf('function seCtx()'))+'\nthis.buf=SE_BUF;this.lru=SE_LRU;',c);
 const b={length:262144,numberOfChannels:2};for(let i=0;i<4;i++)c.seRemember('s'+i,b);
 assert.equal(c.lru.size,4);c.seCached('s0');c.seRemember('s4',b);assert.equal(c.buf.s1,undefined);assert.ok(c.buf.s0);assert.ok(c.buf.s4);
 c.seRemember('huge',{length:4000000,numberOfChannels:2});assert.equal(c.buf.huge,undefined);assert.equal([...c.lru.values()].reduce((a,b)=>a+b,0),8*1024*1024);
});
