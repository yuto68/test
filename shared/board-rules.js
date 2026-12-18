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
function shogiPlay(s,m){const valid=shogiMoves(s).find(x=>equalMove(x,m||{}));if(!valid)return null;return shogiPlayKnown(s,valid);}
function shogiPlayKnown(s,valid,cache=null){const n=applyShogi(s,valid);const check=checked(n.board,n.turn);const key=posKey(n);n.history=[...s.history,{key,by:s.turn,check}];
 const replies=shogiMoves(n);if(cache)cache.set(n,replies);if(!replies.length){n.winner=s.turn;n.reason=check?"詰み":"合法手なし";return n;}
 const indices=[];n.history.forEach((x,i)=>{if(x.key===key)indices.push(i);});if(indices.length>=4){const cycle=n.history.slice(indices[indices.length-4]+1);const checker=[1,-1].find(p=>cycle.some(x=>x.by===p)&&cycle.filter(x=>x.by===p).every(x=>x.check));n.winner=checker?-checker:-1;n.reason=checker?"連続王手の千日手":"千日手（先手負け）";}
 return n;
}
const value={P:1,S:5,G:6,B:8,R:9,K:0,T:6,N:6,H:10,D:11};
function shogiEval(s,p){
 let score=0;const attack={1:new Set(),"-1":new Set()};
 for(let i=0;i<25;i++){const x=s.board[i];if(!x)continue;const advance=x.p===1?4-Math.floor(i/5):Math.floor(i/5);score+=x.p*p*(value[x.t]+(x.t==="K"?0:.10*(2-Math.abs(i%5-2))+.06*advance));for(const j of targets(s.board,i))attack[x.p].add(j);}
 for(const q of [1,-1]){const k=s.board.findIndex(x=>x?.p===q&&x.t==="K");if(k<0)continue;const enemies=attack[-q],r=Math.floor(k/5),c=k%5;
  let shelter=0,threat=0;for(const [dr,dc]of eight){const y=r+dr,z=c+dc;if(!inside(y,z,5))continue;const i=y*5+z;if(s.board[i]?.p===q)shelter++;if(enemies.has(i))threat++;}
  score+=p*q*(.14*shelter-.24*threat-.8*Number(enemies.has(k))+.045*attack[q].size);
 }
 return score+s.hands.a.reduce((a,t)=>a+value[t]*1.12,0)*p-s.hands.b.reduce((a,t)=>a+value[t]*1.12,0)*p;
}
function revEval(s,p){const b=s.board,filled=b.filter(Boolean).length,discs=b.reduce((a,n)=>a+n*p,0),mob=revMoves(b,p).length-revMoves(b,-p).length;let corners=0,danger=0,stable=0,frontier=0;
 for(const [c,x,y,d,dx,dy] of [[0,1,8,9,1,8],[7,6,15,14,-1,8],[56,57,48,49,1,-8],[63,62,55,54,-1,-8]]){corners+=b[c]*p;if(!b[c])danger+=p*(b[x]+b[y]+2*b[d]);else for(const step of [dx,dy])for(let k=1;k<8&&b[c+k*step]===b[c];k++)stable+=b[c]*p;}
 for(let i=0;i<64;i++)if(b[i]&&eight.some(([dr,dc])=>inside((i>>3)+dr,i%8+dc,8)&&!b[((i>>3)+dr)*8+i%8+dc]))frontier+=b[i]*p;
 return corners*38-danger*9+stable*5+mob*4-frontier*1.8+discs*(filled>52?2:.12);}
