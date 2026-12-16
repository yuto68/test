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
