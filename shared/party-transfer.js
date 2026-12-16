/* Device-local portable profile & party records, deliberately excludes room IDs,
   friend IDs, active matches, salary saves, and any executable content. */
(function(root){
"use strict";
const IDS=["bappai","jirai","maxi"],KEY="game-polish-common";
const key=(g,s)=>"game-polish-"+g+(s?"-"+s:"");
const read=(k,d)=>{try{return JSON.parse(root.localStorage.getItem(k))??d;}catch{return d;}};
const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
const whole=(x,max=10000000)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const str=(x,n)=>typeof x==="string"&&x.length<=n;
function preferences(x){if(!obj(x)||!["music","motion","vib"].every(k=>typeof x[k]==="boolean")||!["musicVol","seVol"].every(k=>typeof x[k]==="number"&&Number.isFinite(x[k])&&x[k]>=0&&x[k]<=1))throw Error("音声設定の形式を確認してください。");return {music:x.music,motion:x.motion,vib:x.vib,musicVol:x.musicVol,seVol:x.seVol};}
function validate(data){
 if(!obj(data)||data.format!=="yuto-party-backup"||data.version!==1||!str(data.name,10)||!obj(data.games))throw Error("対応していないバックアップ形式です。");
 const out={format:data.format,version:1,name:data.name,common:data.common===null?null:preferences(data.common),games:{}};
 for(const g of IDS){const v=data.games[g];if(!obj(v)||!obj(v.totals)||!Array.isArray(v.history)||v.history.length>60||!Array.isArray(v.seen)||v.seen.length>500)throw Error("戦績データの形式が不正です。");
  const t={};for(const k of ["played","online","local","cpu","wins","special"]){if(!whole(v.totals[k]))throw Error("戦績の数値が不正です。");t[k]=v.totals[k];}
  if(t.played!==t.online+t.local+t.cpu||t.wins>t.online+t.cpu||t.special>t.played||t.played<v.history.length)throw Error("戦績の合計が一致しません。");
  const ids=new Set(),hist=v.history.map(r=>{if(!obj(r)||!str(r.id,160)||!r.id||ids.has(r.id)||!whole(r.at,8640000000000000)||!["online","local","cpu"].includes(r.mode)||!str(r.result,90)||!str(r.detail,100)||typeof r.win!=="boolean"||typeof r.special!=="boolean")throw Error("対戦履歴が不正です。");ids.add(r.id);
   const replay=r.replay??[],cards=r.cards??[];if(!Array.isArray(replay)||replay.length>200||!replay.every(x=>str(x,240))||!Array.isArray(cards)||cards.length>10||!cards.every(x=>obj(x)&&str(x.name,40)&&typeof x.win==="boolean"))throw Error("リプレイの形式が不正です。");
   return {id:r.id,at:r.at,mode:r.mode,result:r.result,detail:r.detail,win:r.win,special:r.special,replay:[...replay],cards:cards.map(c=>({name:c.name,win:c.win}))};});
  if(!v.seen.every(x=>str(x,160)&&x.length))throw Error("対戦IDが不正です。");out.games[g]={totals:t,history:hist,seen:[...new Set([...hist.map(r=>r.id),...v.seen])].slice(0,500),prefs:v.prefs===null?null:preferences(v.prefs)};
 }
 return out;
}
function snapshot(){const games={};for(const g of IDS){const base={played:0,online:0,local:0,cpu:0,wins:0,special:0};games[g]={totals:{...base,...read(key(g,"totals"),{})},history:read(key(g,"history"),[]),seen:read(key(g,"seen"),[]),prefs:read(key(g,""),null)};}return validate({format:"yuto-party-backup",version:1,name:read("fr-name",""),common:read(KEY,null),games});}
function restore(raw){const d=validate(raw),changes=new Map([["fr-name",d.name],[KEY,d.common]]);for(const g of IDS){const v=d.games[g];for(const k of ["history","totals","seen"])changes.set(key(g,k),v[k]);changes.set(key(g,""),v.prefs);}
 const before=new Map();try{for(const k of changes.keys())before.set(k,root.localStorage.getItem(k));for(const [k,v] of changes){if(v===null)root.localStorage.removeItem(k);else root.localStorage.setItem(k,JSON.stringify(v));}}catch(e){for(const [k,v]of before){try{if(v===null)root.localStorage.removeItem(k);else root.localStorage.setItem(k,v);}catch{}}throw Error("端末に保存できませんでした。空き容量やブラウザ設定を確認してください。");}return d;}
root.PartyTransfer={validate,snapshot,restore};
})(typeof window!=="undefined"?window:globalThis);