const fourWindows=[];for(let r=0;r<6;r++)for(let c=0;c<7;c++)for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]])if(inside(r+3*dr,c+3*dc,6,7))fourWindows.push([0,1,2,3].map(k=>(r+k*dr)*7+c+k*dc));
function fourEval(s,p){const board=s.board,threats=new Set(),opThreats=new Set();let score=0;
 for(let i=0;i<42;i++)if(board[i])score+=board[i]*p*(4-Math.abs(i%7-3))*2;
 for(const w of fourWindows){let a=0,b=0,empty=-1;for(const i of w){const x=board[i];if(x===p)a++;else if(x===-p)b++;else empty=i;}
  if(a&&b)continue;if(a)score+=[0,1,9,38,10000][a];if(b)score-=[0,1,9,38,10000][b];
  if(empty>=0&&(empty>=35||board[empty+7])){if(a===3)threats.add(empty);if(b===3)opThreats.add(empty);}
 }
 return score+threats.size*70-opThreats.size*70+(threats.size>=2?150:0)-(opThreats.size>=2?150:0);
}
// Heads-up no-limit Texas Hold’em with virtual chips only.
const pokerNames=["ハイカード","ワンペア","ツーペア","スリーカード","ストレート","フラッシュ","フルハウス","フォーカード","ストレートフラッシュ"];
const pokerRank=c=>c%13+2,pokerSuit=c=>Math.floor(c/13);
function pokerHand(cards){const ranks=cards.map(pokerRank).sort((a,b)=>b-a),groups=[...new Set(ranks)].map(r=>[ranks.filter(x=>x===r).length,r]).sort((a,b)=>b[0]-a[0]||b[1]-a[1]),unique=groups.length===5,straight=unique&&(ranks[0]-ranks[4]===4?ranks[0]:ranks.join(",")==="14,5,4,3,2"?5:0),flush=cards.every(c=>pokerSuit(c)===pokerSuit(cards[0]));let rank;
 if(flush&&straight)rank=[8,straight];else if(groups[0][0]===4)rank=[7,groups[0][1],groups[1][1]];else if(groups[0][0]===3&&groups[1][0]===2)rank=[6,groups[0][1],groups[1][1]];else if(flush)rank=[5,...ranks];else if(straight)rank=[4,straight];else if(groups[0][0]===3)rank=[3,...groups.map(g=>g[1])];else if(groups[0][0]===2&&groups[1][0]===2)rank=[2,...groups.map(g=>g[1])];else if(groups[0][0]===2)rank=[1,...groups.map(g=>g[1])];else rank=[0,...ranks];
 return {rank,name:rank[0]===8&&rank[1]===14?"ロイヤルフラッシュ":pokerNames[rank[0]]};}
