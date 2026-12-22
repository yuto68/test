const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const path=require("node:path"),source=fs.readFileSync(path.join(__dirname,"../shared/game-polish.js"),"utf8");
function fixture(shared=new Map(),media=false){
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
 const clips=[];
 class Media{constructor(src){this.src=src;this.paused=true;this.listeners={};clips.push(this);}addEventListener(k,f){this.listeners[k]=f;}removeEventListener(k,f){if(this.listeners[k]===f)delete this.listeners[k];}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}}
 const c={localStorage:{getItem:k=>shared.get(k),setItem:(k,v)=>shared.set(k,v)},document:doc,navigator:{vibrate(){vibrations++;}},AudioContext:Audio,addEventListener:(k,f)=>listeners[k]=f,crypto:{randomUUID:()=>String(++serial)},setTimeout:(f)=>{const k=++serial;timers.set(k,f);return k;},clearTimeout:k=>timers.delete(k),console,Date};if(media)c.Audio=Media;c.window=c;vm.createContext(c);vm.runInContext(source,c);
 let sound=true;const ux=c.GamePolish.create({game:"bappai",anchor:"none",home:"none",getSound:()=>sound,setSound:v=>sound=v});
 return {c,doc,ux,timers,clips,shared,listeners,getOsc:()=>oscillators,getVib:()=>vibrations,setSound:v=>sound=v};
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
 for(const [file,prefix] of [["bappai.html","yuto68-bappai-"],["jirai.html","yuto68-jirai-"],["maxi.html","maxikoroshi-v3-"]]){
  const h=fs.readFileSync(path.join(__dirname,"..",file),"utf8");
  for(const x of ["shared/game-polish.css?v=9","shared/game-polish.js?v=13",'id="gpProgress"',"UX.mount()","UX.record({","UX.setScene(",prefix])assert.ok(h.includes(x),file+" "+x);
  if(file==="maxi.html"){assert.doesNotMatch(h,/id="gpPresets"|王道勝負|上級チャレンジ/);for(const x of ['id="oppSeg"','id="lvSeg"','data-v="master">ポケモンマスター','id="matchSeg"','id="ruleSeg"'])assert.ok(h.includes(x),x);}else assert.ok(h.includes('id="gpPresets"'),file);
  for(const m of h.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(m[1])new vm.Script(m[1]);
 }
});

test("sourced media plays after enable, respects volume/scene and background, and falls back on error",async()=>{
 const f=fixture(new Map([["game-polish-common",JSON.stringify({music:false})]]),true);f.ux.mount();f.ux.prefs.music=true;
 assert.equal(f.clips.length,0);f.listeners.pointerdown();assert.equal(f.clips.length,1);
 const bg=f.clips[0];assert.equal(bg.src,"audio/curated/bappai.mp3");f.c.GamePolish.saveCommon({...f.ux.prefs,music:true});assert.equal(bg.loop,true);assert.equal(bg.paused,false);
 f.ux.setScene("play");assert.equal(f.clips.length,1);
 f.ux.prefs.musicVol=.2;f.ux.sync();assert.ok(Math.abs(bg.volume-.13)<1e-9);
 let fallback=0;f.ux.cue("boom",()=>fallback++);const s=f.clips[1];assert.equal(s.src,"audio/party/boom.mp3");assert.equal(s.paused,false);
 s.listeners.error();assert.equal(fallback,1);f.ux.cue("tap");const a=f.clips[2];f.doc.hidden=true;f.listeners.visibilitychange();assert.equal(bg.paused,true);assert.equal(a.paused,true);
 f.doc.hidden=false;f.listeners.visibilitychange();assert.equal(bg.paused,false);f.ux.prefs.music=false;f.ux.sync();assert.equal(bg.paused,true);
 f.setSound(false);const count=f.clips.length;f.ux.cue("tap");assert.equal(f.clips.length,count);
});
test("all supplied artwork and sourced cues exist and have media headers",()=>{
 for(const game of ["maxi","bappai","jirai"]){for(const type of ["board","burst"]){const b=fs.readFileSync(path.join(__dirname,"../assets/party",game+"-"+type+".webp"));assert.equal(b.subarray(8,12).toString(),"WEBP");}assert.ok(fs.statSync(path.join(__dirname,"../audio/party",game+".mp3")).size>100000);}
 for(const name of ["tap","tick","flip","safe","hit","boom","special","lose","drum"])assert.ok(fs.statSync(path.join(__dirname,"../audio/party",name+".mp3")).size>500);
});

