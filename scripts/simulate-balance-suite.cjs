/* Fixed-seed simulations of the actual game functions, not production data. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function slice(h,a,b){const i=h.indexOf(a),j=h.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return h.slice(i,j);}
let seed=20261216;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const math=Object.create(Math);math.random=rng;
const choice=a=>a[Math.floor(rng()*a.length)],sample=(a,n)=>{const x=a.slice();for(let i=0;i<n;i++){const j=i+Math.floor(rng()*(x.length-i));[x[i],x[j]]=[x[j],x[i]];}return x.slice(0,n);};
const round=x=>+x.toFixed(2);
function partyWorld(file,n){
 const h=read(file),timers=[],c={Math:math,S:null,conf:{},TSEL:[],PSEL:null,SEL:[],NET:{me:'0',members:Array.from({length:n},(_,i)=>({id:String(i),n:'P'+i}))},FR:{id:'ABCDEF'},COLORS:Array(n).fill('#123456'),HOST:()=>true,GUEST:()=>false,UX:{uid:()=>String(rng())},names(){return c.NET.members.map(m=>m.n)},saveState(){},show(){},render(){},fxAll(){},sfx(){},recEnd(){},coverSet(){},coverMine(){},coverStart(){},coverPick(){},coverAll(){},buzz(){},toast(){},esc:String,document:{querySelector:()=>null},setTimeout:f=>timers.push(f)};
 c.flush=()=>{for(let i=0;timers.length&&i<100;i++)timers.shift()();assert.equal(timers.length,0);};vm.createContext(c);
 if(file==='bappai.html'){
  vm.runInContext(slice(h,'const REC=','function applyRec')+'\nthis.rec=REC;'+slice(h,'/* game state */','const chip=')+slice(h,'function hostAct(id,m)','function fxAll')+slice(h,'function judge()','function endHTML()'),c);
 }else vm.runInContext(slice(h,'const rec=n','let conf=')+'\nthis.rec=rec;'+slice(h,'/* game */','function show()')+slice(h,'function hostAct(id,m)','function fxAll')+slice(h,'function advance(s)','function endHTML()'),c);
 return c;
}
function act(c,i,m){const S=c.S;c.hostAct(String(i),{matchId:S.uid,phase:S.phase,round:S.round,moves:S.moves,...m});c.flush();}
function bappai(n,rotating){
 const c=partyWorld('bappai.html',n),[tags,laps,goal,traps,out]=c.rec[n];Object.assign(c.conf,{mode:'personal',tags,laps,goal,traps,out,instant:true,allSafe:false,steal:false,best:true});
 const N=600,w=Array(n).fill(0),cup=Array(n).fill(0);let turns=0;
 for(let j=0;j<N;j++){c.newGame(rotating?j%n:0);while(!c.S.end){const S=c.S,available=S.tags.map((t,i)=>t.used?-1:i).filter(i=>i>=0);
   act(c,S.setter,{a:'traps',v:sample(available,S.trapN)});for(const i of S.choosers){const opts=available.filter(k=>!S.players[i].used.includes(k));act(c,i,{a:'pick',k:choice(opts)});}act(c,0,{a:'judge'});turns++;if(!S.end)act(c,0,{a:'next'});
  }for(const i of c.S.end.w)w[i]+=1/c.S.end.w.length;c.S.players.forEach((p,i)=>cup[i]+=p.cups);}
 return {n,games:N,rotating,meanTurns:round(turns/N),winPct:w.map(x=>round(100*x/N)),cupAvg:cup.map(x=>round(x/N)),gap:round(100*(Math.max(...w)-Math.min(...w))/N)};
}
function jirai(n,random){
 const c=partyWorld('jirai.html',n),conf=c.rec(n);Object.assign(c.conf,conf,{ownSafe:true,showOwner:false,random});const N=600,end=Array(n).fill(0),cup=Array(n).fill(0);let turns=0;
 for(let j=0;j<N;j++){c.newGame(random?0:j%n);const S=c.S;for(let i=0;i<n;i++)act(c,i,{a:'mines',v:sample(Array.from({length:S.end-2},(_,i)=>i+2),S.M)});
  while(!S.end_){const i=S.order[S.moves%n],s=Math.min(1+Math.floor(rng()*3),S.end-S.cur);act(c,i,{a:'step',s});turns++;}end[S.end_.loser]++;S.players.forEach((p,i)=>cup[i]+=p.cups);}
 return {n,games:N,random,meanTurns:round(turns/N),finishPct:end.map(x=>round(100*x/N)),cupAvg:cup.map(x=>round(x/N))};
}
function maxi(){
 const h=read('index.html'),c={Math:math};vm.createContext(c);vm.runInContext(slice(h,'const ENG=','if(typeof module')+'\nthis.E=ENG;',c);const E=c.E,rows=[];
 for(const rule of ['std','even'])for(const level of ['easy','mid','hard','master'])for(const side of ['A','B']){
 const N=600;let win=0,turns=0;for(let j=0;j<N;j++){let a=['60','110','X','150',rule==='even'?'40':'80'].sort(),b=['80','120','K','150','90'].sort(),w=0,l=0,end;
 // Same opponent for all levels: attempts to counter the strongest available card, without seeing the actual CPU choice.
 while(a.length&&w<3&&l<3){const own=side==='A'?a:b,opp=side==='A'?b:a,strong=own.slice().sort((p,q)=>E.strength(q)-E.strength(p))[0];
 const val=x=>side==='A'?1-E.childV(a,b,w,l,'classic',strong,x):E.childV(a,b,w,l,'classic',x,strong);const best=Math.max(...opp.map(val)),human=choice(opp.filter(x=>Math.abs(val(x)-best)<1e-9));
 const cpu=E.cpuCode(level,side,a,b,w,l,'classic',human);const ca=side==='A'?cpu:human,cb=side==='A'?human:cpu,r=E.cmp(ca,cb);assert.ok(a.includes(ca)&&b.includes(cb));a=E.rm(a,ca);b=E.rm(b,cb);turns++;if(r==='KA'||r==='KB'){end=r[1];break;}w+=r==='A';l+=r==='B';}
 end=end||(w>l?'A':'B');win+=end===side;}
 rows.push({rule,level,side,games:N,winPct:round(win*100/N),meanTurns:round(turns/N)});
 }return rows;
}
function salary(){
 const h=read('salary.html'),c={Math:math};vm.createContext(c);vm.runInContext(slice(h,'const SF=','if(typeof module')+'\nthis.E=SF;',c);const E=c.E;E.setRng(rng);const rows=[];
 // Identical teams, opposite sides swapped on alternate fights. Isolate CPU decision-making from rarity differences.
 for(let lv=0;lv<=4;lv++){const N=200;let win=0,draw=0,turns=0,timeout=0;
 for(let i=0;i<N;i++){const t=Array.from({length:3},()=>E.newChar('SR')),other=JSON.parse(JSON.stringify(t));other.forEach(x=>x.id+='-b');const side=i%2,bt=E.newBattle(t,other);
 while(!bt.end){const k=[E.cpuPick(bt,0,side===0?lv:0),E.cpuPick(bt,1,side===1?lv:0)];assert.ok(k.every((v,s)=>E.valid(E.cur(bt,s)).concat(E.swaps(bt,s)).includes(v)));E.resolve(bt,k[0],k[1]);assert.ok(bt.t<=100);assert.ok(bt.teams.flat().every(x=>Number.isFinite(x.hp)&&x.hp>=0));}
 win+=bt.end.w===side;draw+=bt.end.w===-1;turns+=bt.t;timeout+=bt.log.some(x=>x.ev.some(e=>e.txt?.startsWith('時間切れ！')));}
 rows.push({lv,games:N,winPct:round(win*100/N),drawPct:round(draw*100/N),meanTurns:round(turns/N),timeoutPct:round(timeout*100/N)});
 }return rows;
}
const nums=[2,3,4,5,6,7,8,9,10,11];
const modes=process.argv.slice(2);const which=k=>!modes.length||modes.includes(k);
const result={};if(which('bappai'))result.bappai=nums.flatMap(n=>[bappai(n,false),bappai(n,true)]);
if(which('jirai'))result.jirai=nums.flatMap(n=>[jirai(n,false),jirai(n,true)]);
if(which('maxi'))result.maxi=maxi();if(which('salary'))result.salary=salary();
console.log(JSON.stringify(result,null,2));
