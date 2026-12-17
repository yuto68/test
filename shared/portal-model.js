/* Local navigation preferences: no account, no server. */
(function(root){"use strict";
const catalog={bappai:"party",jirai:"party",reversi:"board",shogi:"board",four:"board",maxi:"card",holdem:"card",salary:"growth",merge:"solo"};
const ids=Object.keys(catalog),filters=["games","favorites","recent","continue","party","board","card","growth","solo"],key="yuto-portal-preferences-v1";
function route(hash){const x=String(hash||"").replace(/^#/,"");if(["records","ranking","settings","backup"].includes(x))return {view:x==="backup"?"settings":x,filter:"games"};return {view:"games",filter:filters.includes(x)?x:"games"};}
function clean(p){const list=a=>Array.isArray(a)?[...new Set(a.filter(x=>ids.includes(x)))].slice(0,ids.length):[];return {favorites:list(p?.favorites),recent:list(p?.recent)};}
function toggle(p,id){p=clean(p);if(ids.includes(id))p.favorites=p.favorites.includes(id)?p.favorites.filter(x=>x!==id):[...p.favorites,id];return p;}
function visit(p,id){p=clean(p);if(ids.includes(id))p.recent=[id,...p.recent.filter(x=>x!==id)];return p;}
function list(filter,p,resumable=()=>false){p=clean(p);if(filter==="favorites")return p.favorites;if(filter==="recent")return p.recent;if(filter==="continue")return ids.filter(resumable);return ids.filter(id=>filter==="games"||catalog[id]===filter);}
function canResume(id,get,api=root){try{
 if(id==="salary"){const s=get("salary-save");return !!(s?.co&&s.roster?.length&&api.GameSave?.valid("salary-save",s));}
 if(id==="bappai"||id==="jirai"){const s=get(id+"-state");return !!(s&&!s.online&&api.GameSave?.valid(id+"-state",s)&&(id==="bappai"?!s.end&&["set","trap","pickwait","pick","allwait","open","result"].includes(s.phase):!s.end_&&["minewait","mine","startwait","play"].includes(s.phase)));}
 if(id==="merge"){const s=get("yuto-number-merge-v1"),b=s?.board;if(!Array.isArray(b)||b.length!==16||!b.some(Boolean)||!b.every(x=>Number.isSafeInteger(x)&&x>=0&&(x===0||x>=2&&Number.isInteger(Math.log2(x)))))return false;return b.some((x,i)=>!x||(i%4!==3&&b[i+1]===x)||(i<12&&b[i+4]===x));}
 if(["reversi","shogi","four"].includes(id)){const s=get("yuto-board-"+id+"-v1");if(!s||!["cpu","local"].includes(s.mode)||!Array.isArray(s.log)||!s.log.length||s.log.length>1500||!Number.isSafeInteger(s.seed))return false;const r=api.BoardOnline?.replay(api.BoardRules.rules,id,s.seed,s.log);return !!r&&r.winner===null;}
 if(id==="holdem"){const s=get("yuto-holdem-table-v1");if(!s||!["cpu","local"].includes(s.mode)||!Array.isArray(s.history)||s.history.length>=3000||s.recorded||!Number.isSafeInteger(s.seed))return false;let r=api.HoldemTable.init(s.players,s.seed,s.dealer);for(const a of s.history){r=a.next?api.HoldemTable.next(r):api.HoldemTable.play(r,a.i,a.m);if(!r)return false;}return !r.matchOver;}
 return false;
 }catch{return false;}}
const api={catalog,ids,key,route,clean,toggle,visit,list,canResume};if(typeof module==="object"&&module.exports)module.exports=api;else root.PortalModel=api;
})(typeof window!=="undefined"?window:globalThis);
