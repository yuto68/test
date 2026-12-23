/* Local navigation preferences: no account, no server. */
(function(root){"use strict";
const catalog={bappai:"party",jirai:"party",chinchiro:"party",sugoroku:"party",reversi:"board",shogi:"board",four:"board",maxi:"card",holdem:"card",salary:"growth",merge:"solo"};
const ids=Object.keys(catalog),filters=["games","favorites","recent","continue","party","board","card","growth","solo"],key="yuto-portal-preferences-v1";
function route(hash){const x=String(hash||"").replace(/^#/,"");if(["records","ranking","settings","backup"].includes(x))return {view:x==="backup"?"settings":x,filter:"games"};return {view:"games",filter:filters.includes(x)?x:"games"};}
function clean(p){const list=a=>Array.isArray(a)?[...new Set(a.filter(x=>ids.includes(x)))].slice(0,ids.length):[];return {favorites:list(p?.favorites),recent:list(p?.recent)};}
function toggle(p,id){p=clean(p);if(ids.includes(id))p.favorites=p.favorites.includes(id)?p.favorites.filter(x=>x!==id):[...p.favorites,id];return p;}
function visit(p,id){p=clean(p);if(ids.includes(id))p.recent=[id,...p.recent.filter(x=>x!==id)];return p;}
function list(filter,p,resumable=()=>false){p=clean(p);if(filter==="favorites")return p.favorites;if(filter==="recent")return p.recent;if(filter==="continue")return ids.filter(resumable);return ids.filter(id=>filter==="games"||catalog[id]===filter);}
function canResume(id,get,api=root){try{
 if(id==="salary"){const s=get("salary-save");return !!(s?.co&&s.roster?.length&&api.GameSave?.valid("salary-save",s));}
 if(id==="bappai"||id==="jirai"){const s=get(id+"-state");return !!(s&&!s.online&&api.GameSave?.valid(id+"-state",s)&&(id==="bappai"?!s.end&&["set","trap","pickwait","pick","allwait","open","result"].includes(s.phase):!s.end_&&["minewait","mine","startwait","play"].includes(s.phase)));}
 if(["chinchiro","sugoroku"].includes(id)){const s=get("yuto-party-dice-"+id+"-v1");return !!(s&&!s.finished&&(id!=="chinchiro"||api.PartyDice?.isChin(s))&&(api.PartyDice?.validLocal||api.PartyDice?.valid)?.(s,id));}
 if(id==="merge"){const s=get("yuto-number-merge-v1"),b=s?.board;if(!Array.isArray(b)||b.length!==16||!b.some(Boolean)||!b.every(x=>Number.isSafeInteger(x)&&x>=0&&(x===0||x>=2&&Number.isInteger(Math.log2(x)))))return false;return b.some((x,i)=>!x||(i%4!==3&&b[i+1]===x)||(i<12&&b[i+4]===x));}
 if(["reversi","shogi","four"].includes(id)){const s=get("yuto-board-"+id+"-v1");if(!s||!["cpu","local"].includes(s.mode)||!Array.isArray(s.log)||!s.log.length||s.log.length>1500||!Number.isSafeInteger(s.seed))return false;const r=api.BoardOnline?.replay(api.BoardRules.rules,id,s.seed,s.log);return !!r&&r.winner===null;}
 if(id==="holdem"){const s=get("yuto-holdem-table-v1");if(!s||!["cpu","local"].includes(s.mode)||!Array.isArray(s.history)||s.history.length>=3000||s.recorded||!Number.isSafeInteger(s.seed))return false;let r=api.HoldemTable.init(s.players,s.seed,s.dealer);for(const a of s.history){r=a.next?api.HoldemTable.next(r):api.HoldemTable.play(r,a.i,a.m);if(!r)return false;}return !r.matchOver;}
 return false;
 }catch{return false;}}
// Only request validators for games with saved data. 2048 needs no additional script.
const resumeModules=["GameSave","BoardRules","BoardOnline","HoldemTable","PartyDice"];
function resumeRequirements(get){
 const needs=[];
 if(["salary-save","bappai-state","jirai-state"].some(k=>!!get(k)))needs.push("GameSave");
 if(["reversi","shogi","four"].some(g=>!!get("yuto-board-"+g+"-v1")))needs.push("BoardRules","BoardOnline");
 if(get("yuto-holdem-table-v1"))needs.push("HoldemTable");
 if(["chinchiro","sugoroku"].some(g=>!!get("yuto-party-dice-"+g+"-v1")))needs.push("PartyDice");
 return needs;
}
// One in-flight request per dependency, retryable after a failed load. All files remain offline-precached.
const modules={GameSave:["shared/save-guard.js?v=2"],BoardRules:["shared/board-rules.js?v=7"],BoardOnline:["shared/board-online.js?v=10"],HoldemTable:["shared/holdem-table.js?v=4","BoardRules"],PartyTransfer:["shared/party-transfer.js"],PartyDice:["shared/party-dice.js?v=18"],AllGameTransfer:["shared/all-game-transfer.js?v=8","GameSave","BoardRules","BoardOnline","HoldemTable","PartyTransfer","PartyDice"]};
function createLoader(host=root,append=(url,ok,fail)=>{const tag=host.document.createElement("script");tag.src=url;tag.onload=ok;tag.onerror=()=>{tag.remove();fail(Error("読み込みに失敗しました。もう一度お試しください。"));};host.document.head.append(tag);}){const pending=new Map();function load(name){if(host[name])return Promise.resolve(host[name]);if(pending.has(name))return pending.get(name);const [url,...deps]=modules[name]||[];if(!url)return Promise.reject(Error("不明な機能"));const p=Promise.all(deps.map(load)).then(()=>new Promise((resolve,reject)=>append(url,()=>host[name]?resolve(host[name]):reject(Error("機能を読み込めませんでした")),reject))).finally(()=>pending.delete(name));pending.set(name,p);return p;}return {resumeReady:(needs=resumeModules)=>needs.every(n=>!!host[n]),resume:(needs=resumeModules)=>Promise.all(needs.map(load)),backup:()=>load("AllGameTransfer")};}
const api={catalog,ids,key,route,clean,toggle,visit,list,canResume,resumeRequirements,createLoader,modules};if(typeof module==="object"&&module.exports)module.exports=api;else root.PortalModel=api;
})(typeof window!=="undefined"?window:globalThis);

