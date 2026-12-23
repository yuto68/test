'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const R=require('../shared/board-rules'),O=require('../shared/board-online'),T=require('../shared/holdem-table'),D=require('../shared/party-dice'),N=require('../shared/number-merge');
const seedRng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const pick=(xs,r)=>xs[Math.floor(r()*xs.length)];
const plain=v=>JSON.parse(JSON.stringify(v));
const slice=(h,x,y)=>{const i=h.indexOf(x),j=h.indexOf(y,i+1);a.ok(i>=0&&j>i,x);return h.slice(i,j);};
const read=f=>fs.readFileSync(require.resolve('../'+f),'utf8');

for(const game of ['four','reversi','shogi'])for(const level of ['easy','normal','hard','local'])test(game+' '+level+' full match from opening to result, replay and terminal moves',()=>{
 const rule=R.rules[game];
 for(const cpuSide of level==='local'?[0]:[1,-1]){
  const rng=seedRng(100+cpuSide),log=[];let s=rule.init(19);
  while(s.winner===null&&log.length<1500){
   const m=s.turn===cpuSide?R.choose(game,s,rng,level):pick(rule.moves(s),rng);
   const next=rule.play(s,m);a.ok(next,game+' '+level+' '+log.length);log.push(m);s=next;
  }
  a.notEqual(s.winner,null,game+' '+level+' never settled');a.ok([1,-1,0].includes(s.winner));
  a.deepEqual(O.replay(R.rules,game,19,log),s);a.equal(rule.play(s,rule.moves(s)[0]),null);
 }
});
for(const level of ['easy','normal','hard','local'])test('holdem '+level+' complete five-hand or elimination matches at every table size',()=>{
 for(let n=2;n<=8;n++){
  const rng=seedRng(45+n),players=Array.from({length:n},(_,i)=>({id:'p'+i,name:'P'+i,cpu:level!=='local'&&i>0}));let s=T.init(players,123+n,n-1),steps=0;
  while(!s.matchOver&&steps++<1800){
   for(let i=0;i<n;i++)a.ok(T.validView(T.view(s,i),i),n+' '+level+' '+s.phase);
   if(s.phase==='result'){a.equal(T.sum(s.stacks),100*n);s=T.next(s);continue;}
   const seat=s.turn,l=T.legal(s,seat),m=players[seat].cpu?T.choose(s,seat,level,rng):rng()<.12&&l.raise?{type:'raise',amount:l.raise.min}:{type:'call'};
   s=T.play(s,seat,m);a.ok(s);
  }
  a.ok(s.matchOver,n+' '+level);a.equal(s.phase,'result');a.equal(T.sum(s.stacks),n*100);
  a.equal(T.next(s),null);a.ok(s.stacks.every(x=>Number.isInteger(x)&&x>=0));
 }
});
const mh=read('maxi.html'),mr=seedRng(12),mctx={Math:Object.assign(Object.create(Math),{random:mr})};
vm.createContext(mctx);vm.runInContext(slice(mh,'const ENG=','if(typeof module')+slice(mh,'const ORDER=','const POOL=')+slice(mh,'const POOL=','const CARD=')+slice(mh,'const codeOf=','const nm=')+'\nthis.engine=ENG;this.classic=CLASSIC;this.order=ORDER;this.pool=POOL;this.code=codeOf;',mctx);
for(const level of ['easy','mid','hard','master','local'])test('maxi '+level+' all rules, draft selections and both seats reach match results',()=>{
 const E=mctx.engine,code=mctx.code;
 for(const kind of ['classic','draft'])for(const rule of ['std','even'])for(const cpuSide of level==='local'?['none']:['A','B']){
  let A=[],B=[],pool=Array.from(mctx.pool);
  if(kind==='classic'){A=Array.from(mctx.classic.A);B=Array.from(mctx.classic.B);}
  else for(let k=0;k<10;k++){
   const who=mctx.order[k],own=who==='A'?A:B;
   const c=who===cpuSide?E.cpuDraft(level,k,A.map(x=>code(x,rule)).sort(),B.map(x=>code(x,rule)).sort(),pool.map(x=>code(x,rule)).sort(),mctx.order):code(pick(pool,mr),rule);
   const id=pool.find(x=>code(x,rule)===c);a.ok(id);own.push(id);pool.splice(pool.indexOf(id),1);
  }
  a.equal(A.length,5);a.equal(B.length,5);a.equal(new Set([...A,...B]).size,10);
  let w=0,l=0,winner=null;
  for(let k=0;k<5&&!winner;k++){
   const ca=A.map(x=>code(x,rule)).sort(),cb=B.map(x=>code(x,rule)).sort();
   let x=pick(A,mr),y=pick(B,mr);
   if(cpuSide==='A'){const c=E.cpuCode(level,'A',ca,cb,w,l,kind,code(y,rule));x=A.find(x=>code(x,rule)===c);}
   if(cpuSide==='B'){const c=E.cpuCode(level,'B',ca,cb,w,l,kind,code(x,rule));y=B.find(y=>code(y,rule)===c);}
   a.ok(x&&y,level+' '+kind);const res=E.cmp(code(x,rule),code(y,rule));
   A.splice(A.indexOf(x),1);B.splice(B.indexOf(y),1);
   if(res==='KA'||res==='KB')winner=res[1];else{w+=res==='A';l+=res==='B';if(w===3||l===3||!A.length)winner=w>l?'A':w<l||kind==='classic'?'B':'D';}
  }a.ok(['A','B','D'].includes(winner));
 }
});
test('chinchiro all player counts and parent cycle counts, spills and penalty options finish and reload',()=>{
 for(let n=2;n<=8;n++)for(const cycles of [1,3,5,10])for(const spill of [false,true])for(const childWinNoPenalty of [false,true]){
  const rng=seedRng(n*cycles),names=Array.from({length:n},(_,i)=>'P'+i);let s=D.chinCreate(names,{cycles,spill,childWinNoPenalty}),turns=0;
  while(!s.finished&&turns++<n*n*cycles*5+n*cycles){
   const m=s.phase==='summary'?{type:'advance'}:s.pending?.ready?{type:'commit'}:D.randomRoll(s,'roll',rng);s=D.playAction(s,m);a.ok(s);
  }a.ok(s.finished);a.equal(s.log.length,n*n*cycles);a.ok(D.valid(plain(s),'chinchiro'));
 }
});
test('sugoroku all board sizes, themes, individual and team matches finish, replay validates terminal saves',()=>{
 for(const size of [20,30,40,50,60])for(const theme of ['standard','year','random'])for(const teams of [false,true])for(const exact of [false,true]){
  const seed=size+Number(teams)*3+Number(exact)*5,r=seedRng(seed),names=['A','B','C','D'];let s=D.advancedCreate(names,{size,theme,seed,custom:['QA'],exact,catchup:true,missions:true,zone:true,teams}),turns=0;
  while(!s.finished&&turns++<1000){
   s=D.playAction(s,D.randomRoll(s,'roll',r));a.ok(s);if(s.pending.choice)s=D.playAction(s,{type:'choice',value:s.pending.id==='route'?'safe':'skip'});
   if(s.pending.needsRule)s=D.playAction(s,{type:'rule',value:'QA'});if(s.pending.needsTarget)s=D.playAction(s,{type:'target',value:(s.turn+1)%s.names.length});
   s=D.playAction(s,{type:'commit'});a.ok(s);
  }a.ok(s.finished,JSON.stringify({size,theme,teams,exact,turns}));a.ok(s.positions.every(x=>x>=0&&x<=size));a.ok(D.valid(plain(s),'sugoroku'));
 }
});
test('2048 seeded games finish naturally, final record and saved board restore',()=>{
 for(let j=0;j<20;j++){const r=seedRng(j+100);let s=N.fresh(0,r),moves=0;while(!N.gameOver(s.board)&&moves++<10000){const d=['up','down','left','right'].filter(d=>N.move(s.board,d).changed);const x=N.advance(s,pick(d,r),r);a.ok(x.changed);s=x.state;}a.ok(N.gameOver(s.board));a.deepEqual(N.restore(JSON.stringify(s)),s);}
});
