/* Local-only previous valid save. Never restore an intentionally deleted save. */
(function(root){
"use strict";
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const numeric=v=>typeof v==="number"&&Number.isFinite(v);
const safe=(v,depth=0)=>{if(!v||typeof v!=="object")return true;if(depth>80)return false;return Object.keys(v).every(k=>!["__proto__","constructor","prototype"].includes(k)&&safe(v[k],depth+1));};
const previous=k=>"yuto-save-prev:"+k;
const notices=new Set();
function notice(message){
 if(notices.has(message))return;notices.add(message);
 const show=()=>{const d=root.document;if(!d?.body)return;const e=d.createElement("div"),b=d.createElement("button");
 e.setAttribute("role","status");e.style.cssText="position:fixed;bottom:12px;left:12px;right:12px;max-width:540px;margin:auto;padding:12px;background:#25242b;color:#fff;border:1px solid #ccc;border-radius:10px;z-index:100000;box-shadow:0 4px 24px #0008;font:14px sans-serif";
 e.textContent=message+" ";b.textContent="閉じる";b.onclick=()=>e.remove();e.appendChild(b);d.body.appendChild(e);};
 if(root.document?.body)show();else root.document?.addEventListener("DOMContentLoaded",show,{once:true});
}
function valid(k,v){
 if(!safe(v))return false;
 if(k==="salary-save")return obj(v)&&Array.isArray(v.roster)&&v.roster.every(c=>obj(c)&&typeof c.id==="string"&&obj(c.st)&&obj(c.cap)&&(c.traits==null||Array.isArray(c.traits)))&&(v.money==null||numeric(v.money))&&(v.co==null||obj(v.co));
 if(k==="bappai-state")return v===null||obj(v)&&v.v===8&&Array.isArray(v.players)&&v.players.length>=2&&v.players.every(p=>obj(p)&&typeof p.n==="string"&&numeric(p.pt)&&numeric(p.x)&&Array.isArray(p.used))&&Array.isArray(v.log)&&Array.isArray(v.tags)&&Array.isArray(v.traps)&&Array.isArray(v.choosers)&&obj(v.picks)&&typeof v.phase==="string";
 if(k==="jirai-state")return v===null||obj(v)&&v.v===1&&Array.isArray(v.players)&&v.players.length>=2&&v.players.every(p=>obj(p)&&typeof p.n==="string"&&Array.isArray(p.mines)&&numeric(p.dobon))&&Array.isArray(v.log)&&Array.isArray(v.order)&&Array.isArray(v.sel)&&obj(v.saidBy)&&obj(v.revealed)&&numeric(v.end)&&typeof v.phase==="string";
 if(k==="bappai-conf"||k==="jirai-conf")return obj(v)&&(v.names===undefined||Array.isArray(v.names)&&v.names.length>=2&&v.names.every(n=>typeof n==="string"));
 if(k==="maxi-stats-v2")return obj(v)&&["cpu","pvp","fx","titles","draftCpu","draftPvp","online","match"].every(p=>v[p]===undefined||obj(v[p]))&&["streak","evenHard","draftHard","studyTurns"].every(p=>v[p]===undefined||numeric(v[p]));
 return obj(v);
}
function parse(k,s){try{const v=JSON.parse(s);return {ok:valid(k,v),v};}catch{return {ok:false};}}
function read(k,fallback){
 try{const s=root.localStorage.getItem(k);if(s==null)return fallback;const p=parse(k,s);if(p.ok)return p.v;
 const old=root.localStorage.getItem(previous(k));if(old!=null){const q=parse(k,old);if(q.ok){notice("セーブデータを読み込めなかったため、直前の正常なデータを復元しました。");return q.v;}}
 notice("セーブデータを読み込めませんでした。バックアップがないため初期状態を表示します。");return fallback;
 }catch{notice("端末の保存領域を利用できません。ブラウザの設定を確認してください。");return fallback;}
}
function write(k,v,replace=false){
 try{const s=JSON.stringify(v);if(!parse(k,s).ok)throw Error("invalid save");
 const storage=root.localStorage,old=storage.getItem(k),prior=old==null?{ok:false}:parse(k,old);
 if(k.endsWith("-state")&&v&&prior.ok&&prior.v?.uid&&prior.v.uid!==v.uid)replace=true;
 if(old===s&&!replace&&v!==null)return true;
 const prev=previous(k),backup=storage.getItem(prev);
 const restoreBackup=()=>{try{if(storage.getItem(prev)!==backup){if(backup===null)storage.removeItem(prev);else storage.setItem(prev,backup);}}catch{/* primary remains untouched */}};
 if(!replace&&v!==null&&prior.ok&&prior.v!==null){try{storage.setItem(prev,old);}catch{/* prioritize current save */}}
 try{storage.setItem(k,s);}catch(e){
  // Never discard the only valid copy if the primary itself is corrupted.
  if(!prior.ok){restoreBackup();throw e;}
  try{storage.removeItem(prev);storage.setItem(k,s);}catch(retry){restoreBackup();throw retry;}
 }
 if(replace||v===null)try{storage.removeItem(prev);}catch{/* primary has already been committed */}
 return true;
 }catch{notice("セーブできませんでした。空き容量やブラウザの設定を確認してください。");return false;}
}
root.GameSave={read,write,replace:(k,v)=>write(k,v,true),valid};
})(typeof window!=="undefined"?window:globalThis);