test("standalone party entry points can install the shared service worker",()=>{
 const f=fixture();let registrations=[];f.c.location={protocol:"https:",hostname:"example.com"};f.c.navigator.serviceWorker={register:src=>{registrations.push(src);return Promise.resolve();}};f.ux.mount();assert.deepEqual(registrations,["sw.js"]);
});

test("portal profile, optional common preferences, stored replay and card statistics use device-local data",()=>{
 const f=fixture();const P=f.c.GamePolish;P.saveProfile("テストユーザー");assert.equal(P.profile().name,"テストユーザー");assert.equal(P.common(),null);P.saveCommon({music:true,musicVol:.2,seVol:.5,motion:false,vib:false});const g=fixture(f.shared);assert.equal(g.ux.prefs.music,true);assert.equal(g.ux.prefs.motion,false);assert.equal(g.ux.prefs.seVol,.5);
 g.ux.record({id:"one",mode:"online",win:true,replay:["<b>セーフ"],cards:[{name:"カード",win:true}]});g.ux.record({id:"two",mode:"cpu",win:true,cards:[{name:"カード",win:false}]});g.ux.record({id:"three",mode:"local",win:false});const a=P.statsFor("bappai");assert.equal(a.streak,2);assert.equal(a.rate,1);assert.equal(a.cards[0].used,2);assert.equal(a.cards[0].won,1);assert.equal(P.recent("bappai").at(-1).replay[0],"<b>セーフ");
});

test("rapid repeated sound reuses idle players, limits concurrent voices and ignores stale callbacks",async()=>{
 const f=fixture(new Map([["game-polish-common",JSON.stringify({music:false})]]),true);f.ux.mount();f.listeners.pointerdown();
 for(let i=0;i<100;i++){f.ux.cue("tap");f.clips.at(-1).listeners.ended();}
 assert.equal(f.clips.length,1,"completed taps reuse the same player");
 let fallback=0;for(let i=0;i<30;i++)f.ux.cue("tap",()=>fallback++);
 assert.ok(f.clips.length<=6);assert.equal(f.clips.filter(x=>!x.paused).length,6);
 const stale=f.clips[0].listeners.error;
 f.ux.prefs.seVol=0;f.ux.sync();assert.equal(f.clips.filter(x=>!x.paused).length,0);
 stale?.();assert.equal(fallback,0);f.ux.cue("tap");assert.equal(f.clips.filter(x=>!x.paused).length,0);
 f.ux.prefs.seVol=.8;f.ux.sync();f.ux.cue("hit");assert.ok(Math.abs(f.clips.at(-1).volume-.464)<1e-9);
 f.listeners.pagehide();assert.equal(f.clips.filter(x=>!x.paused).length,0);
});
test("music fallback is single, failed file is not repeatedly requested, zero volume halts and online retries",async()=>{
 const f=fixture(new Map(),true);f.ux.mount();f.ux.prefs.music=true;f.listeners.pointerdown();await Promise.resolve();
 f.clips[0].onerror({});assert.equal(f.timers.size,1);assert.equal(f.clips.length,1);
 for(let i=0;i<10;i++)f.ux.sync();assert.equal(f.timers.size,1);assert.equal(f.clips.length,1);
 f.ux.prefs.musicVol=0;f.ux.sync();assert.equal(f.timers.size,0);
 f.ux.prefs.musicVol=.5;f.ux.sync();assert.equal(f.timers.size,1);
 f.listeners.online();assert.equal(f.timers.size,0);assert.equal(f.clips.length,2);
});

