/* P2P host-authoritative board rooms; no paid relay or backend. */
(function(root){"use strict";
const CODE=/^[A-Z0-9]{6}$/,MATCH=/^[a-f0-9]{24}$/,GAMES=["reversi","shogi","four","holdem"],MAX=1500;
const own=(o,k)=>Object.hasOwn(o||{},k),safeName=n=>typeof n==="string"?n.trim().slice(0,10):"",validGame=g=>GAMES.includes(g);
function randomHex(){const a=new Uint8Array(12);root.crypto.getRandomValues(a);return [...a].map(n=>n.toString(16).padStart(2,"0")).join("");}
function code(){const a=new Uint8Array(6);root.crypto.getRandomValues(a);return [...a].map(n=>"ACDEFHJKMNPRTWXY34679"[n%21]).join("");}
function read(k,d){try{return JSON.parse(root.localStorage.getItem(k)||"null")??d;}catch{return d;}}
function write(k,v){try{root.localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}}
function profile(){let f=read("fr-id","");if(!CODE.test(f)){f=code();write("fr-id",f);}return {f,n:safeName(read("fr-name",""))||"名前なし"};}
function friends(){const f=read("fr-list",[]);return Array.isArray(f)?f.filter(x=>x&&CODE.test(x.f)):[];}
function record(game,id,opponent,result){if(!validGame(game)||!MATCH.test(id)||!["w","l","d"].includes(result))return false;
 const key="yuto-online-"+game+"-v1",old=read(key,{}),seen=Array.isArray(old.seen)?old.seen:[];if(seen.includes(id))return false;
 const row={w:0,l:0,d:0,...old};for(const k of ["w","l","d"])if(!Number.isSafeInteger(row[k])||row[k]<0)row[k]=0;row[result]++;const by=row.by&&typeof row.by==="object"?row.by:{};const opp=CODE.test(opponent)?(by[opponent]||{}):{};for(const k of ["w","l","d"])if(!Number.isSafeInteger(opp[k])||opp[k]<0)opp[k]=0;opp[result]++;opp.n=opp.w+opp.l+opp.d;if(CODE.test(opponent))by[opponent]=opp;row.by=by;row.seen=[...seen.slice(-999),id];if(!write(key,row))return false;
 const list=friends(),fr=list.find(x=>x.f===opponent);if(fr){const records=fr.rec&&typeof fr.rec==="object"?fr.rec:{};const r=records[game]&&typeof records[game]==="object"?records[game]:{};for(const k of ["w","l","d"])if(!Number.isSafeInteger(r[k])||r[k]<0)r[k]=0;r[result]++;r.n=r.w+r.l+r.d;records[game]=r;fr.rec=records;write("fr-list",list);}return true;
}
function addFriend(f,n){if(!CODE.test(f)||f===profile().f)return false;const list=friends();if(list.some(x=>x.f===f))return true;const rec={};for(const g of GAMES){const r=read("yuto-online-"+g+"-v1",{}).by?.[f];if(r)rec[g]=r;}list.push({f,n:safeName(n)||"フレンド",rec,t:Date.now()});return write("fr-list",list);}
function replay(rules,game,seed,log){if(!validGame(game)||!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||!Array.isArray(log)||log.length>MAX)return null;let state=rules[game].init(seed);for(const m of log){if(!validMove(game,m))return null;const next=rules[game].play(state,m);if(!next)return null;state=next;}return state;}
function validMove(game,m){if(game==="holdem")return Number.isInteger(m)&&m>=0&&m<=203;if(game!=="shogi")return Number.isInteger(m)&&m>=0&&m<(game==="four"?7:64);
 if(!m||typeof m!=="object"||Array.isArray(m)||!Number.isInteger(m.to)||m.to<0||m.to>=25)return false;
 return own(m,"drop")?["P","S","G","B","R"].includes(m.drop)&&Object.keys(m).length===2:Number.isInteger(m.from)&&m.from>=0&&m.from<25&&typeof m.promote==="boolean"&&Object.keys(m).length===3;
}
// Do not transmit the deck, deal seed, or opponent's unrevealed cards to the guest.
function pokerView(s,side){const ownSide=side===1?0:1,show=s.winner!==null&&!!s.last?.hands,community=s.winner!==null?s.last.board:[s.deck[5],s.deck[6],s.deck[7],s.deck[9],s.deck[11]].slice(0,[0,3,4,5][s.street]);return {board:[],turn:s.turn,dealer:s.dealer,winner:s.winner,round:s.round,score:s.score.slice(),hands:s.hands.map((h,i)=>i===ownSide||show?h.slice():[null,null]),community:community.slice(),street:s.street,pot:s.pot,paid:s.paid.slice(),acted:s.acted.slice(),raises:s.raises,lastRaise:s.lastRaise,action:s.action,last:s.last};}
function validPokerView(v,side){const int=(x,max=200)=>Number.isInteger(x)&&x>=0&&x<=max,arr=(a,n)=>Array.isArray(a)&&a.length===n,card=c=>int(c,51),i=side===1?0:1;
 if(!v||own(v,"deck")||own(v,"seed")||![-1,1].includes(v.turn)||![-1,1].includes(v.dealer)||![null,-1,0,1].includes(v.winner)||!int(v.round,5)||!int(v.street,3)||!int(v.pot)||!int(v.lastRaise)||!arr(v.score,2)||!v.score.every(x=>int(x))||v.score[0]+v.score[1]+v.pot!==200||!arr(v.paid,2)||!v.paid.every(x=>int(x))||!arr(v.acted,2)||!v.acted.every(x=>typeof x==="boolean")||!arr(v.hands,2)||!arr(v.hands[i],2)||!v.hands[i].every(card)||!arr(v.hands[1-i],2)||!Array.isArray(v.community)||![0,3,4,5].includes(v.community.length)||!v.community.every(card)||((v.winner===null)&&v.community.length!==[0,3,4,5][v.street]))return false;
 const shown=v.winner!==null&&!!v.last?.hands;if(!(shown?v.hands[1-i].every(card):v.hands[1-i].every(c=>c===null)))return false;
 if(new Set([...v.hands[i],...v.community,...(shown?v.hands[1-i]:[])]).size!==2+v.community.length+(shown?2:0))return false;
 if(v.last!==null){const l=v.last;if(!l||!int(l.pot)||![-1,0,1].includes(l.winner)||![-1,0,1].includes(l.fold)||!Array.isArray(l.board)||![0,3,4,5].includes(l.board.length)||!l.board.every(card))return false;if(l.fold){if(l.hands!==null||l.best!==null)return false;}else if(!arr(l.hands,2)||!l.hands.every(h=>arr(h,2)&&h.every(card))||!arr(l.best,2)||!l.best.every(h=>arr(h,5)&&h.every(card)))return false;}return true;}
function makeMatch(rules,game,seed,id,hostSide){let state=rules[game].init(seed),log=[];return {id,seed,hostSide,get state(){return state;},get log(){return log.slice();},move(side,seq,m){if(seq!==log.length||side!==state.turn||state.winner!==null||!validMove(game,m)||log.length>=MAX)return false;const n=rules[game].play(state,m);if(!n)return false;state=n;log.push(m);return true;},snapshot(){return game==="holdem"?{t:"state",id,hostSide,log:log.slice(),view:pokerView(state,-hostSide)}:{t:"state",id,seed,hostSide,log:log.slice()};}};}
const api={replay,validMove,makeMatch,pokerView,validPokerView,record,addFriend,profile,friends};if(typeof module==="object"&&module.exports){module.exports=api;return;}
const urls=["https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js","https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js"];let pendingLib;
function load(){if(root.Peer)return Promise.resolve();if(pendingLib)return pendingLib;pendingLib=new Promise((resolve,reject)=>{function go(i){if(root.Peer)return resolve();if(i===urls.length)return reject(Error("通信ライブラリを読み込めません"));const s=document.createElement("script");let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);s.onload=s.onerror=null;if(root.Peer)resolve();else{s.remove();go(i+1);}};const timer=setTimeout(finish,6000);s.src=urls[i];s.onload=s.onerror=finish;document.head.append(s);}go(0);});pendingLib.catch(()=>pendingLib=null);return pendingLib;}
const options=()=>({debug:0,config:{iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun.cloudflare.com:3478"}]}});
const prefix=(g,c)=>"yuto68-bg-"+g+(g==="holdem"?"-v2":"")+"-"+c,fp=f=>"yuto68-bg-f-"+f;
function connect(o){
 const rules=root.BoardRules.rules,game=o.game,me=profile();let peer=null,conn=null,friendPeer=null,room="",role="",match=null,remote=null,remoteToken="",token=randomHex(),connected=false,waiting=false,closed=false,gen=0,retryTimer=null,retryN=0,state=null,side=1,lastLog=[],pendingMove=false,friendOpening=false;
 const tell=(message)=>o.status(message),ready=()=>connected&&!!match&&!pendingMove;
 function emit(){if(match)o.update(state,side,connected&&!pendingMove,remote,match.id,lastLog);}
 function send(m){try{if(!conn?.open)return false;conn.send(m);return true;}catch{return false;}}
 function onResult(){if(!state||state.winner===null||!match||!remote)return;const res=state.winner===0?"d":state.winner===side?"w":"l";record(game,match.id,remote.f,res);o.finished?.();}
 function hostSync(){state=match.state;lastLog=match.log;send({...match.snapshot(),f:me.f,n:me.n,guest:remote?.f});emit();onResult();}
 function validPerson(m){return m&&CODE.test(m.f)&&m.f!==me.f&&typeof m.n==="string"&&m.n.length<=10;}
 function hostData(c,m){if(!m||typeof m!=="object")return;
  if(m.t==="hello"){if(!validPerson(m)||!MATCH.test(m.token)||remoteToken&&m.token!==remoteToken||remote&&m.f!==remote.f){c.close();return;}if(conn!==c){try{conn?.close();}catch{}conn=c;}remoteToken=m.token;remote={f:m.f,n:safeName(m.n)};connected=true;waiting=false;tell("接続済み · "+remote.n);hostSync();return;}
  if(c!==conn||!connected||m.t!=="move"||m.id!==match.id)return;
  if(match.move(-side,m.seq,m.move))hostSync();else hostSync();
 }
 function guestData(c,m){if(c!==conn||!m||m.t!=="state"||!MATCH.test(m.id)||!validPerson(m)||m.guest!==me.f||![1,-1].includes(m.hostSide))return;
  if(match&&(m.id!==match.id||m.seed!==match.seed||m.hostSide!==match.hostSide||m.f!==remote?.f))return;
  if(!Array.isArray(m.log)||m.log.length>MAX||!m.log.every(x=>validMove(game,x))||m.log.length<lastLog.length||!lastLog.every((v,i)=>JSON.stringify(v)===JSON.stringify(m.log[i])))return;
  const next=game==="holdem"?(!own(m,"seed")&&validPokerView(m.view,-m.hostSide)?m.view:null):replay(rules,game,m.seed,m.log);if(!next)return;if(game==="holdem"&&match&&m.log.length===lastLog.length&&JSON.stringify(next)!==JSON.stringify(state))return;match={id:m.id,seed:m.seed,hostSide:m.hostSide};remote={f:m.f,n:safeName(m.n)};side=-m.hostSide;state=next;lastLog=m.log.slice();pendingMove=false;connected=true;waiting=false;retryN=0;tell("接続済み · "+remote.n);emit();onResult();
 }
 function retry(){if(closed||role!=="guest"||connected||retryTimer||retryN>=5)return;retryTimer=setTimeout(()=>{retryTimer=null;if(!connected){retryN++;dial();}},1200*Math.min(4,retryN+1));}
 function wire(c,isHost){const g=gen;let active=false;const timeout=setTimeout(()=>{if(!active&&g===gen){try{c.close();}catch{}if(!isHost){waiting=false;tell("相手を確認できません。再接続できます。");retry();}}},12000);
  c.on("open",()=>{if(g!==gen)return;active=true;clearTimeout(timeout);if(!isHost){conn=c;send({t:"hello",f:me.f,n:me.n,token});tell("局面を同期中…");setTimeout(()=>{if(g===gen&&c===conn&&!connected){try{c.close();}catch{}retry();}},12000);}});
  c.on("data",m=>{if(g!==gen)return;if(isHost)hostData(c,m);else guestData(c,m);});
  c.on("close",()=>{clearTimeout(timeout);if(g!==gen||conn!==c)return;connected=false;pendingMove=false;waiting=false;tell("通信が切れました · 対戦を一時停止");emit();retry();});
  c.on("error",()=>{if(g!==gen)return;if(!isHost&&!connected){waiting=false;retry();}});
 }
 function peerErrors(p,g){p.on("disconnected",()=>{if(g!==gen)return;try{p.reconnect();}catch{};});p.on("error",e=>{if(g!==gen)return;if(role==="guest"&&e.type==="peer-unavailable"){waiting=false;tell("部屋が見つかりません。再接続を試せます。");retry();}else if(!connected){waiting=false;tell("通信準備エラー · "+String(e.type||"接続不可"));}});}
 function dial(){if(!peer?.open||role!=="guest"||waiting||connected)return;waiting=true;try{conn?.close();}catch{}try{const c=peer.connect(prefix(game,room),{reliable:true});conn=c;wire(c,false);tell("部屋に接続中…");}catch{waiting=false;retry();}}
 function stopRoom(){gen++;clearTimeout(retryTimer);retryTimer=null;try{conn?.close();peer?.destroy();}catch{}peer=null;conn=null;connected=false;waiting=false;pendingMove=false;match=null;state=null;lastLog=[];remote=null;remoteToken="";role="";room="";retryN=0;token=randomHex();}
 async function host(preference){stopRoom();closed=false;role="host";room=code();const g=gen;waiting=true;tell("部屋を作成中…");await load();if(g!==gen)return;const p=new root.Peer(prefix(game,room),options());peer=p;peerErrors(p,g);
  p.on("open",()=>{if(g!==gen)return;waiting=false;side=preference==="second"?-1:preference==="random"?(Math.random()<.5?1:-1):1;const seed=root.crypto.getRandomValues(new Uint32Array(1))[0];match=makeMatch(rules,game,seed,randomHex(),side);state=match.state;lastLog=[];o.room(room);tell("相手の参加を待っています");emit();});
  p.on("connection",c=>{if(g!==gen)return;wire(c,true);});
 }
 async function join(r){if(!CODE.test(r))throw Error("6文字の部屋コードを入力してください");stopRoom();closed=false;role="guest";room=r;const g=gen;tell("通信を準備中…");await load();if(g!==gen)return;const p=new root.Peer(options());peer=p;peerErrors(p,g);p.on("open",()=>{if(g===gen)dial();});}
 async function presence(){if(friendPeer||friendOpening)return;friendOpening=true;try{await load();if(closed)return;const p=new root.Peer(fp(me.f),options());friendPeer=p;p.on("connection",c=>{c.on("data",m=>{if(!m||m.t!=="invite"||!validPerson(m)||!validGame(m.game)||!CODE.test(m.room)||c.peer!==fp(m.f)||!friends().some(f=>f.f===m.f))return;o.invited?.({game:m.game,room:m.room,n:safeName(m.n),f:m.f});});});p.on("error",()=>{if(friendPeer===p){try{p.destroy();}catch{}friendPeer=null;}});}finally{friendOpening=false;}}
 async function invite(f){if(!room||role!=="host"||!match||!friends().some(x=>x.f===f))throw Error("部屋の作成とフレンド登録が必要です");await presence();if(!friendPeer?.open)throw Error("フレンド通信準備中。少し待って再試行してください");const c=friendPeer.connect(fp(f),{reliable:true});let done=false;return new Promise((resolve,reject)=>{const fail=()=>{if(!done){done=true;reject(Error("相手がオンライン受付画面を開いていません。招待リンクも利用できます。"));try{c.close();}catch{}}};const timeout=setTimeout(fail,7000);c.on("open",()=>{if(done)return;done=true;clearTimeout(timeout);c.send({t:"invite",f:me.f,n:me.n,game,room});setTimeout(()=>c.close(),1200);resolve();});c.on("error",fail);c.on("close",fail);});}
 return {host,join,presence,invite,move(m){if(!ready()||state.turn!==side)return false;if(role==="host"){if(!match.move(side,lastLog.length,m))return false;hostSync();return true;}if(!validMove(game,m)||!send({t:"move",id:match.id,seq:lastLog.length,move:m}))return false;pendingMove=true;emit();const g=gen;setTimeout(()=>{if(g===gen&&pendingMove){connected=false;pendingMove=false;waiting=false;try{conn?.close();}catch{}emit();tell("応答がありません · 再接続してください");retry();}},10000);return true;},reconnect(){retryN=0;if(role==="guest"){waiting=false;dial();}else tell("相手の再接続を待っています");},close(){closed=true;stopRoom();try{friendPeer?.destroy();}catch{}friendPeer=null;},friend(){return remote;},get room(){return room;}};
}
root.BoardOnline={...api,connect};
})(typeof window!=="undefined"?window:globalThis);
