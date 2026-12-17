(function(root){"use strict";
const files={move:"tap",flip:"flip",check:"tick",reveal:"flip",win:"special",lose:"lose",draw:"safe"};
function cueFor(old,next){
 if(!old||old.key!==next.key||next.seq<=old.seq)return null;
 if(next.outcome)return next.outcome;
 if(next.reveal)return "reveal";
 if(next.check)return "check";
 return next.move||"move";
}
function create(doc=root.document){
 let prefs={enabled:true,music:false},old=null,effect=null,music=null,unlocked=false;
 const key="yuto-board-sound-v1";
 try{const p=JSON.parse(root.localStorage.getItem(key)||"null");if(p)prefs={enabled:p.enabled!==false,music:p.music===true};}catch{}
 const se=doc.getElementById("board-se"),bgm=doc.getElementById("board-bgm");
 function pause(a){try{a?.pause();}catch{}}
 function play(a){try{Promise.resolve(a.play()).catch(()=>{});}catch{}}
 function stop(){pause(effect);effect=null;pause(music);}
 function syncMusic(){if(!unlocked||!prefs.music||doc.hidden){pause(music);return;}try{if(!music){music=new root.Audio("audio/party/maxi.mp3");music.loop=true;music.volume=.16;}if(music.paused)play(music);}catch{}}
 function unlock(){unlocked=true;syncMusic();}
 function save(){try{root.localStorage.setItem(key,JSON.stringify(prefs));}catch{}}
 function sound(cue){if(!unlocked||!prefs.enabled||doc.hidden||!files[cue])return;try{pause(effect);effect=new root.Audio("audio/party/"+files[cue]+".mp3");effect.volume=.55;play(effect);}catch{}}
 if(se){se.checked=prefs.enabled;se.onchange=()=>{prefs.enabled=se.checked;save();if(!prefs.enabled){pause(effect);effect=null;}else{unlock();sound("move");}};}
 if(bgm){bgm.checked=prefs.music;bgm.onchange=()=>{prefs.music=bgm.checked;save();unlock();};}
 doc.addEventListener("pointerdown",unlock,true);
 doc.addEventListener("keydown",unlock,true);
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden)stop();else syncMusic();});
 root.addEventListener?.("pagehide",stop);
 return {observe(next,target){const cue=cueFor(old,next);if(!old||old.key!==next.key||next.seq>=old.seq)old={...next};if(!cue)return; sound(cue);if(target&&next.outcome){target.classList.remove("board-fx-win","board-fx-lose","board-fx-draw");target.classList.add("board-fx-"+next.outcome);}},reset(){old=null;pause(effect);effect=null;}};
}
const api={create,cueFor};if(typeof module!=="undefined")module.exports=api;else root.BoardSound=api;
})(typeof window!=="undefined"?window:globalThis);
