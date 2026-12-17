/* Multiplayer no-limit hold'em, virtual chips only, host authoritative. */
(function(root){"use strict";
const R=typeof module==="object"&&module.exports?require("./board-rules"):root.BoardRules;
const range=n=>Array.from({length:n},(_,i)=>i),sum=a=>a.reduce((x,y)=>x+y,0);
const nextSeat=(s,start,pred)=>{for(let i=1;i<=s.players.length;i++){const j=(start+i)%s.players.length;if(pred(j))return j;}return -1;};
const live=(s,i)=>!s.folded[i],canAct=(s,i)=>live(s,i)&&s.stacks[i]>0;
const board=s=>s.community||[s.deck[2*s.players.length+1],s.deck[2*s.players.length+2],s.deck[2*s.players.length+3],s.deck[2*s.players.length+5],s.deck[2*s.players.length+7]].slice(0,[0,3,4,5][s.street]);
function init(players,seed,dealer=0){if(!Array.isArray(players)||players.length<2||players.length>8)throw Error("2〜8人");return begin({players:players.map(p=>({...p})),seed:seed>>>0,stacks:players.map(()=>100),hand:0,dealer:(dealer+players.length-1)%players.length,last:null,seq:0});}
function begin(old){const n=old.players.length,stacks=old.stacks.slice(),dealer=nextSeat(old,old.dealer,i=>stacks[i]>0),deck=R.pokerDeck(old.seed,old.hand),hands=range(n).map(i=>stacks[i]>0?[deck[i],deck[i+n]]:[null,null]),folded=stacks.map(x=>x===0),paid=range(n).map(()=>0),total=paid.slice();
 const active=folded.filter(x=>!x).length,sb=active===2?dealer:nextSeat(old,dealer,i=>!folded[i]),bb=nextSeat(old,sb,i=>!folded[i]);for(const [i,chip] of [[sb,1],[bb,2]]){let a=Math.min(chip,stacks[i]);stacks[i]-=a;paid[i]=total[i]=a;}
 const s={...old,stacks,dealer,deck,hands,folded,paid,total,acted:range(n).map(()=>null),street:0,lastRaise:2,phase:"play",turn:-1,action:null,matchOver:false,sb,bb};return advance(s,bb);}
function high(s){return Math.max(...s.paid,s.street===0&&s.stacks.filter((_,i)=>canAct(s,i)).length>=2?2:0);}
function bounds(s,i=s.turn){if(s.phase!=="play"||i<0||!canAct(s,i))return null;const h=high(s),gap=h-s.paid[i],opponentMax=Math.max(0,...s.stacks.map((x,j)=>j!==i&&canAct(s,j)?x+s.paid[j]:0)),max=Math.min(s.stacks[i],opponentMax-s.paid[i]);if(max<=gap||(s.acted[i]!==null&&h-s.acted[i]<s.lastRaise))return null;return {min:Math.min(max,gap+s.lastRaise),max,gap};}
function legal(s,i=s?.turn){if(!s||s.phase!=="play"||i!==s.turn||i<0||!canAct(s,i))return null;return {call:Math.min(s.stacks[i],high(s)-s.paid[i]),fold:high(s)>s.paid[i],raise:bounds(s,i)};}
function compare(a,b){return R.pokerCompare(a,b);}
function settle(s){const n=s.players.length,remaining=range(n).filter(i=>live(s,i)),showdown=remaining.length>1,community=showdown?board({...s,street:3}):board(s),best=range(n).map(i=>showdown&&live(s,i)?R.bestPoker([...s.hands[i],...community]):null),payout=range(n).map(()=>0),pots=[];
 const levels=[...new Set(s.total.filter(x=>x>0))].sort((a,b)=>a-b);let prev=0;
 for(const level of levels){const contributors=range(n).filter(i=>s.total[i]>=level),chip=(level-prev)*contributors.length,eligible=contributors.filter(i=>live(s,i));prev=level;let winners=[];
  if(contributors.length===1)winners=contributors;else if(!eligible.length)winners=contributors;else if(!showdown)winners=remaining;else for(const i of eligible){if(!winners.length||compare(best[i],best[winners[0]])>0)winners=[i];else if(compare(best[i],best[winners[0]])===0)winners.push(i);}
  winners.sort((a,b)=>(a-s.dealer+n-1)%n-(b-s.dealer+n-1)%n);const each=Math.floor(chip/winners.length);winners.forEach((i,j)=>payout[i]+=each+(j<chip%winners.length?1:0));pots.push({amount:chip,winners,refund:contributors.length===1});}
 const stacks=s.stacks.map((x,i)=>x+payout[i]),matchOver=s.hand+1>=5||stacks.filter(x=>x>0).length<2;
 return {...s,stacks,phase:"result",turn:-1,matchOver,last:{community,hands:s.hands.map((h,i)=>showdown&&live(s,i)?h.slice():[null,null]),best,payout,pots,showdown},seq:s.seq+1};}
function advance(s,from){const remaining=range(s.players.length).filter(i=>live(s,i));if(remaining.length===1)return settle(s);
 const act=remaining.filter(i=>canAct(s,i)),h=high(s),need=i=>canAct(s,i)&&(s.paid[i]<h||s.acted[i]===null);
 if(act.length===0||(act.length===1&&s.paid[act[0]]>=h))return settle(s);
 const j=nextSeat(s,from,need);if(j>=0)return {...s,turn:j};
 if(s.street===3)return settle(s);const n={...s,street:s.street+1,paid:s.paid.map(()=>0),acted:s.acted.map(()=>null),lastRaise:2};return advance(n,s.dealer);}
function play(s,i,move){const l=legal(s,i);if(!l||!move||typeof move!=="object")return null;const {type,amount}=move;if(!["call","fold","raise"].includes(type))return null;
 if(type==="fold"&&!l.fold||type==="raise"&&(!l.raise||!Number.isInteger(amount)||amount<l.raise.min||amount>l.raise.max))return null;
 const stacks=s.stacks.slice(),paid=s.paid.slice(),total=s.total.slice(),folded=s.folded.slice(),acted=s.acted.slice(),h=high(s);let lastRaise=s.lastRaise,delta=0;
 if(type==="fold")folded[i]=true;else{delta=type==="raise"?amount:l.call;stacks[i]-=delta;paid[i]+=delta;total[i]+=delta;if(type==="raise"&&paid[i]-h>=lastRaise)lastRaise=paid[i]-h;acted[i]=Math.max(h,paid[i]);}
 return advance({...s,stacks,paid,total,folded,acted,lastRaise,action:{by:i,type:type==="call"&&!delta?"check":type==="raise"&&!h?"bet":type,amount:delta},seq:s.seq+1},i);}
function next(s){if(s.phase!=="result"||s.matchOver)return null;return begin({...s,hand:s.hand+1,seq:s.seq+1});}
function view(s,i){return {players:s.players.map(p=>({id:p.id,name:p.name,cpu:!!p.cpu})),stacks:s.stacks.slice(),hand:s.hand,dealer:s.dealer,sb:s.sb,bb:s.bb,folded:s.folded.slice(),paid:s.paid.slice(),total:s.total.slice(),street:s.street,lastRaise:s.lastRaise,phase:s.phase,turn:s.turn,action:s.action,matchOver:s.matchOver,seq:s.seq,community:s.phase==="result"?s.last.community:board(s),hands:s.hands.map((h,j)=>j===i?h.slice():s.phase==="result"?s.last.hands[j]:[null,null]),last:s.phase==="result"?s.last:null,legal:legal(s,i)};}
function validView(v,seat){
 const integer=(x,max=800)=>Number.isInteger(x)&&x>=0&&x<=max,card=x=>integer(x,51),vector=(a,n,f)=>Array.isArray(a)&&a.length===n&&a.every(f);
 if(!v||typeof v!=="object"||"deck" in v||"seed" in v||!Array.isArray(v.players))return false;const n=v.players.length,idx=i=>integer(i,n-1);
 if(n<2||n>8||!idx(seat)||!vector(v.players,n,p=>p&&typeof p.id==="string"&&p.id.length<=32&&typeof p.name==="string"&&p.name.length<=40&&typeof p.cpu==="boolean")||new Set(v.players.map(p=>p.id)).size!==n||!integer(v.hand,4)||!idx(v.dealer)||!idx(v.sb)||!idx(v.bb)||!integer(v.street,3)||!integer(v.seq,10000)||!["play","result"].includes(v.phase)||typeof v.matchOver!=="boolean"||!vector(v.stacks,n,x=>integer(x))||!vector(v.total,n,x=>integer(x))||!vector(v.paid,n,x=>integer(x))||!vector(v.folded,n,x=>typeof x==="boolean")||!vector(v.hands,n,h=>vector(h,2,c=>c===null||card(c)))||!Array.isArray(v.community)||![0,3,4,5].includes(v.community.length)||!v.community.every(card)||!integer(v.lastRaise)||v.lastRaise<2)return false;
 if(v.paid.some((x,i)=>x>v.total[i])||new Set(v.community).size!==v.community.length)return false;
 if(v.action!==null&&(!v.action||!idx(v.action.by)||!["call","check","raise","bet","fold"].includes(v.action.type)||!integer(v.action.amount)))return false;
 const exposed=[...v.community,...v.hands.flat().filter(x=>x!==null)];if(new Set(exposed).size!==exposed.length)return false;
 if(v.phase==="play"){if(v.matchOver||v.last!==null||!idx(v.turn)||v.folded[v.turn]||v.stacks[v.turn]===0||sum(v.stacks)+sum(v.total)!==100*n||v.community.length!==[0,3,4,5][v.street]||v.hands.some((h,i)=>i!==seat&&h.some(c=>c!==null)))return false;
 if(v.turn===seat){const l=v.legal;if(!l||!integer(l.call)||l.call>v.stacks[seat]||typeof l.fold!=="boolean")return false;if(l.raise!==null&&(!l.raise||!integer(l.raise.min)||!integer(l.raise.max)||!integer(l.raise.gap)||l.raise.min<1||l.raise.max<l.raise.min||l.raise.max>v.stacks[seat]||l.raise.min<=l.raise.gap))return false;}else if(v.legal!==null)return false;
 }else{const l=v.last;if(v.turn!==-1||v.legal!==null||sum(v.stacks)!==100*n||!l||!vector(l.payout,n,x=>integer(x))||sum(l.payout)!==sum(v.total)||!Array.isArray(l.pots)||l.pots.length>n||!l.pots.every(p=>p&&integer(p.amount)&&p.amount>0&&Array.isArray(p.winners)&&p.winners.length>0&&p.winners.every(idx)&&new Set(p.winners).size===p.winners.length&&typeof p.refund==="boolean")||sum(l.pots.map(p=>p.amount))!==sum(v.total)||!vector(l.hands,n,h=>vector(h,2,c=>c===null||card(c)))||!vector(l.best,n,h=>h===null||vector(h,5,card))||typeof l.showdown!=="boolean"||JSON.stringify(l.community)!==JSON.stringify(v.community))return false;
 if(l.hands.some((h,i)=>v.folded[i]&&h.some(c=>c!==null)||!l.showdown&&h.some(c=>c!==null)))return false;
 for(let i=0;i<n;i++){if(l.best[i]){if(!l.showdown||v.folded[i]||l.hands[i].some(c=>c===null)||l.best[i].some(c=>!l.community.includes(c)&&!l.hands[i].includes(c)))return false;}else if(l.showdown&&!v.folded[i])return false;}
 }return true;
}
function equity(s,i,random,samples){const h=s.hands[i],community=board(s),known=[...h,...community],unseen=range(52).filter(c=>!known.includes(c)),count=s.folded.filter(x=>!x).length-1;let wins=0;
 for(let t=0;t<samples;t++){const pool=unseen.slice(),draw=()=>pool.splice(Math.min(pool.length-1,Math.floor(random()*pool.length)),1)[0],b=community.slice();while(b.length<5)b.push(draw());const own=R.pokerStrength([...h,...b]);let tie=1,lose=false;for(let j=0;j<count;j++){const opp=R.pokerStrength([draw(),draw(),...b]);if(opp>own)lose=true;else if(opp===own)tie++;}if(!lose)wins+=1/tie;}return wins/samples;}
function choose(s,i,level="normal",random=Math.random){const l=legal(s,i);if(!l)return null;const pot=sum(s.total),odds=l.call/(pot+l.call||1),opponents=s.folded.filter(x=>!x).length-1;
 if(level==="easy"){const r=random();if(l.fold&&r<.18)return {type:"fold"};if(l.raise&&r>.86)return {type:"raise",amount:l.raise.min};return {type:"call"};}
 // Account for multiway split equity and current price to call, not just the category of the hand.
 const hard=level==="hard",eq=equity(s,i,random,hard?96:24),fair=1/(opponents+1),margin=hard?.025:.06;
 if(l.fold&&eq+margin<odds)return {type:"fold"};
 if(l.raise&&eq>Math.max(fair+.12,odds+.18,hard?.26:.38)){const b=l.raise,frac=eq>.75?.9:eq>fair+.30?.65:.35;return {type:"raise",amount:Math.min(b.max,Math.max(b.min,l.call+Math.floor(pot*frac)))};}
 return {type:"call"};}
const api={init,begin,play,next,view,board,legal,bounds,choose,settle,sum,validView};if(typeof module==="object"&&module.exports)module.exports=api;else root.HoldemTable=api;
})(typeof window!=="undefined"?window:globalThis);

