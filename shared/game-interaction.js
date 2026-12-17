/* UI-only action acknowledgement gate and focus helpers. No network or persistence. */
(function(root){
"use strict";
function createGate({timeout=3500,changed=()=>{},schedule=(f,t)=>setTimeout(f,t),cancel=t=>clearTimeout(t)}={}){
 let entry=null,timer=null;
 function clear(){if(timer!==null)cancel(timer);timer=null;entry=null;}
 function current(key){if(entry&&entry.key!==key)clear();return entry;}
 function submit(key,value,send){
   if(current(key))return false;
   if(!send())return false;
   const e={key,value};entry=e;
   timer=schedule(()=>{if(entry!==e)return;entry=null;timer=null;changed();},timeout);
   return true;
 }
 return {current,submit,clear};
}
const attrs=["id","data-id","data-k","data-s","data-a"];
function captureFocus(container){
 const a=container?.ownerDocument?.activeElement;if(!a||!container.contains(a)||a.tagName!=="BUTTON")return null;
 const key=attrs.find(k=>a.getAttribute(k));return key?{key,value:a.getAttribute(key),old:a}:null;
}
function restoreFocus(container,snapshot){
 if(!snapshot||!container||snapshot.old.isConnected)return false;
 const a=container.ownerDocument.activeElement;
 if(a&&a!==container.ownerDocument.body&&a!==snapshot.old)return false;
 const el=Array.from(container.querySelectorAll("button")).find(b=>b.getAttribute(snapshot.key)===snapshot.value&&!b.disabled&&b.getAttribute("aria-disabled")!=="true"&&!b.closest("[hidden]"));
 if(!el)return false;try{el.focus({preventScroll:true});return true;}catch{return false;}
}
function text(el,value){if(el&&el.textContent!==value)el.textContent=value;}
// For render-owned containers: identical markup keeps DOM, focus and scroll intact.
const markup=new WeakMap();
function html(el,value){if(!el||markup.get(el)===value)return false;el.innerHTML=value;markup.set(el,value);return true;}
function delay(normal,reduced,motion){return motion===false||root.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches?reduced:normal;}
function toggleLimited(list,value,limit){const i=list.indexOf(value);if(i>=0){list.splice(i,1);return true;}if(list.length>=limit)return false;list.push(value);return true;}
// Reset optional panels only for a different match, not after a routine render.
function battleDetails(container,match,ended,count){
 if(!container)return;
 const score=container.querySelector("#scoreDetails"),history=container.querySelector("#battleHistory"),key=String(match??"");
 if(container.dataset.scoreMatch!==key){container.dataset.scoreMatch=key;if(score)score.open=count<=4;if(history)history.open=false;}
 if(score){const label=score.querySelector("summary");if(label){const base=label.dataset.baseLabel||(label.dataset.baseLabel=label.textContent);text(label,base+"（"+count+"人）");}}
 if(ended&&container.dataset.endedMatch!==key){container.dataset.endedMatch=key;if(score)score.open=true;}
}
// Change only the scrollable board's offset, never the page scroll position.
function revealInScroll(container,target){
 if(!container||!target)return false;const a=container.getBoundingClientRect(),b=target.getBoundingClientRect();
 if(b.top<a.top){container.scrollTop+=b.top-a.top-8;return true;}
 if(b.bottom>a.bottom){container.scrollTop+=b.bottom-a.bottom+8;return true;}
 return false;
}
root.GameInteraction={createGate,captureFocus,restoreFocus,text,delay,toggleLimited,battleDetails,revealInScroll,html};
})(typeof window!=="undefined"?window:globalThis);
