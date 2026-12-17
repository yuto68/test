(function(root){"use strict";
const R=root.BoardRules,$=id=>document.getElementById(id),kind=new URLSearchParams(location.search).get("game");
const configs={reversi:{title:"リバーシ",cols:8,desc:"相手の石を自分の石で挟むと裏返ります。打てない場合は自動パス。両者とも打てなくなった時点で石が多い方の勝ちです。",labels:["黒","白"]},four:{title:"コネクトフォー",cols:7,desc:"列を選ぶと一番下の空きマスに駒が落ちます。縦・横・斜めに自分の色を先に4つ並べると勝ちです。",labels:["オレンジ","黄"]},shogi:{title:"5五将棋",cols:5,desc:"駒を選んで移動先をタップ。取った駒は持ち駒として打てます。成り、二歩、打ち歩詰め、王手放置を判定し、詰みで勝利。千日手は先手負け、連続王手の千日手は王手側の負けです。",labels:["先手","後手"]}};
const game=Object.hasOwn(configs,kind)?kind:"reversi",c=configs[game],rule=R.rules[game],key="yuto-board-"+game+"-v1",board=$("board");
let mode="cpu",state=rule.init(),log=[],sel=null,choice=null,timer=null,epoch=0,thinking=false,stats={played:0,wins:0,draws:0},saved=true;
function load(){try{const data=JSON.parse(localStorage.getItem(key)||"null");if(!data||!["cpu","local"].includes(data.mode)||!Array.isArray(data.log)||data.log.length>1500)return;let restored=rule.init();for(const move of data.log){const n=rule.play(restored,move);if(!n)return;restored=n;}mode=data.mode;state=restored;log=data.log;for(const k of Object.keys(stats))if(Number.isSafeInteger(data.stats?.[k])&&data.stats[k]>=0)stats[k]=data.stats[k];}catch{}}
function save(){try{localStorage.setItem(key,JSON.stringify({mode,log,stats}));saved=true;}catch{saved=false;}}
load();document.title=c.title+" | YUTO GAMES";$("title").textContent=c.title;$("rules").textContent=c.desc;
board.style.setProperty("--cols",c.cols);board.classList.add(game);
const cells=state.board.map((_,i)=>{const b=document.createElement("button");b.type="button";b.className="cell";b.addEventListener("click",()=>tap(i));board.append(b);return b;});
const columns=Array.from({length:7},(_,i)=>{const b=document.createElement("button");b.type="button";b.textContent="↓";b.setAttribute("aria-label",(i+1)+"列目に落とす");b.onclick=()=>commit(i);$("column-controls").append(b);return b;});$("column-controls").hidden=game!=="four";
const label=p=>c.labels[p===1?0:1]+(mode==="cpu"?(p===1?"（あなた）":"（CPU）"):"");
const human=()=>state.winner===null&&!thinking&&!choice&&(mode==="local"||state.turn===1);
function hand(p,id,moves){const box=$(id);box.hidden=game!=="shogi";if(game!=="shogi")return;box.replaceChildren();const title=document.createElement("b");title.textContent=label(p)+" 持ち駒";box.append(title);const list=state.hands[p===1?"a":"b"];if(!list.length){const t=document.createElement("span");t.textContent="なし";box.append(t);}for(const typ of new Set(list)){const b=document.createElement("button");b.type="button";b.textContent=R.names[typ]+" ×"+list.filter(t=>t===typ).length;b.disabled=!human()||state.turn!==p||!moves.some(m=>m.drop===typ);b.classList.toggle("selected",sel?.drop===typ&&state.turn===p);b.onclick=()=>{sel=sel?.drop===typ?null:{drop:typ};render();};box.append(b);}}
function render(){const moves=state.winner===null?rule.moves(state):[],h=human();
 for(const p of [1,-1]){const id=p===1?"a":"b";$("name-"+id).textContent=label(p);$("side-"+id).classList.toggle("active",state.winner===null&&state.turn===p);$("score-"+id).textContent=game==="shogi"?(state.turn===p?"手番":""):String(state.board.filter(x=>x===p).length);}
 $("cpu").setAttribute("aria-pressed",String(mode==="cpu"));$("local").setAttribute("aria-pressed",String(mode==="local"));
 const win=state.winner;let message=win!==null?(win===0?"引き分け":label(win)+"の勝ち"+(state.reason?" · "+state.reason:"")):thinking?"CPUが考え中…":label(state.turn)+"の手番"+(game==="shogi"&&R.checked(state.board,state.turn)?" · 王手！":state.pass?" · 相手はパス":"");$("status").textContent=message;
 cells.forEach((b,i)=>{const x=state.board[i];b.replaceChildren();let legal=false;
 if(game==="reversi")legal=h&&moves.includes(i);if(game==="four")legal=h&&moves.includes(i%7)&&!x;
 if(game==="shogi"){legal=h&&!!sel&&moves.some(m=>m.to===i&&(sel.drop?m.drop===sel.drop:m.from===sel.from));b.classList.toggle("selected",sel?.from===i);}
 b.classList.toggle("legal",legal&&game!=="four");b.disabled=!h||(game==="reversi"&&!legal)||(game==="four"&&!moves.includes(i%7));b.setAttribute("aria-label",(Math.floor(i/c.cols)+1)+"行 "+(i%c.cols+1)+"列 "+(x?(game==="shogi"?label(x.p)+" "+R.names[x.t]:label(x)):"空")+(legal?" 移動可能":""));
 if(x){const d=document.createElement("span");d.className=game==="shogi"?"piece"+(x.p===-1?" opponent":"")+(["T","N","H","D"].includes(x.t)?" promoted":""):"disc"+(x===-1?" white":"");if(game==="shogi")d.textContent=R.names[x.t];b.append(d);}
 });
 columns.forEach((b,i)=>b.disabled=!h||!moves.includes(i));hand(-1,"hand-b",moves);hand(1,"hand-a",moves);$("promote").hidden=!choice;
 $("save-state").textContent=(saved?"途中の対戦は端末に自動保存":"保存できません · 画面を閉じると進行が失われます")+" · CPU戦 "+stats.played+"戦 "+stats.wins+"勝 "+stats.draws+"分";
}
function schedule(){clearTimeout(timer);if(state.winner!==null||mode!=="cpu"||state.turn!==-1){thinking=false;render();return;}thinking=true;render();const token=epoch;timer=setTimeout(()=>{if(token!==epoch)return;const m=R.choose(game,state);thinking=false;if(m!==null)commit(m,true);else render();},150);}
function commit(m,cpu=false){if(state.winner!==null||(!cpu&&!human())||(cpu&&(mode!=="cpu"||state.turn!==-1)))return;const n=rule.play(state,m);if(!n)return;state=n;log.push(m);sel=null;choice=null;if(state.winner!==null&&mode==="cpu"){stats.played++;if(state.winner===1)stats.wins++;if(state.winner===0)stats.draws++;}save();schedule();}
function tap(i){if(!human())return;if(game==="reversi")return commit(i);if(game==="four")return commit(i%7);
 const x=state.board[i],moves=rule.moves(state),matches=sel?moves.filter(m=>m.to===i&&(sel.drop?m.drop===sel.drop:m.from===sel.from)):[];
 if(matches.length===2){choice=matches;render();return;}if(matches.length===1)return commit(matches[0]);
 sel=x?.p===state.turn?(sel?.from===i?null:{from:i}):null;render();
}
$("yes").onclick=()=>{if(!choice)return;const m=choice.find(x=>x.promote);choice=null;commit(m);};$("no").onclick=()=>{if(!choice)return;const m=choice.find(x=>!x.promote);choice=null;commit(m);};
function reset(next){if(state.winner===null&&log.length&&!confirm("現在の対戦を終了して新しく始めますか？"))return;epoch++;clearTimeout(timer);thinking=false;mode=next;state=rule.init();log=[];sel=null;choice=null;save();schedule();}
$("cpu").onclick=()=>{if(mode!=="cpu")reset("cpu");};$("local").onclick=()=>{if(mode!=="local")reset("local");};$("restart").onclick=()=>reset(mode);
save();schedule();if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
})(window);