function pokerCompare(a,b){const x=pokerHand(a).rank,y=pokerHand(b).rank;for(let i=0;i<Math.max(x.length,y.length);i++){const d=(x[i]||0)-(y[i]||0);if(d)return Math.sign(d);}return 0;}
function pokerDeck(seed,round){let v=(seed^Math.imul(round+1,0x9e3779b9))>>>0;const deck=Array.from({length:52},(_,i)=>i);for(let i=51;i>0;i--){v=(Math.imul(v,1664525)+1013904223)>>>0;const j=Math.floor(v/0x100000000*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}return deck;}
function bestPoker(cards){let best=null;for(let a=0;a<cards.length-4;a++)for(let b=a+1;b<cards.length-3;b++)for(let c=b+1;c<cards.length-2;c++)for(let d=c+1;d<cards.length-1;d++)for(let e=d+1;e<cards.length;e++){const h=[cards[a],cards[b],cards[c],cards[d],cards[e]];if(!best||pokerCompare(h,best)>0)best=h;}return best;}
// Numeric rank has identical lexicographic order to pokerHand; no opponent private cards needed.
function pokerStrength(cards){const counts=Array(15).fill(0),suits=[[],[],[],[]];for(const c of cards){const r=pokerRank(c);counts[r]++;suits[pokerSuit(c)].push(r);}const ranks=[];for(let r=14;r>=2;r--)if(counts[r])ranks.push(r);const straight=rs=>{const set=new Set(rs);if(set.has(14))set.add(1);for(let r=14;r>=5;r--)if([0,1,2,3,4].every(d=>set.has(r-d)))return r;return 0;};
 const code=(cat,rs)=>{let v=cat;for(let i=0;i<5;i++)v=v*15+(rs[i]||0);return v;};
 const flush=suits.find(x=>x.length>=5);if(flush){const sf=straight(flush);if(sf)return code(8,[sf]);}
 const four=ranks.find(r=>counts[r]===4);if(four)return code(7,[four,ranks.find(r=>r!==four)]);
 const trips=ranks.filter(r=>counts[r]>=3),trip=trips[0],pair=ranks.find(r=>r!==trip&&counts[r]>=2);if(trip&&pair)return code(6,[trip,pair]);
 if(flush)return code(5,flush.sort((a,b)=>b-a).slice(0,5));const st=straight(ranks);if(st)return code(4,[st]);
 if(trip)return code(3,[trip,...ranks.filter(r=>r!==trip).slice(0,2)]);const pairs=ranks.filter(r=>counts[r]>=2);if(pairs.length>=2)return code(2,[...pairs.slice(0,2),ranks.find(r=>r!==pairs[0]&&r!==pairs[1])]);if(pairs.length)return code(1,[pairs[0],...ranks.filter(r=>r!==pairs[0]).slice(0,3)]);return code(0,ranks.slice(0,5));}
const pokerBoard=(s,street=s.street)=>Array.isArray(s.community)?s.community.slice():[s.deck[5],s.deck[6],s.deck[7],s.deck[9],s.deck[11]].slice(0,[0,3,4,5][street]);
function pokerRound(seed,round,score=[100,100],last=null){const deck=pokerDeck(seed,round),dealer=round%2?-1:1,i=dealer===1?0:1,paid=[0,0],stack=score.slice(),limit=Math.min(...stack);paid[i]=Math.min(1,limit);paid[1-i]=Math.min(2,limit);for(let j=0;j<2;j++)stack[j]-=paid[j];return {board:[],turn:dealer,dealer,winner:null,seed,round,score:stack,deck,hands:[[deck[0],deck[2]],[deck[1],deck[3]]],street:0,pot:paid[0]+paid[1],paid,acted:[false,false],raises:0,lastRaise:2,action:null,last};}
function initPoker(seed=1){return pokerRound(Number.isSafeInteger(seed)?seed>>>0:1,0);}
function pokerRaiseBounds(s){const i=s.turn===1?0:1,high=Math.max(...s.paid),cap=Math.min(s.paid[i]+s.score[i],s.paid[1-i]+s.score[1-i]);if(cap<=high)return null;return {min:Math.min(cap,high+(s.lastRaise||2))-s.paid[i],max:cap-s.paid[i],gap:high-s.paid[i]};}
function pokerRaiseAmount(s){return pokerRaiseBounds(s)?.min||0;}
function pokerMoves(s){if(s.winner!==null)return [];const i=s.turn===1?0:1,gap=Math.max(...s.paid)-s.paid[i];return [0,...(pokerRaiseBounds(s)?[1]:[]),...(gap>0?[2]:[])];}
function pokerFinish(s,fold=0){const community=pokerBoard(s,fold?s.street:3),best=fold?null:s.hands.map(h=>bestPoker([...h,...community])),win=fold?-fold:pokerCompare(best[0],best[1]),score=s.score.slice();if(win)score[win===1?0:1]+=s.pot;else{score[0]+=Math.floor(s.pot/2);score[1]+=Math.floor(s.pot/2);if(s.pot%2)score[s.dealer===1?1:0]++;}const last={hands:fold?null:s.hands.map(h=>h.slice()),board:community,best,winner:win,fold,pot:s.pot},round=s.round+1;
 if(round>=5||score.some(n=>n===0))return {...s,score,pot:0,round,last,winner:Math.sign(score[0]-score[1])};return pokerRound(s.seed,round,score,last);}
function pokerPlay(s,m){const moves=pokerMoves(s),bounds=pokerRaiseBounds(s),raise=m===1||Number.isInteger(m)&&m>=3;if(!moves.length||(!raise&&!moves.includes(m))||(raise&&!bounds))return null;if(m===2)return pokerFinish(s,s.turn);const i=s.turn===1?0:1,paid=s.paid.slice(),score=s.score.slice(),high=Math.max(...paid);
 const amount=raise?(m===1?bounds.min:m-3):high-paid[i];if(raise&&(amount<bounds.min||amount>bounds.max)||amount<0||amount>score[i])return null;paid[i]+=amount;score[i]-=amount;const acted=raise?[false,false]:s.acted.slice();acted[i]=true;let n={...s,paid,score,acted,pot:s.pot+amount,raises:s.raises+(raise?1:0),lastRaise:raise?Math.max(s.lastRaise||2,paid[i]-high):s.lastRaise,action:{by:s.turn,kind:raise?(high?"レイズ":"ベット"):amount?"コール":"チェック",amount},turn:-s.turn};
 if(paid[0]===paid[1]&&(acted.every(Boolean)||score.some(x=>x===0))){if(s.street===3||score.some(x=>x===0))return pokerFinish(n);n={...n,street:s.street+1,paid:[0,0],acted:[false,false],raises:0,lastRaise:2,turn:-s.dealer};}return n;}
function pokerChoice(s,random,level){const i=s.turn===1?0:1,valid=pokerMoves(s),h=s.hands[i],board=pokerBoard(s),gap=Math.max(...s.paid)-s.paid[i];let equity;
 if(level==="easy")equity=random();else if(level==="normal"){const ranks=h.map(pokerRank),pair=ranks[0]===ranks[1];equity=board.length>=3?Math.min(.95,.25+pokerHand(bestPoker([...h,...board])).rank[0]*.15):pair?.65:(Math.max(...ranks)+Math.min(...ranks))/40+(pokerSuit(h[0])===pokerSuit(h[1])?.06:0);}
 else{const known=[...h,...board],unseen=Array.from({length:52},(_,j)=>j).filter(c=>!known.includes(c));let wins=0;for(let t=0;t<64;t++){const pool=unseen.slice(),draw=()=>{const k=Math.min(pool.length-1,Math.floor(random()*pool.length));return pool.splice(k,1)[0];},opp=[draw(),draw()],community=board.slice();while(community.length<5)community.push(draw());const v=pokerCompare(bestPoker([...h,...community]),bestPoker([...opp,...community]));wins+=(v+1)/2;}equity=wins/64;}
 if(valid.includes(2)&&gap>0&&equity<Math.max(.15,gap/(s.pot+gap)))return 2;if(valid.includes(1)&&equity>(level==="easy"?.8:level==="hard"?.62:.7)){const b=pokerRaiseBounds(s);return level==="easy"?1:3+Math.max(b.min,Math.min(b.max,b.gap+Math.floor(s.pot*(equity>.85?1:.5))));}return 0;}
const rules={reversi:{init:initReversi,moves:s=>revMoves(s.board,s.turn),play:revPlay,eval:revEval},four:{init:initFour,moves:s=>fourMoves(s.board),play:fourPlay,eval:fourEval},shogi:{init:initShogi,moves:shogiMoves,play:shogiPlay,eval:shogiEval},holdem:{init:initPoker,moves:pokerMoves,play:pokerPlay,eval:()=>0}};
function choose(game,s,random=Math.random,level="normal"){const rule=rules[game];if(!rule||s.winner!==null)return null;const p=s.turn,ms=rule.moves(s);if(!ms.length)return null;
 if(game==="holdem")return pokerChoice(s,random,level);
 if(level==="easy"){if(game==="four"&&random()<.65){const win=ms.find(m=>rule.play(s,m).winner===p);if(win!==undefined)return win;}return ms[Math.min(ms.length-1,Math.floor(random()*ms.length))];}
 const cache=new WeakMap(),step=game==="shogi"?(n,m)=>shogiPlayKnown(n,m,cache):rule.play;
 const moveList=n=>cache.get(n)||rule.moves(n);
 const priority=(n,m)=>game==="four"?4-Math.abs(m-3):game==="reversi"?([0,7,56,63].includes(m)?100:([9,14,49,54].includes(m)?-10:0)):((n.board[m.to]?value[n.board[m.to].t]*10:0)+(m.promote?5:0)+(m.drop?0:1));
 const ordered=(n,moves)=>moves.slice().sort((a,b)=>priority(n,b)-priority(n,a));
 const hard=level==="hard",root=ordered(s,ms);let nodes=0,aborted=false,pick=root[0];
 const budget=game==="shogi"?(hard?2200:900):game==="reversi"?(hard?6200:1300):(hard?22000:1800);
 const evaluate=n=>rule.eval(n,p);
 const search=(n,d,alpha,beta)=>{if(++nodes>budget){aborted=true;return 0;}if(n.winner!==null)return n.winner*p*100000*(d+1);if(!d)return evaluate(n);const max=n.turn===p;let best=max?-Infinity:Infinity;for(const m of ordered(n,moveList(n))){const next=step(n,m);if(!next)continue;const q=search(next,d-1,alpha,beta);if(aborted)return 0;if(max){best=Math.max(best,q);alpha=Math.max(alpha,best);}else{best=Math.min(best,q);beta=Math.min(beta,best);}if(beta<=alpha)break;}return Number.isFinite(best)?best:evaluate(n);};
 const depth=game==="four"?(hard?8:3):game==="reversi"?(hard?(s.board.filter(x=>!x).length<=10?10:5):2):(hard?4:2);
 // Reuse the best root score as alpha; keep only fully completed iterative depths.
 let candidates=root.map(m=>({m,n:step(s,m),tie:random()})).filter(x=>x.n);
 candidates.sort((a,b)=>priority(s,b.m)-priority(s,a.m)||b.tie-a.tie);
 for(let d=1;d<=depth;d++){let best=-Infinity,chosen=pick;for(const x of candidates){const v=search(x.n,d-1,best,Infinity);if(aborted)break;if(v>best){best=v;chosen=x.m;}x.score=v;}if(aborted)break;pick=chosen;candidates.sort((a,b)=>b.score-a.score);if(best>=100000)break;}return pick;}
// Compare all legal moves at the same fully evaluated search depth, after the game.
function analyze(game,s,actual){
 if(!["reversi","four","shogi"].includes(game)||s.winner!==null)return null;
 const rule=rules[game],p=s.turn,ms=rule.moves(s),same=(a,b)=>game==="shogi"?equalMove(a,b||{}):a===b;
 if(!ms.some(m=>same(m,actual)))return null;
 const cache=new WeakMap(),step=game==="shogi"?(n,m)=>shogiPlayKnown(n,m,cache):rule.play;
 let nodes=0,stop=false,last=null;const budget=game==="shogi"?1800:game==="reversi"?4500:7000,limit=game==="shogi"?3:game==="reversi"?4:5;
 const search=(n,d,a,b)=>{if(++nodes>budget){stop=true;return 0;}if(n.winner!==null)return n.winner*p*(100000+d);if(!d)return rule.eval(n,p);const max=n.turn===p;let v=max?-Infinity:Infinity;for(const m of cache.get(n)||rule.moves(n)){const q=step(n,m);if(!q)continue;const x=search(q,d-1,a,b);if(stop)return 0;if(max){v=Math.max(v,x);a=Math.max(a,v);}else{v=Math.min(v,x);b=Math.min(b,v);}if(b<=a)break;}return Number.isFinite(v)?v:rule.eval(n,p);};
 const candidates=ms.map(m=>({m,s:step(s,m)})).filter(x=>x.s);
 for(let depth=1;depth<=limit;depth++){const all=[];for(const c of candidates){const score=search(c.s,depth-1,-Infinity,Infinity);if(stop)break;all.push({move:c.m,score});}if(stop)break;all.sort((a,b)=>b.score-a.score);const played=all.find(x=>same(x.move,actual)),best=all[0];last={best:best.move,actual:played.move,bestScore:best.score,actualScore:played.score,depth,quality:best.score-played.score<=1e-8?"best":best.score-played.score<(game==="shogi"?1:game==="reversi"?12:25)?"close":"improve"};}
 return last;
}
const api={analyze,rules,flips,revMoves,revPlay,fourMoves,fourPlay,targets,checked,shogiMoves,shogiPlay,applyShogi,choose,names,posKey,pokerDeck,pokerHand,pokerCompare,pokerRank,pokerSuit,pokerStrength,bestPoker,pokerBoard,pokerMoves,pokerRaiseAmount,pokerRaiseBounds,initPoker,pokerPlay};if(typeof module==="object"&&module.exports)module.exports=api;else root.BoardRules=api;
})(typeof window!=="undefined"?window:globalThis);


