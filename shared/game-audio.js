/* Low-latency shared sample playback. Fetch/decode small cues ahead of a gesture;
 * keep BGM streaming, and never queue delayed effects or play in a hidden tab. */
(function(root){"use strict";
const names=["tap","tick","flip","hit","boom","drum","safe","special","lose","chip","roll","land","step","merge","slide","shogi","four"];
const path=n=>"audio/party/"+n+".mp3",paths=new Set([...names.map(path),"audio/se/league-clear.mp3","audio/se/league-start.mp3"]);
function create(doc=root.document){
 const C=root.AudioContext||root.webkitAudioContext,O=root.OfflineAudioContext||root.webkitOfflineAudioContext;
 if(!C||!doc)return null;
 const buffers=new Map(),pending=new Map(),voices=new Set(),last=new Map();let ctx=null,decoder=null,unlocked=false,resuming=null;
 function vol(){try{const p=JSON.parse(root.localStorage.getItem("game-polish-common")||"null");return Number.isFinite(p?.seVol)?Math.max(0,Math.min(1,p.seVol)):.8;}catch{return .8;}}
 function enabled(){
  if(doc.hidden||vol()<=0)return false;
  try{if(typeof root.YutoAudioEnabled==="function"&&!root.YutoAudioEnabled())return false;}catch{}
  const checkbox=doc.getElementById("board-se");if(checkbox&&!checkbox.checked)return false;
  for(const id of ["snd","sound","soundQuick"]){const e=doc.getElementById(id);if(e?.getAttribute("aria-pressed")==="false")return false;}
  return true;
 }
 function warm(p){
  if(!paths.has(p)||buffers.has(p)||pending.has(p)||!root.fetch)return;
  const task=Promise.resolve().then(()=>root.fetch(p,{cache:"force-cache"})).then(r=>{if(!r.ok)throw Error("audio");return r.arrayBuffer();}).then(bytes=>{
   const ac=decoder||ctx;if(!ac)throw Error("not unlocked");return ac.decodeAudioData(bytes);
  }).then(b=>buffers.set(p,b)).catch(()=>{}).finally(()=>pending.delete(p));pending.set(p,task);
 }
 function warmAll(){for(const p of paths)warm(p);}
 try{if(O){decoder=new O(1,1,32000);warmAll();}}catch{}
 function unlock(force=false){
  if(doc.hidden||!enabled())return false;
  try{
   if(!ctx)ctx=new C({latencyHint:"interactive"});
   unlocked=true;if(ctx.state!=="running"&&(!resuming||force)){const attempt=Promise.resolve(ctx.resume()).catch(()=>{});resuming=attempt;attempt.finally(()=>{if(resuming===attempt)resuming=null;});}
   if(!decoder)warmAll();return true;
  }catch{return false;}
 }
 function release(v,stop){if(!voices.delete(v))return;if(stop)try{v.source.stop();}catch{}try{v.source.disconnect();v.gain.disconnect();}catch{}}
 function stop(){for(const v of [...voices])release(v,true);last.clear();}
 function fallback(p){
  // A short transient, not a delayed full cue, if the very first sample is still decoding.
  const n=Math.max(1,Math.round(ctx.sampleRate*.045)),b=ctx.createBuffer(1,n,ctx.sampleRate),a=b.getChannelData(0);
  const frequency=p.endsWith("tap.mp3")?950:490;
  for(let i=0;i<n;i++){const t=i/ctx.sampleRate;a[i]=.65*Math.sin(2*Math.PI*(frequency*t-1300*t*t))*Math.exp(-95*t)*Math.min(1,t/.0015);}
  return b;
 }
 function play(p,gain=.6){
  p=p.replace(/^audio\/party\/\.\.\/se\//,"audio/se/");if(!paths.has(p))return false;
  if(!enabled())return true;
  if((!unlocked||ctx?.state!=="running")&&!unlock())return false;
  const now=root.performance?.now?.()??Date.now(),before=last.get(p);
  if(before!==undefined&&now-before<55)return true;
  last.set(p,now);warm(p);
  try{
   if(ctx.state==="closed")return false;
   // If resume is still pending, avoid piling up samples to play all at once.
   if(ctx.state!=="running"&&voices.size)return true;
   while(voices.size>=6)release(voices.values().next().value,true);
   const source=ctx.createBufferSource(),g=ctx.createGain();source.buffer=buffers.get(p)||fallback(p);
   g.gain.value=Math.max(0,Math.min(1,gain))*vol();source.connect(g);g.connect(ctx.destination);
   const v={source,gain:g};voices.add(v);source.onended=()=>release(v,false);source.start();return true;
  }catch{return false;}
 }
 // Mobile requires the release/click gesture; pointerdown alone does not grant
 // user activation on all touch browsers. Deduplicate the follow-up click.
 let lastButton=null,lastButtonAt=-Infinity,touchStart=null;
 function button(e){
  if(e.isTrusted===false||!enabled())return;
  const b=e.target?.closest?.("button, [role=button], input[type=button], input[type=submit], a[href], summary, select, input[type=checkbox], input[type=radio]");
  if(!b||b.disabled||b.getAttribute("aria-disabled")==="true"||b.closest("[inert]"))return;
  if(["snd","sound","soundQuick","sSound","board-se"].includes(b.id))return;
  const now=root.performance?.now?.()??Date.now();
  unlock(true);
  if(b===lastButton&&now-lastButtonAt<350&&e.type==="click")return;
  lastButton=b;lastButtonAt=now;play(path("tap"),.58);
 }
 doc.addEventListener("pointerdown",e=>{if(e.isTrusted===false||e.isPrimary===false||e.button>0)return;unlock(true);if(e.pointerType==="touch"||e.pointerType==="pen"){touchStart={x:e.clientX,y:e.clientY};return;}button(e);},{capture:true,passive:true});
 doc.addEventListener("pointerup",e=>{if(e.isTrusted===false||e.isPrimary===false)return;if(e.pointerType==="touch"||e.pointerType==="pen"){unlock(true);if(touchStart&&Math.hypot(e.clientX-touchStart.x,e.clientY-touchStart.y)<12)button(e);touchStart=null;}},{capture:true,passive:true});
 doc.addEventListener("pointercancel",()=>{touchStart=null;},{capture:true,passive:true});
 doc.addEventListener("keydown",e=>{if(e.isTrusted!==false)unlock(true);},{capture:true});
 doc.addEventListener("click",e=>{button(e);Promise.resolve().then(()=>{if(!enabled())stop();});},{capture:true});
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden){stop();try{Promise.resolve(ctx?.suspend?.()).catch(()=>{});}catch{}}else if(unlocked&&enabled())unlock();});
 root.addEventListener?.("pagehide",stop);root.addEventListener?.("storage",()=>{if(!enabled())stop();});
 doc.addEventListener("change",()=>{if(!enabled())stop();});
 return {play,warm,stop,unlock};
}
const api={create,paths:[...paths]};if(typeof module==="object"&&module.exports)module.exports=api;else root.YutoAudio=create();
})(typeof window!=="undefined"?window:globalThis);
