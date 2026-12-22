/* Device-local background music for the launcher, dice games and 2048.
 * All tracks are shipped assets; no streaming service; opt-in autoplay is attempted on arrival.
 */
(function(root){"use strict";
const key="game-polish-common",defaults={music:false,musicVol:.35,seVol:.8,motion:true,vib:true};
function trackFor(path,search=""){const page=String(path||"").split("/").pop();const game=page==="party-dice.html"?(new URLSearchParams(search).get("game")==="sugoroku"?"sugoroku":"chinchiro"):page==="2048.html"?"2048":"portal";return "audio/curated/"+game+".mp3";}
function create(doc=root.document){
 const button=doc.getElementById("portal-bgm"),check=doc.getElementById("board-bgm"),setting=doc.getElementById("music");
 const path=trackFor(root.location.pathname,root.location.search);let audio=null,pending=false,hidden=false,failed=false;
 const read=()=>{try{const p=JSON.parse(root.localStorage.getItem(key)||"null");return {...defaults,...(p&&typeof p==="object"?p:{})};}catch{return {...defaults};}};
 let prefs=read();
 const pause=()=>{try{audio?.pause();}catch{}};
 function labels(){const on=prefs.music===true;if(button){button.textContent="♪ BGM "+(on?"ON":"OFF");button.setAttribute("aria-pressed",String(on));}if(check)check.checked=on;if(setting)setting.checked=on;}
 function sync(){labels();const vol=Number.isFinite(prefs.musicVol)?Math.max(0,Math.min(1,prefs.musicVol)):.35;if(hidden||doc.hidden||prefs.music!==true||vol===0){pause();return;}if(!root.Audio||failed)return;try{if(!audio){audio=new root.Audio(path);audio.loop=true;audio.preload="auto";audio.onerror=()=>{failed=true;pause();};}audio.volume=.5*vol;if(audio.paused&&!pending){pending=true;Promise.resolve(audio.play()).catch(()=>{}).finally(()=>{pending=false;if(hidden||doc.hidden||!prefs.music)pause();});}}catch{pending=false;}}
 function set(on){prefs={...read(),music:!!on};try{root.localStorage.setItem(key,JSON.stringify(prefs));}catch{}failed=false;sync();}
 const unlock=()=>{if(audio?.paused)pending=false;sync();};
 const refresh=()=>{prefs=read();sync();};
 if(button)button.onclick=()=>set(!prefs.music);
 if(check)check.onchange=()=>set(check.checked);
 doc.getElementById("settings")?.addEventListener("submit",refresh);
 doc.getElementById("clear-settings")?.addEventListener("click",refresh);
 for(const event of ["pointerdown","pointerup","touchend","click","keydown"])doc.addEventListener(event,unlock,{passive:true});
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden)pause();else refresh();});
 root.addEventListener("pagehide",()=>{hidden=true;pause();});root.addEventListener("pageshow",()=>{hidden=false;refresh();});root.addEventListener("storage",e=>{if(e.key===key||e.key===null)refresh();});root.addEventListener("online",()=>{failed=false;sync();});
 sync();return {sync,set};
}
const api={trackFor,create};if(typeof module==="object"&&module.exports)module.exports=api;else if(root.document)create();
})(typeof window!=="undefined"?window:globalThis);
