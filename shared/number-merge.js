/* Original number-combining puzzle. Pure rules plus browser controller. */
(function(root){
"use strict";
const KEY="yuto-number-merge-v1",SIZE=4,DIRS=["left","right","up","down"],MAX_TILE=2**52;
const tileOK=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_TILE&&(n===0||(n>=2&&Number.isInteger(Math.log2(n))));
const scoreOK=n=>Number.isSafeInteger(n)&&n>=0;
function mergeLine(line){
 const packed=line.filter(Boolean),result=[];let score=0;
 for(let i=0;i<packed.length;i++){if(packed[i]===packed[i+1]&&packed[i]<MAX_TILE){const n=packed[i]*2;result.push(n);score+=n;i++;}else result.push(packed[i]);}
 while(result.length<SIZE)result.push(0);return {line:result,score};
}
function move(board,dir){
 if(!DIRS.includes(dir))return {board:board.slice(),score:0,changed:false};
 const out=board.slice();let score=0;
 for(let lane=0;lane<SIZE;lane++){
  const indices=Array.from({length:SIZE},(_,i)=>dir==="left"?lane*SIZE+i:dir==="right"?lane*SIZE+SIZE-1-i:dir==="up"?i*SIZE+lane:(SIZE-1-i)*SIZE+lane);
  const part=mergeLine(indices.map(i=>board[i]));score+=part.score;indices.forEach((p,i)=>out[p]=part.line[i]);
 }
 return {board:out,score,changed:out.some((n,i)=>n!==board[i])};
}
function slideTrace(board,dir){
 if(!DIRS.includes(dir))return [];
 const result=[];
 for(let lane=0;lane<SIZE;lane++){
  const indices=Array.from({length:SIZE},(_,i)=>dir==="left"?lane*SIZE+i:dir==="right"?lane*SIZE+SIZE-1-i:dir==="up"?i*SIZE+lane:(SIZE-1-i)*SIZE+lane);
  const packed=indices.filter(i=>board[i]);let target=0;
  for(let i=0;i<packed.length;i++,target++){
   const from=packed[i],to=indices[target];result.push({from,to,value:board[from]});
   if(board[from]===board[packed[i+1]]&&board[from]<MAX_TILE){i++;result.push({from:packed[i],to,value:board[from]});}
  }
 }
 return result;
}
function spawn(board,random=Math.random){
 const choices=board.flatMap((n,i)=>n===0?[i]:[]);const next=board.slice();if(!choices.length)return next;
 const index=choices[Math.min(choices.length-1,Math.max(0,Math.floor(random()*choices.length)))];next[index]=random()<.9?2:4;return next;
}
function fresh(best=0,random=Math.random){return {board:spawn(spawn(Array(16).fill(0),random),random),score:0,best,won:false};}
const gameOver=board=>!DIRS.some(dir=>move(board,dir).changed);
function restore(raw){
 try{const data=typeof raw==="string"?JSON.parse(raw):raw;
  if(!data||!Array.isArray(data.board)||data.board.length!==16||!data.board.every(tileOK)||!data.board.some(Boolean)||!scoreOK(data.score)||!scoreOK(data.best)||typeof data.won!=="boolean")return null;
  return {board:data.board.slice(),score:data.score,best:Math.max(data.score,data.best),won:data.won};
 }catch{return null;}
}
function advance(state,dir,random=Math.random){
 const m=move(state.board,dir);if(!m.changed)return {state,changed:false,gain:0,wonNow:false};
 const board=spawn(m.board,random),score=Math.min(Number.MAX_SAFE_INTEGER,state.score+m.score),wonNow=!state.won&&board.some(n=>n>=2048);
 return {state:{board,score,best:Math.max(score,state.best),won:state.won||wonNow},changed:true,gain:m.score,wonNow};
}
// Derive required files from the active HTML so a future cache-bust cannot
// leave the offline readiness check pointing to an obsolete script version.
function offlineURLs(doc,href){const scope=new URL("./",href),urls=new Set(["2048.html","index.html"].map(p=>new URL(p,scope).href));for(const node of doc.querySelectorAll('script[src],link[rel="stylesheet"][href]')){const raw=node.getAttribute("src")||node.getAttribute("href");if(!raw)continue;const u=new URL(raw,scope);if(u.origin===scope.origin&&u.pathname.startsWith(scope.pathname))urls.add(u.href);}return [...urls];}
const api={KEY,mergeLine,move,slideTrace,spawn,fresh,restore,advance,gameOver,offlineURLs};if(typeof module==="object"&&module.exports)module.exports=api;
if(!root.document)return;
const $=id=>root.document.getElementById(id),boardEl=$("board"),status=$("status"),scoreEl=$("score"),bestEl=$("best"),hint=$("offline"),soundBtn=$("sound"),themeBtn=$("theme"),restart=$("restart"),dialog=$("restart-dialog"),continueBtn=$("continue");
let undoState=null,state,muted=false,theme="dark",audio=null,notice="",storageOK=true,historyOver=null;
function load(k){try{return root.localStorage.getItem(k);}catch{storageOK=false;return null;}}
function save(k,v){try{root.localStorage.setItem(k,v);}catch{storageOK=false;}}
let commonPrefs=null;try{commonPrefs=JSON.parse(root.localStorage.getItem("game-polish-common")||"null");}catch{}
const commonSE=Number.isFinite(commonPrefs?.seVol)?Math.min(1,Math.max(0,commonPrefs.seVol)):1;
const reduced=()=>commonPrefs?.motion===false||root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
state=restore(load(KEY))||fresh();muted=load(KEY+"-muted")==="true";theme=load(KEY+"-theme")==="light"?"light":"dark";
const rows=Array.from({length:4},()=>{const row=document.createElement("div");row.className="board-row";row.setAttribute("role","row");boardEl.append(row);return row;});
const cells=Array.from({length:16},(_,i)=>{const cell=root.document.createElement("div");cell.className="tile";cell.setAttribute("role","gridcell");cell.setAttribute("aria-rowindex",String(Math.floor(i/4)+1));cell.setAttribute("aria-colindex",String(i%4+1));rows[Math.floor(i/4)].append(cell);return cell;});
function publish(){save(KEY,JSON.stringify(state));root.PlayerRecords?.noteTile(state.board);}
function render(previous=null){
 $("undo").disabled=!undoState;
 scoreEl.textContent=state.score.toLocaleString("ja-JP");bestEl.textContent=state.best.toLocaleString("ja-JP");
 cells.forEach((cell,i)=>{const n=state.board[i];cell.textContent=n||"";cell.dataset.level=n?String(Math.min(12,Math.log2(n))):"0";cell.dataset.digits=String(n).length;cell.setAttribute("aria-label",n?String(n):"空");cell.classList.toggle("changed",!!previous&&previous[i]!==n&&n>0);});
 const over=gameOver(state.board);if(historyOver!==over){historyOver=over;showScoreHistory();}boardEl.setAttribute("aria-label",over?"数字盤面・ゲーム終了":"数字盤面");boardEl.classList.toggle("ended",over);
 status.textContent=over?"ゲームオーバー":notice||(state.won?"2048達成！ 記録に挑戦中":"");
 continueBtn.hidden=!over;document.querySelectorAll("[data-dir]").forEach(b=>b.disabled=over);
 document.getElementById("save-warning").hidden=storageOK;if(over&&previous&&!gameOver(previous)){const ended=state;root.YutoHeader?.offerReplay?.("ゲームオーバー","スコア "+state.score.toLocaleString("ja-JP"),()=>{if(state===ended)reset();},continueBtn);}
}
function settings(){document.documentElement.dataset.theme=theme;soundBtn.textContent=muted?"効果音 OFF":"効果音 ON";soundBtn.setAttribute("aria-pressed",String(!muted));themeBtn.textContent=theme==="dark"?"☀️ 明るいテーマ":"🌙 暗いテーマ";themeBtn.setAttribute("aria-label",theme==="dark"?"ライトモードに変更":"ダークモードに変更");}
let mergeCue=null;function stopMergeCue(){try{mergeCue?.pause();}catch{}mergeCue=null;}
document.addEventListener("visibilitychange",()=>{if(document.hidden)stopMergeCue();});root.addEventListener("pagehide",stopMergeCue);
function beep(gain,win){
 if(muted||commonSE===0)return;if(root.YutoAudio?.play("audio/party/"+(win?"special":gain?"merge":"slide")+".mp3",.55))return;try{if(root.Audio&&!document.hidden){stopMergeCue();const a=mergeCue=new root.Audio("audio/party/"+(win?"special":gain?"merge":"slide")+".mp3");a.volume=.55*commonSE;a.play().catch(()=>{});return;}}catch{}try{const AC=root.AudioContext||root.webkitAudioContext;if(!AC)return;audio??=new AC();if(audio.state==="suspended")audio.resume().catch(()=>{});const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.type="sine";o.frequency.setValueAtTime(win?660:gain?440:220,t);o.frequency.exponentialRampToValueAtTime(win?990:gain?660:300,t+.09);g.gain.setValueAtTime(.035*commonSE,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);o.connect(g).connect(audio.destination);o.onended=()=>{try{o.disconnect();g.disconnect();}catch{}};o.start(t);o.stop(t+.13);}catch{}
}
let animating=false,queued=null,animToken=0,ghosts=[],previewDir=null,previewProgress=0,visualTimer=null,visualAnimations=[];
function clearGhosts(){if(visualTimer!==null){clearTimeout(visualTimer);visualTimer=null;}for(const a of visualAnimations){try{a.cancel?.();}catch{}}visualAnimations=[];for(const g of ghosts)g.remove();ghosts=[];previewDir=null;previewProgress=0;boardEl.classList.remove?.("sliding");}
function makeGhosts(before,dir){
 const rect=boardEl.getBoundingClientRect();
 for(const item of slideTrace(before,dir)){
  const a=cells[item.from].getBoundingClientRect(),b=cells[item.to].getBoundingClientRect(),g=document.createElement("div");
  g.className="tile moving-tile";g.dataset.level=String(Math.min(12,Math.log2(item.value)));g.dataset.digits=String(item.value).length;g.textContent=item.value;g.setAttribute("aria-hidden","true");
  Object.assign(g.style,{left:(a.left-rect.left)+"px",top:(a.top-rect.top)+"px",width:a.width+"px",height:a.height+"px"});
  g.slideX=b.left-a.left;g.slideY=b.top-a.top;boardEl.append(g);ghosts.push(g);
 }
 boardEl.classList.add("sliding");
}
const translate=(g,p)=>"translate("+g.slideX*p+"px,"+g.slideY*p+"px)";
function preview(dir,distance){
 if(animating||!boardEl.getBoundingClientRect||!cells[0].animate||reduced())return;
 if(!move(state.board,dir).changed){clearGhosts();return;}
 try{if(previewDir!==dir){clearGhosts();makeGhosts(state.board,dir);previewDir=dir;}
  const unit=Math.max(1,boardEl.getBoundingClientRect().width/4);previewProgress=Math.min(.72,distance/unit*.55);
  for(const g of ghosts)g.style.transform=translate(g,previewProgress);
 }catch{clearGhosts();}
}
function finishVisual(before,result,token){if(token!==animToken||!animating)return;clearGhosts();animating=false;render(before);const next=queued;queued=null;if(next)play(next);}
function slideVisual(before,dir,result){
 if(!boardEl.getBoundingClientRect||!cells[0].animate||reduced()){clearGhosts();render(before);return;}
 const token=++animToken;animating=true;const animations=[];
 try{
 if(previewDir!==dir){clearGhosts();makeGhosts(before,dir);}
 const from=previewProgress;previewDir=null;previewProgress=0;
 for(const g of ghosts){const a=g.animate([{transform:translate(g,from)},{transform:translate(g,1)}],{duration:Math.max(80,145*(1-from)),easing:"cubic-bezier(.18,.75,.3,1)",fill:"forwards"});visualAnimations.push(a);animations.push(Promise.resolve(a.finished).catch(()=>{}));}
 Promise.allSettled(animations).then(()=>finishVisual(before,result,token));visualTimer=setTimeout(()=>finishVisual(before,result,token),200);
 }catch{finishVisual(before,result,token);}
}
const blocked=()=>dialog.open||document.querySelector?.("dialog[open], .yuto-more[open]");
function play(dir){
 if(blocked()||gameOver(state.board)){if(!animating)clearGhosts();return;}if(animating){queued=dir;return;}const before=state.board,result=advance(state,dir);if(!result.changed){clearGhosts();return;}
 undoState=state; $("undo").disabled=false; state=result.state;notice=result.wonNow?"2048達成！ そのまま続けられます":result.gain?"+"+result.gain.toLocaleString("ja-JP"):"";publish();slideVisual(before,dir,result);beep(result.gain,result.wonNow);if(commonPrefs?.vib===true)try{root.navigator?.vibrate?.(result.wonNow?[30,45,30]:result.gain?12:5);}catch{}
}
const keys={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down"};
document.addEventListener("keydown",e=>{if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||blocked()||!keys[e.key])return;if(e.target.closest("input,textarea,select,[contenteditable]"))return;e.preventDefault();play(keys[e.key]);});
document.querySelectorAll("[data-dir]").forEach(b=>b.addEventListener("click",()=>play(b.dataset.dir)));
let gesture=null;
boardEl.addEventListener("pointerdown",e=>{if(!e.isPrimary||e.button!==0||animating||blocked())return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY};try{boardEl.setPointerCapture(e.pointerId);}catch{}});
const swipeDir=(dx,dy)=>Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up");
boardEl.addEventListener("pointermove",e=>{if(!gesture||gesture.id!==e.pointerId)return;if(blocked()){gesture=null;clearGhosts();return;}const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y,d=Math.max(Math.abs(dx),Math.abs(dy));if(d<12){clearGhosts();return;}preview(swipeDir(dx,dy),d);});
boardEl.addEventListener("pointerup",e=>{if(!gesture||gesture.id!==e.pointerId)return;const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;gesture=null;if(Math.max(Math.abs(dx),Math.abs(dy))<22){clearGhosts();return;}play(swipeDir(dx,dy));});
boardEl.addEventListener("pointercancel",()=>{gesture=null;if(!animating)clearGhosts();});boardEl.addEventListener("lostpointercapture",()=>{if(gesture){gesture=null;if(!animating)clearGhosts();}});
$("undo").addEventListener("click",()=>{if(!undoState||blocked())return;animToken++;animating=false;queued=null;gesture=null;clearGhosts();state={...undoState,best:Math.max(undoState.best,state.best)};undoState=null;notice="1手戻しました";publish();render();});
function showScoreHistory(){const box=$("score-history");if(!box)return;let rows=[];try{rows=JSON.parse(load(KEY+"-history")||"[]");}catch{}if(!Array.isArray(rows))rows=[];if(gameOver(state.board))rows=[{score:state.score,tile:Math.max(...state.board),over:true,current:true},...rows];box.replaceChildren();for(const r of rows.slice(0,20)){const li=document.createElement("li");li.textContent=r.score+"点 · 最大 "+r.tile+" · "+(r.current?"ゲーム終了（現在の記録）":r.over?"ゲーム終了":"リスタート");box.append(li);}if(!rows.length){const li=document.createElement("li");li.textContent="まだ記録がありません";box.append(li);}}
function reset(){if(state.score>0||gameOver(state.board)){let rows=[];try{rows=JSON.parse(load(KEY+"-history")||"[]");}catch{}if(!Array.isArray(rows))rows=[];save(KEY+"-history",JSON.stringify([{score:state.score,tile:Math.max(...state.board),over:gameOver(state.board)},...rows].slice(0,20)));}undoState=null;animToken++;animating=false;queued=null;gesture=null;clearGhosts();state=fresh(state.best);notice="";publish();render();showScoreHistory();boardEl.focus();}
restart.addEventListener("click",()=>{if(gameOver(state.board)||state.score===0&&state.board.filter(Boolean).length===2)reset();else if(dialog.showModal)dialog.showModal();else if(root.confirm("現在のゲームを終了して新しく始めますか？"))reset();});
continueBtn.addEventListener("click",reset);$("confirm-restart").addEventListener("click",()=>{dialog.close();reset();});$("cancel-restart").addEventListener("click",()=>dialog.close());
soundBtn.addEventListener("click",()=>{muted=!muted;save(KEY+"-muted",String(muted));settings();if(!muted)beep(1,false);else stopMergeCue();});
themeBtn.addEventListener("click",()=>{theme=theme==="dark"?"light":"dark";save(KEY+"-theme",theme);settings();});
root.addEventListener("storage",e=>{if(e.key===KEY+"-history"){showScoreHistory();return;}if(e.key!==KEY)return;const next=restore(e.newValue);if(next){animToken++;animating=false;queued=null;gesture=null;clearGhosts();state=next;undoState=null;notice="";render();}});
settings();publish();render();
async function offlineStatus(){
 if(!("serviceWorker" in navigator)||!("caches" in root)){hint.textContent="オフライン保存 非対応";return;}
 try{const urls=offlineURLs(document,location.href);
  const cacheKeys=await caches.keys();let ready=false;for(const key of cacheKeys.filter(k=>k.startsWith("maxi-"))){const c=await caches.open(key);if((await Promise.all(urls.map(u=>c.match(u)))).every(Boolean)){ready=true;break;}}
  hint.textContent=ready&&navigator.serviceWorker.controller?(navigator.onLine?"オフライン準備完了":"オフラインでプレイ中"):(navigator.onLine?"オフライン準備中":"オフライン保存 未確認");
 }catch{hint.textContent="オフライン保存 未確認";}
}
if("serviceWorker" in navigator){
 navigator.serviceWorker.addEventListener("controllerchange",offlineStatus);
 navigator.serviceWorker.register("sw.js").then(reg=>{navigator.serviceWorker.ready.then(offlineStatus);reg.addEventListener("updatefound",()=>{const w=reg.installing;w?.addEventListener("statechange",offlineStatus);});offlineStatus();}).catch(()=>{hint.textContent="オフライン準備 未完了";});
}else offlineStatus();
root.addEventListener("online",offlineStatus);root.addEventListener("offline",offlineStatus);
})(typeof window!=="undefined"?window:globalThis);


