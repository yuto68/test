const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const path=require("node:path"),source=fs.readFileSync(path.join(__dirname,"../shared/game-polish.js"),"utf8");
function fixture(shared=new Map()){
 const nodes=new Map(),listeners={},timers=new Map();let serial=0,oscillators=0,vibrations=0;
 class Node{
  constructor(){this.children=[];this.dataset={};this.style={};this.attrs={};this.classList={toggle(){},add(){},remove(){}};}
  append(...x){this.children.push(...x);}
  remove(){}
  setAttribute(k,v){this.attrs[k]=v;}
 }
 const doc={hidden:false,documentElement:new Node(),body:new Node(),createElement:()=>new Node(),getElementById:k=>nodes.get(k)||null,addEventListener:(k,f)=>listeners[k]=f};
 const param=()=>({setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
 class Audio{
  constructor(){this.state="running";this.destination={};this.currentTime=1;}
  createGain(){return{gain:param(),connect(){}};}
  createOscillator(){oscillators++;return{frequency:param(),connect(){},start(){},stop(){}};}
  suspend(){this.state="suspended";return Promise.resolve();}
  resume(){this.state="running";return Promise.resolve();}
 }
 const c={localStorage:{getItem:k=>shared.get(k),setItem:(k,v)=>shared.set(k,v)},document:doc,navigator:{vibrate(){vibrations++;}},AudioContext:Audio,addEventListener:(k,f)=>listeners[k]=f,crypto:{randomUUID:()=>String(++serial)},setTimeout:(f)=>{const k=++serial;timers.set(k,f);return k;},clearTimeout:k=>timers.delete(k),console,Date};c.window=c;vm.createContext(c);vm.runInContext(source,c);
 let sound=true;const ux=c.GamePolish.create({game:"bappai",anchor:"none",home:"none",getSound:()=>sound,setSound:v=>sound=v});
 return {c,doc,ux,timers,shared,listeners,getOsc:()=>oscillators,getVib:()=>vibrations,setSound:v=>sound=v};
}
test("history records unique match once, keeps cumulative statistics and restores across reload",()=>{
 const f=fixture(),r={id:"round-one",mode:"online",result:"勝利",detail:"3人",win:true,special:true};
 assert.equal(f.ux.record(r),true);assert.equal(f.ux.record(r),false);assert.equal(f.ux.totals().played,1);assert.equal(f.ux.totals().wins,1);
 for(let i=0;i<65;i++)f.ux.record({id:"round-"+i,mode:"local",result:"完了"});
 assert.equal(f.ux.history().length,60);assert.equal(f.ux.totals().played,66);assert.equal(f.ux.totals().local,65);
 const reload=fixture(f.shared);assert.equal(reload.ux.totals().played,66);assert.equal(reload.ux.history().length,60);
});
test("audio begins on gesture, only one BGM timer exists, background stops it, sound and vibration respect settings",()=>{
 const f=fixture();f.ux.mount();assert.equal(f.getOsc(),0);assert.equal(f.timers.size,0);f.ux.prefs.music=true;
 f.listeners.pointerdown();assert.ok(f.getOsc()>0);assert.equal(f.timers.size,1);
 f.ux.setScene("danger");assert.equal(f.timers.size,1);
 const before=f.getOsc();f.setSound(false);f.ux.tone(500,0,.1,"triangle",.1);assert.equal(f.getOsc(),before);f.ux.prefs.vib=false;f.ux.buzz(30);assert.equal(f.getVib(),0);
 f.doc.hidden=true;f.listeners.visibilitychange();assert.equal(f.timers.size,0);f.doc.hidden=false;f.listeners.visibilitychange();assert.equal(f.timers.size,1);
 f.ux.prefs.music=false;f.ux.sync();assert.equal(f.timers.size,0);
});
test("all game HTMLs integrate shared CSS, audio UI, progress and presets without changing communication namespaces",()=>{
 for(const [file,prefix] of [["bappai.html","yuto68-bappai-"],["jirai.html","yuto68-jirai-"],["index.html","maxikoroshi-v3-"]]){
  const h=fs.readFileSync(path.join(__dirname,"..",file),"utf8");
  for(const x of ["shared/game-polish.css?v=1","shared/game-polish.js?v=1",'id="gpProgress"','id="gpPresets"',"UX.mount()","UX.record({","UX.setScene(",prefix])assert.ok(h.includes(x),file+" "+x);
  for(const m of h.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(m[1])new vm.Script(m[1]);
 }
});
