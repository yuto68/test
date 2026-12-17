/* Original implementations of standard abstract board-game rules. No network dependencies. */
(function(root){"use strict";
const eight=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]],orth=[[-1,0],[0,-1],[0,1],[1,0]],diag=[[-1,-1],[-1,1],[1,-1],[1,1]];
const inside=(r,c,h,w=h)=>r>=0&&r<h&&c>=0&&c<w;
const initReversi=()=>{const b=Array(64).fill(0);b[27]=b[36]=-1;b[28]=b[35]=1;return {board:b,turn:1,winner:null,pass:false};};
function flips(b,i,p){if(!Number.isInteger(i)||i<0||i>=64||b[i])return [];const r=i>>3,c=i%8,result=[];for(const [dr,dc] of eight){const line=[];let y=r+dr,x=c+dc;while(inside(y,x,8)&&b[y*8+x]===-p){line.push(y*8+x);y+=dr;x+=dc;}if(line.length&&inside(y,x,8)&&b[y*8+x]===p)result.push(...line);}return result;}
const revMoves=(b,p)=>b.flatMap((n,i)=>!n&&flips(b,i,p).length?[i]:[]);
function revPlay(s,i){if(s.winner!==null)return null;const f=flips(s.board,i,s.turn);if(!f.length)return null;const b=s.board.slice();b[i]=s.turn;f.forEach(j=>b[j]=s.turn);if(revMoves(b,-s.turn).length)return {board:b,turn:-s.turn,winner:null,pass:false};if(revMoves(b,s.turn).length)return {board:b,turn:s.turn,winner:null,pass:true};return {board:b,turn:s.turn,winner:Math.sign(b.reduce((a,n)=>a+n,0)),pass:false};}
const initFour=()=>({board:Array(42).fill(0),turn:1,winner:null});
const fourMoves=b=>Array.from({length:7},(_,i)=>i).filter(c=>!b[c]);
function fourWinner(b,i,p){const r=Math.floor(i/7),c=i%7;for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]){let n=1;for(const v of [-1,1]){let y=r+dr*v,x=c+dc*v;while(inside(y,x,6,7)&&b[y*7+x]===p){n++;y+=dr*v;x+=dc*v;}}if(n>=4)return true;}return false;}
function fourPlay(s,c){if(s.winner!==null||!Number.isInteger(c)||!fourMoves(s.board).includes(c))return null;const b=s.board.slice();let i=35+c;while(b[i])i-=7;b[i]=s.turn;return {board:b,turn:-s.turn,winner:fourWinner(b,i,s.turn)?s.turn:b.every(Boolean)?0:null};}
const pieceTypes=["P","S","G","B","R","K"],promote={P:"T",S:"N",B:"H",R:"D"},unpromote={T:"P",N:"S",H:"B",D:"R"};
const names={P:"歩",S:"銀",G:"金",B:"角",R:"飛",K:"王",T:"と",N:"成銀",H:"馬",D:"龍"};
const pce=(p,t)=>({p,t}),handKey=p=>p===1?"a":"b";
const posKey=s=>s.turn+"|"+s.board.map(x=>x?x.p+x.t:".").join(",")+"|"+["a","b"].map(k=>s.hands[k].slice().sort().join("")).join("|");
function initShogi(){const b=Array(25).fill(null);["R","B","S","G","K"].forEach((t,i)=>b[i]=pce(-1,t));b[9]=pce(-1,"P");b[15]=pce(1,"P");["K","G","S","B","R"].forEach((t,i)=>b[20+i]=pce(1,t));const s={board:b,turn:1,hands:{a:[],b:[]},winner:null,history:[],reason:""};s.history=[{key:posKey(s),by:0,check:false}];return s;}
function targets(board,i){const x=board[i];if(!x)return [];const r=Math.floor(i/5),c=i%5,p=x.p,t=x.t,f=-p;let steps=[],rays=[];
 if(t==="K")steps=eight;
 else if(["G","T","N"].includes(t))steps=[[f,0],[f,-1],[f,1],[0,-1],[0,1],[-f,0]];
 else if(t==="S")steps=[[f,0],[f,-1],[f,1],[-f,-1],[-f,1]];
 else if(t==="P")steps=[[f,0]];
 else if(t==="B"||t==="H"){rays=diag;if(t==="H")steps=orth;}
 else if(t==="R"||t==="D"){rays=orth;if(t==="D")steps=diag;}
 const out=[];for(const [dr,dc] of steps){const y=r+dr,z=c+dc;if(inside(y,z,5)&&board[y*5+z]?.p!==p)out.push(y*5+z);}
 for(const [dr,dc] of rays){let y=r+dr,z=c+dc;while(inside(y,z,5)){const j=y*5+z,q=board[j];if(q?.p===p)break;out.push(j);if(q)break;y+=dr;z+=dc;}}return out;
}
function checked(b,p){const king=b.findIndex(x=>x?.p===p&&x.t==="K");return king<0||b.some((x,i)=>x?.p===-p&&targets(b,i).includes(king));}
function pseudo(s){const p=s.turn,b=s.board,out=[],zone=i=>p===1?i<5:i>=20;
 b.forEach((x,i)=>{if(x?.p!==p)return;for(const j of targets(b,i)){if(b[j]?.t==="K")continue;const can=!!promote[x.t]&&(zone(i)||zone(j));if(x.t!=="P"||!zone(j))out.push({from:i,to:j,promote:false});if(can)out.push({from:i,to:j,promote:true});}});
 for(const t of new Set(s.hands[handKey(p)])){if(!pieceTypes.includes(t)||t==="K")continue;for(let j=0;j<25;j++){if(b[j])continue;if(t==="P"&&(zone(j)||b.some((x,i)=>x?.p===p&&x.t==="P"&&i%5===j%5)))continue;out.push({drop:t,to:j});}}
 return out;
}
function applyShogi(s,m){const b=s.board.slice(),p=s.turn,hands={a:s.hands.a.slice(),b:s.hands.b.slice()},h=hands[handKey(p)];if(m.drop){h.splice(h.indexOf(m.drop),1);b[m.to]=pce(p,m.drop);}else{const x=b[m.from],cap=b[m.to];if(cap)h.push(unpromote[cap.t]||cap.t);b[m.from]=null;b[m.to]=pce(p,m.promote?promote[x.t]:x.t);}return {board:b,turn:-p,hands,winner:null,history:s.history,reason:""};}
function shogiMoves(s,skipPawnMate=false){if(s.winner!==null)return [];const out=[];for(const m of pseudo(s)){const n=applyShogi(s,m);if(checked(n.board,s.turn))continue;if(!skipPawnMate&&m.drop==="P"&&checked(n.board,n.turn)&&!shogiMoves(n,true).length)continue;out.push(m);}return out;}
const equalMove=(a,b)=>a.to===b.to&&a.from===b.from&&a.drop===b.drop&&!!a.promote===!!b.promote;
function shogiPlay(s,m){const valid=shogiMoves(s).find(x=>equalMove(x,m||{}));if(!valid)return null;const n=applyShogi(s,valid);const check=checked(n.board,n.turn);n.history=[...s.history,{key:posKey(n),by:s.turn,check}];
 if(!shogiMoves(n).length){n.winner=s.turn;n.reason=check?"詰み":"合法手なし";return n;}
 const indices=[];n.history.forEach((x,i)=>{if(x.key===posKey(n))indices.push(i);});if(indices.length>=4){const cycle=n.history.slice(indices[indices.length-4]+1);const checker=[1,-1].find(p=>cycle.some(x=>x.by===p)&&cycle.filter(x=>x.by===p).every(x=>x.check));n.winner=checker?-checker:-1;n.reason=checker?"連続王手の千日手":"千日手（先手負け）";}
 return n;
}
const value={P:1,S:5,G:6,B:8,R:9,K:0,T:6,N:6,H:10,D:11};
function shogiEval(s,p){return s.board.reduce((a,x,i)=>a+(x?x.p*p*(value[x.t]+(x.t==="K"?0:.04*(2-Math.abs(i%5-2)))):0),0)+s.hands.a.reduce((a,t)=>a+value[t]*1.1,0)*p-s.hands.b.reduce((a,t)=>a+value[t]*1.1,0)*p;}
function revEval(s,p){const b=s.board,corner=[0,7,56,63].reduce((a,i)=>a+b[i]*p,0),mob=revMoves(b,p).length-revMoves(b,-p).length,discs=b.reduce((a,n)=>a+n*p,0);return corner*35+mob*3+discs*(b.filter(Boolean).length>50?2:.15);}
function fourEval(s,p){let score=0;for(let i=0;i<42;i++)if(s.board[i])score+=s.board[i]*p*(4-Math.abs(i%7-3));for(let r=0;r<6;r++)for(let c=0;c<7;c++)for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]){if(!inside(r+3*dr,c+3*dc,6,7))continue;let a=0,b=0;for(let k=0;k<4;k++){const x=s.board[(r+k*dr)*7+c+k*dc];if(x===p)a++;if(x===-p)b++;}if(!b)score+=[0,1,8,55,10000][a];if(!a)score-=[0,1,9,65,10000][b];}return score;}
function pokerCards(seed,round){let v=(seed^Math.imul(round+1,0x9e3779b9))>>>0;const next=()=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return v;};const a=next()%52;let b=next()%51;if(b>=a)b++;return [a%13+1,b%13+1];}
function initPoker(seed=1){seed=Number.isSafeInteger(seed)?seed>>>0:1;return {board:[],turn:1,winner:null,seed,round:0,score:[0,0],cards:pokerCards(seed,0),decision:null,last:null};}
function pokerPlay(s,m){if(s.winner!==null||!["show","fold"].includes(m))return null;const i=s.turn===1?0:1;let win=null;if(m==="fold")win=-s.turn;else if(s.decision==="show")win=Math.sign(s.cards[0]-s.cards[1]);else return {...s,turn:-s.turn,decision:"show"};
 const score=s.score.slice();if(win)score[win===1?0:1]++;const last={cards:s.cards.slice(),winner:win,fold:m==="fold",by:s.turn};const round=s.round+1;if(round===5)return {...s,score,round,last,winner:Math.sign(score[0]-score[1]),decision:null};
 return {...s,score,round,last,cards:pokerCards(s.seed,round),turn:round%2?-1:1,decision:null};}
