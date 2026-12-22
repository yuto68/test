(function(root){"use strict";
const files={move:"tap",chip:"chip",shogi:"shogi",four:"four",flip:"flip",check:"tick",reveal:"flip",win:"special",lose:"lose",draw:"safe"};
function cueFor(old,next){
 if(!old||old.key!==next.key||next.seq<=old.seq)return null;
 if(next.outcome)return next.outcome;
 if(next.reveal)return "reveal";
 if(next.check)return "check";
 return next.move||"move";
}
function musicPath(loc=root.location){const page=String(loc?.pathname||"").split("/").pop(),game=loc?.search?new URLSearchParams(loc.search).get("game"):null;return "audio/curated/"+(page==="holdem.html"?"holdem":game==="shogi"?"shogi-v2":game==="four"?"four":"reversi-v2")+".mp3";}
function create(doc=root.document){
 let prefs={enabled:true,music:true},old=null,effect=null,music=null,unlocked=false,musicPending=false,musicToken=0;
 const report=state=>{doc.documentElement?.setAttribute?.("data-yuto-bgm-state",state);root.YutoBGMStatus?.(state);};
 const key="yuto-board-sound-v1";
 try{const p=JSON.parse(root.localStorage.getItem(key)||"null");if(p)prefs={enabled:p.enabled!==false,music:p.music!==false};}catch{}
 let common=null;try{common=JSON.parse(root.localStorage.getItem("game-polish-common")||"null");}catch{}
 if(common)prefs.music=common.music!==false;const vol=(k,d)=>Number.isFinite(common?.[k])?Math.max(0,Math.min(1,common[k])):d;
 if(common?.motion===false)doc.documentElement?.classList.add("gp-reduce");
 const se=doc.getElementById("board-se"),bgm=doc.getElementById("board-bgm");
 function pause(a){try{a?.pause();}catch{}}
 function play(a,onFailure=()=>{}){try{Promise.resolve(a.play()).catch(onFailure);}catch{onFailure();}}
 function releaseEffect(a=effect){if(!a||a!==effect)return;effect=null;a.onended=a.onerror=null;pause(a);try{a.removeAttribute?.("src");a.load?.();}catch{}}
 function stopMusic(){musicToken++;musicPending=false;pause(music);report(!prefs.music?"off":"paused");}
 function stop(){releaseEffect();stopMusic();}
 function syncMusic(force=false){if(!prefs.music||doc.hidden||vol("musicVol",.35)<=0){stopMusic();return;}try{if(!music){music=new root.Audio(musicPath());music.loop=true;music.preload="auto";music.onerror=()=>report("error");}music.volume=.46*vol("musicVol",.35);if(music.paused&&(!musicPending||force)){musicPending=true;const t=++musicToken;report("loading");Promise.resolve(music.play()).then(()=>{if(t!==musicToken)return;musicPending=false;if(!prefs.music||doc.hidden)stopMusic();else report("playing");},e=>{if(t!==musicToken)return;musicPending=false;report(e?.name==="NotAllowedError"?"blocked":e?.name==="AbortError"?"paused":"error");});}}catch{musicPending=false;report("error");}}
 function unlock(e){if(e?.isTrusted===false)return;unlocked=true;syncMusic(["pointerup","touchend","click","keydown"].includes(e?.type));}
 function save(){try{root.localStorage.setItem(key,JSON.stringify(prefs));}catch{}}
 function sound(cue){if(!unlocked||!prefs.enabled||doc.hidden||!files[cue]||vol("seVol",.8)<=0)return;if(root.YutoAudio?.play("audio/party/"+files[cue]+".mp3",.69))return;try{releaseEffect();const a=effect=new root.Audio("audio/party/"+files[cue]+".mp3");a.volume=.69*vol("seVol",.8);const done=()=>releaseEffect(a);a.onended=a.onerror=done;play(a,done);}catch{}}
 if(se){se.checked=prefs.enabled;se.onchange=()=>{prefs.enabled=se.checked;save();if(!prefs.enabled){releaseEffect();}else{unlock();sound("move");}};}
 if(bgm){bgm.checked=prefs.music;bgm.onchange=()=>{prefs.music=bgm.checked;common={musicVol:.35,seVol:.8,motion:true,vib:true,...(common||{}),music:prefs.music};try{root.localStorage.setItem("game-polish-common",JSON.stringify(common));}catch{}save();unlock();};}
 for(const event of ["pointerdown","pointerup","touchend","click","keydown"])doc.addEventListener(event,unlock,true);
 function refreshMusic(){try{const p=JSON.parse(root.localStorage.getItem("game-polish-common")||"null");if(p){common=p;prefs.music=p.music!==false;if(bgm)bgm.checked=prefs.music;}}catch{}syncMusic();}
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden)stop();else refreshMusic();});
 root.addEventListener?.("pagehide",stop);
 root.addEventListener?.("pageshow",refreshMusic);
 syncMusic();
 return {observe(next,target){const cue=cueFor(old,next);if(!old||old.key!==next.key||next.seq>=old.seq)old={...next};if(!cue)return; sound(cue);if(!doc.hidden&&common?.vib!==false)try{root.navigator?.vibrate?.(next.outcome?[25,40,25]:15);}catch{}if(target&&next.outcome&&common?.motion!==false){target.classList.remove("board-fx-win","board-fx-lose","board-fx-draw");target.classList.add("board-fx-"+next.outcome);}},reset(){old=null;releaseEffect();}};
}
const api={create,cueFor,musicPath};if(typeof module!=="undefined")module.exports=api;else root.BoardSound=api;
})(typeof window!=="undefined"?window:globalThis);
