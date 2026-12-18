const {test}=require('node:test'),a=require('node:assert/strict'),D=require('../shared/party-dice');
const create=(names=['A','B','C'],spill=false,cycles=1)=>D.chinCreate(names,{cycles,spill});
const roll=(s,d,spill=false)=>D.playAction(s,{type:'roll',dice:d,spill});
const confirm=s=>D.playAction(s,{type:'commit'});
const advance=s=>D.playAction(s,{type:'advance'});
test('216 outcomes and all role comparisons: equal strength always parent, no cumulative score',()=>{
 const roles=[];for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++){const h=D.chinHand([i,j,k]);a.deepEqual(h,D.chinHand([k,i,j]));roles.push(h);}
 for(const p of roles)for(const c of roles){const r=D.chinCompare(p,c);a.equal(r.parentWins,p.rank>=c.rank);a.equal(r.tie,p.rank===c.rank);a.ok([1,2,3,5].includes(r.multiplier));}
 a.equal(D.chinCompare(D.chinHand([2,2,2]),D.chinHand([6,6,6])).parentWins,true);
 a.equal(D.chinCompare(D.chinHand([1,1,1]),D.chinHand([1,2,3])).multiplier,5);
 a.equal(D.chinCompare(D.chinHand([1,2,3]),D.chinHand([1,1,6])).multiplier,2);
 a.equal('scores' in create(),false);
});
test('parent session resets results, rotates across all seats and ends only after full cycle',()=>{for(let n=2;n<=8;n++){let s=create(Array.from({length:n},(_,i)=>'P'+i));for(let p=0;p<n;p++){a.equal(s.parent,p);for(let j=0;j<n;j++){a.equal(s.turn,(p+j)%n);s=confirm(roll(s,[2,2,6]));a.ok(D.valid(s,'chinchiro'));}a.equal(s.phase,'summary');a.equal(s.results.length,n-1);a.ok(s.results.every(r=>r.parentWins&&r.tie));a.equal(roll(s,[1,1,1]),null);const previous=s;s=advance(s);a.ok(D.valid(s,'chinchiro'));a.deepEqual(D.playAction(s,{type:'undo'}),previous);if(p<n-1){a.equal(s.results.length,0);a.ok(s.hands.every(h=>h===null));}}a.equal(s.finished,true);}});
test('no eye up to three throws, undo never rerolls, forged match rejected',()=>{let s=create();for(let i=0;i<3;i++){s=roll(s,[1,3,5]);a.equal(s.pending.ready,i===2);}a.equal(roll(s,[1,1,1]),null);const next=confirm(s);a.deepEqual(D.playAction(next,{type:'undo'}),s);a.equal(D.valid({...next,parent:2},'chinchiro'),false);});
test('optional rare spill generated only when enabled, immediately loses to every normal role',()=>{const off=create(),on=create(['A','B'],true);a.equal(roll(off,[1,1,1],true),null);a.equal(D.randomRoll(off,'roll',()=>0).spill,false);a.equal(D.randomRoll(on,'roll',()=>.001).spill,true);a.equal(D.randomRoll(on,'roll',()=>.002).spill,false);const s=roll(on,[1,1,1],true);a.equal(s.pending.kind,'spill');a.equal(s.pending.ready,true);a.ok(D.valid(s,'chinchiro'));for(const d of [[1,2,3],[1,3,5],[6,6,6]])a.equal(D.chinCompare(s.pending,D.chinHand(d)).parentWins,false);});
test('optional child wins are no penalty, all parent wins and ties remain unchanged',()=>{
 const roles=[];for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)for(let k=1;k<=6;k++)roles.push(D.chinHand([i,j,k]));roles.push(D.chinHand([1,1,1],true));
 for(const p of roles)for(const c of roles){const normal=D.chinCompare(p,c),optional=D.chinCompare(p,c,true);a.deepEqual(optional,{...normal,multiplier:normal.parentWins?normal.multiplier:0});}
 let s=D.chinCreate(['A','B','C'],{cycles:1,spill:false,childWinNoPenalty:true});s=confirm(roll(s,[2,2,4]));s=confirm(roll(s,[1,1,1]));a.equal(s.results[0].multiplier,0);a.equal(s.results[0].parentWins,false);s=confirm(roll(s,[3,3,4]));a.equal(s.results[1].multiplier,1);a.equal(s.results[1].tie,true);a.ok(D.valid(s,'chinchiro'));a.equal(D.valid({...s,results:[{...s.results[0],multiplier:5},s.results[1]]},'chinchiro'),false);
 a.deepEqual(D.playAction(advance(s),{type:'undo'}),s);a.equal(advance(s).options.childWinNoPenalty,true);a.equal(advance(s).results.length,0);
 a.deepEqual(D.chinCreate(['A','B'],{cycles:1,spill:false,childWinNoPenalty:false}),create(['A','B']));a.equal(D.chinCreate(['A','B'],{cycles:1,spill:false,childWinNoPenalty:'yes'}),null);
});