const rules={reversi:{init:initReversi,moves:s=>revMoves(s.board,s.turn),play:revPlay,eval:revEval},four:{init:initFour,moves:s=>fourMoves(s.board),play:fourPlay,eval:fourEval},shogi:{init:initShogi,moves:shogiMoves,play:shogiPlay,eval:shogiEval},poker:{init:initPoker,moves:s=>s.winner===null?["show","fold"]:[],play:pokerPlay,eval:()=>0}};
function choose(game,s,random=Math.random,level="normal"){const rule=rules[game],p=s.turn,ms=rule.moves(s);if(!ms.length)return null;
 if(game==="poker"){if(level==="easy")return random()<.5?"show":"fold";const other=s.cards[p===1?1:0];const chance=(13-other)/12;return random()<Math.max(.1,Math.min(.9,chance+(level==="hard"?0:.17)))?"show":"fold";}
 if(level==="easy")return ms[Math.min(ms.length-1,Math.floor(random()*ms.length))];
 const depth=game==="four"?(level==="hard"?4:2):game==="reversi"?(level==="hard"?3:1):1;const score=(n,d,alpha,beta)=>{if(n.winner!==null)return n.winner*p*100000*(d+1);if(!d)return rule.eval(n,p);const max=n.turn===p;let v=max?-Infinity:Infinity;for(const m of rule.moves(n)){const next=rule.play(n,m);if(!next)continue;const q=score(next,d-1,alpha,beta);if(max){v=Math.max(v,q);alpha=Math.max(alpha,v);}else{v=Math.min(v,q);beta=Math.min(beta,v);}if(beta<=alpha)break;}return Number.isFinite(v)?v:rule.eval(n,p);};
 let best=-Infinity,pick=ms[0];for(const m of ms){const next=rule.play(s,m);if(!next)continue;let val;if(game==="shogi"&&next.winner===null){val=shogiEval(next,p)+(checked(next.board,-p)?1.5:0);let threat=0;for(const reply of shogiMoves(next)){const after=applyShogi(next,reply);threat=Math.max(threat,shogiEval(next,p)-shogiEval(after,p));}val-=threat*(level==="hard"?1.15:.65);}else val=score(next,depth,-Infinity,Infinity);
 val+=random()*.02;if(val>best){best=val;pick=m;}}return pick;}
const api={rules,flips,revMoves,revPlay,fourMoves,fourPlay,targets,checked,shogiMoves,shogiPlay,applyShogi,choose,names,posKey,pokerCards,initPoker,pokerPlay};if(typeof module==="object"&&module.exports)module.exports=api;else root.BoardRules=api;
})(typeof window!=="undefined"?window:globalThis);