test("home tabs preserve existing controls and provide accessible selection and keyboard navigation",()=>{
 class Element{
  constructor(key,label){this.dataset=key?{gpPane:key,label}:{};this.children=[];this.attrs={};this.listeners={};this.hidden=false;}
  setAttribute(k,v){this.attrs[k]=v;}
  append(x){if(x.parent)x.parent.children=x.parent.children.filter(e=>e!==x);this.children.push(x);x.parent=this;}
  prepend(x){if(x.parent)x.parent.children=x.parent.children.filter(e=>e!==x);this.children.unshift(x);x.parent=this;}
  querySelectorAll(){return this.children.filter(e=>e.dataset.gpPane);}
  querySelector(sel){return this.children.find(e=>e.className===sel.slice(1));}
  addEventListener(k,v){this.listeners[k]=v;}
  focus(){this.focused=true;}
 }
 const doc={createElement:()=>new Element()},c={document:doc,scrollTo(){c.scrolled=true;}};vm.createContext(c);vm.runInContext(source,c);
 const home=new Element(),play=new Element("play","対戦"),rules=new Element("rules","ルール設定"),history=new Element("history","成績"),sum=new Element(),portal=new Element(),room=new Element();
 portal.className="gp-portal-link";play.append(room);sum.append(portal);for(const e of [play,rules,history,sum])home.append(e);
 c.GamePolish.mountHomeTabs(home,sum);
 const nav=home.children[1],tabs=nav.children;assert.equal(nav.attrs.role,"tablist");assert.equal(play.hidden,false);assert.equal(rules.hidden,true);assert.equal(history.hidden,true);assert.equal(history.children[0],sum);assert.equal(home.children[0].children[0],portal);
 tabs[1].listeners.click();assert.equal(rules.hidden,false);assert.equal(play.hidden,true);assert.equal(play.children[0],room);assert.equal(tabs[1].attrs["aria-selected"],"true");assert.equal(c.scrolled,true);
 let prevented=false;tabs[1].listeners.keydown({key:"End",preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(history.hidden,false);assert.equal(tabs[2].focused,true);assert.equal(tabs[2].tabIndex,0);
 c.GamePolish.homeSelect("play");assert.equal(play.hidden,false);assert.equal(history.hidden,true);
 assert.equal(c.GamePolish.homeSelect("missing"),false);
});

test("a pending blocked arrival attempt is retried on touch release without duplicating the BGM player",async()=>{
 const shared=new Map([["game-polish-common",JSON.stringify({music:true})]]);
 const f=fixture(shared,true);let rejectArrival,attempts=0;
 f.c.Audio.prototype.play=function(){attempts++;if(attempts===1)return new Promise((resolve,reject)=>rejectArrival=reject);this.paused=false;return Promise.resolve();};
 f.ux.mount();assert.equal(attempts,1);assert.equal(f.clips.length,1);
 f.listeners.pointerup({type:"pointerup",isTrusted:true});assert.equal(attempts,2);assert.equal(f.clips.length,1);assert.equal(f.clips[0].paused,false);
 rejectArrival(Object.assign(new Error("blocked"),{name:"NotAllowedError"}));await new Promise(r=>setImmediate(r));
 assert.equal(f.clips[0].paused,false);f.listeners.click({type:"click",isTrusted:true});assert.equal(attempts,2);
});
test("party games attempt the first track immediately on a fresh device",async()=>{const f=fixture(new Map(),true);f.ux.mount();await new Promise(r=>setImmediate(r));assert.equal(f.ux.prefs.music,true);assert.equal(f.clips.length,1);assert.equal(f.clips[0].paused,false);assert.equal(f.doc.documentElement.attrs["data-yuto-bgm-state"],"playing");});
