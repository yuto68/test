(function(root){"use strict";
const GAMES={salary:"サラリーファイト",bappai:"罰杯ナンバー",jirai:"地雷カウント",maxi:"マキシ殺し",reversi:"リバーシ",shogi:"5五将棋",four:"コネクトフォー",holdem:"ポーカー",chinchiro:"チンチロ",sugoroku:"飲み会すごろく"};
const count=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,1e9):0;
function rankings(list,filter="all",mine="",order="loss",resolve=(f)=>f.rec){
 if(!Array.isArray(list))return [];
 const games=filter==="all"?Object.keys(GAMES):Object.hasOwn(GAMES,filter)?[filter]:[];const seen=new Set();
 return list.flatMap(f=>{
 if(!f||typeof f.f!=="string"||!/^[A-Z0-9]{6}$/.test(f.f)||f.f===mine||seen.has(f.f))return [];
 seen.add(f.f);const rec=resolve(f);let w=0,l=0,d=0;for(const g of games){const r=rec?.[g];w+=count(r?.w);l+=count(r?.l);d+=count(r?.d);}
 return [{code:f.f,name:typeof f.n==="string"&&f.n.trim()?f.n.slice(0,10):"フレンド",w,l,d,n:w+l+d,rate:w+l+d?l/(w+l+d):null}];
 }).sort((a,b)=>Number(b.n>0)-Number(a.n>0)||(order==="wins"?b.w-a.w:order==="rate"?((b.n?b.w/b.n:-1)-(a.n?a.w/a.n:-1)):order==="matches"?b.n-a.n:b.l-a.l)||(order==="loss"?(b.rate??-1)-(a.rate??-1):0)||b.n-a.n||a.code.localeCompare(b.code));
}
if(typeof module==="object"&&module.exports)module.exports={rankings};if(!root.document)return;
const $=id=>document.getElementById(id),filter=$("friend-ranking-filter"),body=$("friend-ranking-body"),empty=$("friend-ranking-empty");if(!filter||!body)return;
function refresh(){if($("ranking")?.hidden)return;let list=[],mine="";try{list=JSON.parse(localStorage.getItem("fr-list")||"[]");mine=JSON.parse(localStorage.getItem("fr-id")||'""');}catch{}
 const order=$("friend-ranking-order")?.value||"loss",resolve=root.FriendCenter?.recordResolver(),rows=rankings(list,filter.value,mine,order,f=>resolve?resolve(f.f,f.rec):f.rec);const streaks=root.PlayerRecords?.friendStreaks(filter.value);body.replaceChildren();let rank=0,last=-1,played=0;
 for(const r of rows){const tr=document.createElement("tr");if(r.n){played++;const metric=order==="wins"?r.w:order==="rate"?r.w/r.n:order==="matches"?r.n:r.l;if(metric!==last){rank=played;last=metric;}}const vals=[r.n?rank:"—",r.name,r.n,r.w,r.l,r.d,r.n?(100*r.w/r.n).toFixed(0)+"%":"—",...(()=>{const s=streaks?.get(r.code);return s?.recorded?[s.streak,s.best]:["—","—"];})()];for(let i=0;i<vals.length;i++){const cell=document.createElement(i===1?"th":"td");if(i===1)cell.scope="row";cell.textContent=vals[i];tr.append(cell);}body.append(tr);}
 empty.hidden=rows.some(r=>r.n>0);empty.textContent=rows.length?"この条件での対戦記録はまだありません。":"フレンドを登録すると表示されます。";$("friend-ranking-table").hidden=!rows.length;
}
filter.addEventListener("change",refresh);$("friend-ranking-order")?.addEventListener("change",refresh);root.addEventListener("pageshow",refresh);root.addEventListener("yuto-portal-view",refresh);root.addEventListener("yuto-friends-changed",refresh);root.addEventListener("storage",e=>{if(e.key===null||e.key==="fr-list"||e.key==="fr-id"||e.key==="yuto-friend-archive-v1"||e.key==="yuto-player-journal-v1"||e.key?.startsWith("yuto-online-"))refresh();});refresh();
})(typeof window!=="undefined"?window:globalThis);

