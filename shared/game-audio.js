/* Low-latency shared sample playback. Fetch/decode small cues ahead of a gesture;
 * keep BGM streaming, and never queue delayed effects or play in a hidden tab. */
(function(root){"use strict";
const names=["tap","tick","flip","hit","boom","drum","safe","special","lose","chip","roll","land","step","merge","slide","shogi","four"];
const path=n=>"audio/party/"+n+".mp3",paths=new Set([...names.map(path),"audio/se/league-clear.mp3","audio/se/league-start.mp3"]);
// Only the current game's common cues are warmed. Rare effects are fetched
// on demand; the launcher never downloads the other games' effects.
function cuePlan(loc=root.location){
 const page=String(loc?.pathname||"").split("/").pop(), game=String(loc?.search||"");
 let extras=[];
 if(["maxi.html","bappai.html","jirai.html"].includes(page))extras=["flip","tick","safe","hit","boom","special","lose","drum"];
 else if(page==="holdem.html")extras=["chip","flip","tick","special","lose","safe"];
 else if(page==="board.html")extras=[game.includes("game=shogi")?"shogi":game.includes("game=four")?"four":"flip","tick","special","lose","safe"];
 else if(page==="party-dice.html")extras=["roll","land","step","special","lose","boom"];
 else if(page==="2048.html")extras=["slide","merge","special"];
 return ["tap",...extras].map(path);
}
function create(doc=root.document){
 const C=root.AudioContext||root.webkitAudioContext,O=root.OfflineAudioContext||root.webkitOfflineAudioContext;
 if(!C||!doc)return null;
 const buffers=new Map(),pending=new Map(),voices=new Set(),last=new Map();let ctx=null,decoder=null,unlocked=false,resuming=null,epoch=0,waiting=null,extraStarted=false,extraScheduled=false;const transient=new Map(),plan=cuePlan();
 function vol(){try{const p=JSON.parse(root.localStorage.getItem("game-polish-common")||"null");return Number.isFinite(p?.seVol)?Math.max(0,Math.min(1,p.seVol)):.8;}catch{return .8;}}
 function enabled(){
  if(doc.hidden||vol()<=0)return false;
  try{if(typeof root.YutoAudioEnabled==="function"&&!root.YutoAudioEnabled())return false;}catch{}
  const checkbox=doc.getElementById("board-se");if(checkbox&&!checkbox.checked)return false;
  for(const id of ["snd","sound","soundQuick"]){const e=doc.getElementById(id);if(e?.getAttribute("aria-pressed")==="false")return false;}
  return true;
 }
 function warm(p){
  if(!paths.has(p)||buffers.has(p)||!root.fetch)return Promise.resolve();if(pending.has(p))return pending.get(p);
  const task=Promise.resolve().then(()=>root.fetch(p,{cache:"force-cache"})).then(r=>{if(!r.ok)throw Error("audio");return r.arrayBuffer();}).then(bytes=>{
   const ac=decoder||ctx;if(!ac)throw Error("not unlocked");return ac.decodeAudioData(bytes);
  }).then(b=>buffers.set(p,b)).catch(()=>{}).finally(()=>pending.delete(p));pending.set(p,task);return task;
 }
 function warmExtras(){
  if(extraStarted||doc.hidden||!enabled())return;
  const connection=root.navigator?.connection;if(connection?.saveData||/^(?:slow-2g|2g)$/.test(connection?.effectiveType||""))return;
  extraStarted=true;let i=1;
  // Bound concurrent work and wait until the page has loaded, so music and
  // navigation can use the available bandwidth first.
  async function worker(){while(i<plan.length&&!doc.hidden&&enabled()){const p=plan[i++];await warm(p);}}
  void Promise.all([worker(),worker()]).finally(()=>{if(i<plan.length)extraStarted=false;});
 }
 function scheduleExtras(){
  if(extraStarted||extraScheduled||plan.length<2)return;extraScheduled=true;
  const task=()=>{extraScheduled=false;warmExtras();};
  const run=()=>{if(root.requestIdleCallback)root.requestIdleCallback(task,{timeout:1800});else if(root.setTimeout)root.setTimeout(task,500);else task();};
  if(doc.readyState==="complete"||doc.readyState===undefined)run();else root.addEventListener?.("load",run,{once:true});
 }
 try{if(O){decoder=new O(1,1,32000);if(enabled())warm(path("tap"));scheduleExtras();}}catch{}
 function unlock(force=false){
  if(doc.hidden||!enabled())return false;
  try{
   if(!ctx)ctx=new C({latencyHint:"interactive"});
   unlocked=true;if(ctx.state!=="running"&&(!resuming||force)){const attempt=Promise.resolve(ctx.resume()).catch(()=>{});resuming=attempt;attempt.finally(()=>{if(resuming===attempt)resuming=null;});}
   warm(path("tap"));scheduleExtras();return true;
  }catch{return false;}
 }
 function release(v,stop){if(!voices.delete(v))return;if(stop)try{v.source.stop();}catch{}try{v.source.disconnect();v.gain.disconnect();}catch{}}
 function stop(){epoch++;waiting=null;for(const v of [...voices])release(v,true);last.clear();}
 function fallback(p){
  // A short transient, not a delayed full cue, if the very first sample is still decoding.
  const frequency=p.endsWith("tap.mp3")?950:490;if(transient.has(frequency))return transient.get(frequency);
  const n=Math.max(1,Math.round(ctx.sampleRate*.045)),b=ctx.createBuffer(1,n,ctx.sampleRate),a=b.getChannelData(0);
  for(let i=0;i<n;i++){const t=i/ctx.sampleRate;a[i]=.65*Math.sin(2*Math.PI*(frequency*t-1300*t*t))*Math.exp(-95*t)*Math.min(1,t/.0015);}
  transient.set(frequency,b);return b;
 }
 function dispatched(p,gain,at){
  if(ctx?.state!=="running"||!enabled())return false;
  try{
   while(voices.size>=6)release(voices.values().next().value,true);
   const source=ctx.createBufferSource(),g=ctx.createGain(),sample=buffers.get(p);source.buffer=sample||fallback(p);
   g.gain.value=Math.max(0,Math.min(1,gain))*vol();source.connect(g);g.connect(ctx.destination);
   const v={source,gain:g};voices.add(v);source.onended=()=>release(v,false);source.start();
   const ms=Math.max(0,(root.performance?.now?.()??Date.now())-at);
   doc.documentElement?.setAttribute?.("data-yuto-se-dispatch-ms",ms.toFixed(2));
   doc.documentElement?.setAttribute?.("data-yuto-se-sample",sample?"decoded":"fallback");
   doc.documentElement?.setAttribute?.("data-yuto-se-cue",p);
   return true;
  }catch{return false;}
 }
 function play(p,gain=.6,pressedAt=null){
  p=p.replace(/^audio\/party\/\.\.\/se\//,"audio/se/");if(!paths.has(p))return false;
  if(!enabled())return true;
  if((!unlocked||ctx?.state!=="running")&&!unlock())return false;
  const now=root.performance?.now?.()??Date.now(),before=last.get(p);
  if(pressedAt===null&&before!==undefined&&now-before<55)return true;
  last.set(p,now);warm(p);
  const at=Number.isFinite(pressedAt)&&pressedAt<=now?pressedAt:now;
  if(ctx.state==="running"){waiting=null;return dispatched(p,gain,at);}
  if(ctx.state==="closed")return false;
  // Never schedule a source into a suspended context. Retain only the newest
  // transient for at most 120 ms while a legitimate activation resumes audio.
  const next={p,gain,at,epoch};waiting=next;
  if(resuming)resuming.then(()=>{if(waiting!==next)return;waiting=null;
   if(next.epoch===epoch&&(root.performance?.now?.()??Date.now())-now<=120)dispatched(p,gain,at);
  });else waiting=null;
  return true;
 }
 // Start feedback on contact whenever Web Audio is already running. A fresh
 // touch may not grant activation until release, so never queue that touch
 // at pointerdown while suspended. Remember the press through long holds.
 let lastButton=null,lastButtonAt=-Infinity,touchStart=null,mousePress=null;
 const time=()=>root.performance?.now?.()??Date.now();
 function control(e){
  if(e.isTrusted===false||!enabled())return null;
  const b=e.target?.closest?.("button, [role=button], input[type=button], input[type=submit], a[href], summary, select, input[type=checkbox], input[type=radio]");
  if(!b||b.disabled||b.getAttribute("aria-disabled")==="true"||b.closest("[inert]"))return null;
  if(["snd","sound","soundQuick","sSound","board-se"].includes(b.id))return null;
  return b;
 }
 function mark(b){lastButton=b;lastButtonAt=time();}
 function button(e,b=control(e)){
  if(!b)return false;
  if(!unlocked||ctx?.state!=="running")unlock();
  if(b===lastButton&&time()-lastButtonAt<350&&e.type==="click"&&e.detail!==0){lastButton=null;return true;}
  const now=time(),stamp=Number(e.timeStamp),at=Number.isFinite(stamp)&&stamp<=now&&now-stamp<10000?stamp:now;
  const played=play(path("tap"),.58,at);if(played&&e.type!=="click")mark(b);return played;
 }
 const touch=e=>e.pointerType==="touch"||e.pointerType==="pen";
 doc.addEventListener("pointerdown",e=>{
  if(e.isTrusted===false||e.isPrimary===false||e.button>0)return;
  unlock(true);
  if(!touch(e)){const b=control(e);mousePress=button(e,b)?b:null;return;}
  const b=control(e);
  touchStart={id:e.pointerId,x:e.clientX,y:e.clientY,b,played:false};
  if(b&&ctx?.state==="running")touchStart.played=button(e,b);
 },{capture:true,passive:true});
 doc.addEventListener("pointerup",e=>{
  if(e.isTrusted===false||e.isPrimary===false)return;
  if(!touch(e)){
   if(mousePress&&mousePress===control(e)){mark(mousePress);last.set(path("tap"),time());}
   mousePress=null;return;
  }
  const t=touchStart;if(t&&t.id!==e.pointerId)return;
  touchStart=null;unlock(true);
  if(!t?.b||t.b!==control(e)||Math.hypot(e.clientX-t.x,e.clientY-t.y)>=12)return;
  if(t.played){
   // Refresh both deduplication clocks at release, even after a long hold,
   // so the follow-up click and gameplay's own tap cue do not sound again.
   mark(t.b);last.set(path("tap"),time());
  }else button(e,t.b);
 },{capture:true,passive:true});
 doc.addEventListener("pointercancel",e=>{if(!touchStart||touchStart.id===e.pointerId)touchStart=null;mousePress=null;},{capture:true,passive:true});
 doc.addEventListener("keydown",e=>{if(e.isTrusted!==false)unlock(true);},{capture:true});
 doc.addEventListener("click",e=>{button(e);Promise.resolve().then(()=>{if(!enabled())stop();});},{capture:true});
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden){touchStart=null;mousePress=null;stop();try{Promise.resolve(ctx?.suspend?.()).catch(()=>{});}catch{}}else if(unlocked&&enabled())unlock();});
 root.addEventListener?.("pagehide",()=>{touchStart=null;mousePress=null;stop();});root.addEventListener?.("storage",()=>{if(!enabled())stop();});
 doc.addEventListener("change",()=>{if(!enabled())stop();});
 return {play,warm,stop,unlock};
}
// Warm only an explicitly selected same-site destination, with music enabled.
// No navigation delay, no mass download, and no change to saved preferences.
function musicTrackForURL(href,base){
 try{
  const u=new URL(href,base),scope=new URL("./",base);
  if(u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return null;
  const page=u.pathname.slice(scope.pathname.length),game=u.searchParams.get("game");
  const curated=n=>"audio/curated/"+n+".mp3";
  const tracks={"":curated("portal"),"index.html":curated("portal"),"games.html":curated("portal"),
   "bappai.html":curated("bappai"),"jirai.html":"audio/party/jirai.mp3","maxi.html":"audio/party/maxi.mp3",
   "2048.html":curated("2048"),"holdem.html":curated("holdem"),"salary.html":"bgm/home.mp3",
   "party-dice.html":curated(game==="sugoroku"?"sugoroku":"chinchiro"),
   "board.html":curated(game==="shogi"?"shogi-v2":game==="four"?"four":"reversi-v2")};
  return Object.prototype.hasOwnProperty.call(tracks,page)?tracks[page]:null;
 }catch{return null;}
}
function installMusicWarm(doc=root.document){
 if(!doc||!root.location?.href)return;
 let lastTrack=null,lastAt=0;
 const warm=e=>{
  if(doc.hidden||e.isTrusted===false||e.isPrimary===false||e.button>0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  try{
   const p=JSON.parse(root.localStorage.getItem("game-polish-common")||"null");
   const connection=root.navigator?.connection;
   if(p?.music===false||p?.musicVol===0||connection?.saveData||/^(?:slow-2g|2g)$/.test(connection?.effectiveType||""))return;
   const a=e.target?.closest?.("a[href]");if(!a||!a.href||a.hasAttribute?.("download"))return;
   const current=new URL(root.location.href),next=new URL(a.href,current);
   if(next.pathname===current.pathname&&next.search===current.search)return;
   const track=musicTrackForURL(next.href,current.href),worker=root.navigator?.serviceWorker?.controller;
   if(!track||!worker)return;
   const now=Date.now();if(track===lastTrack&&now-lastAt<3000)return;
   lastTrack=track;lastAt=now;worker.postMessage({type:"YUTO_WARM_MUSIC",track});
  }catch{}
 };
 for(const type of ["pointerdown","focusin","click"])doc.addEventListener(type,warm,{capture:true,passive:true});
}
function renderBgmRetry(state,doc){
 if(!doc?.documentElement)return;
 let b=doc.getElementById("yuto-bgm-retry");
 if(state!=="blocked"){if(b){b.hidden=true;b.style.display="none";}return;}
 if(!b){const header=doc.querySelector(".yuto-header, header, .apphead");if(!header||!doc.createElement)return;
  b=doc.createElement("button");b.type="button";b.id="yuto-bgm-retry";b.textContent="♪ BGMを再生";b.title="ブラウザの自動再生制限で待機中。通常操作でも再生します。";
  b.style.cssText="display:block;margin:4px 12px;padding:6px 12px;border:1px solid currentColor;border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:12px;cursor:pointer";
  header.insertAdjacentElement("afterend",b);
 }b.hidden=false;b.style.display="block";
}
// Status changes must never shift a control between pointerdown and click.
// Audio still begins on the earliest allowed gesture; only the banner layout waits.
function installBgmStatus(doc=root.document){
 let state,held=false,timer=null;
 const cancel=()=>{if(timer!==null)root.clearTimeout?.(timer);timer=null;};
 const apply=()=>{cancel();held=false;if(state!==undefined)renderBgmRetry(state,doc);};
 const later=delay=>{cancel();if(root.setTimeout)timer=root.setTimeout(apply,delay);else apply();};
 const trusted=e=>e.isTrusted!==false&&e.isPrimary!==false;
 const begin=e=>{if(!trusted(e)||e.button>0)return;cancel();held=true;};
 const end=e=>{if(trusted(e)&&held)later(400);}; // Includes touches whose click is delayed or absent.
 if(doc?.addEventListener&&root.setTimeout){
  doc.addEventListener("pointerdown",begin,{capture:true,passive:true});
  doc.addEventListener("pointerup",end,{capture:true,passive:true});
  doc.addEventListener("pointercancel",e=>{if(trusted(e)&&held)later(0);},{capture:true,passive:true});
  doc.addEventListener("click",e=>{if(trusted(e)&&held)later(0);},{capture:true,passive:true});
  doc.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" ")begin(e);},{capture:true});
  doc.addEventListener("keyup",e=>{if(e.key==="Enter"||e.key===" ")end(e);},{capture:true});
  root.addEventListener?.("blur",apply);root.addEventListener?.("pagehide",apply);
 }
 return next=>{state=next;doc?.documentElement?.setAttribute?.("data-yuto-bgm-state",state);if(!held)renderBgmRetry(state,doc);};
}
const api={create,paths:[...paths],cuePlan,musicTrackForURL,installMusicWarm};if(typeof module==="object"&&module.exports)module.exports=api;else{root.YutoBGMStatus=installBgmStatus();root.YutoAudio=create();installMusicWarm();const state=root.document?.documentElement?.getAttribute?.("data-yuto-bgm-state");if(state)root.YutoBGMStatus(state);}
})(typeof window!=="undefined"?window:globalThis);
