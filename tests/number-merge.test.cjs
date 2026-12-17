const {test}=require('node:test'),assert=require('node:assert/strict'),g=require('../shared/number-merge.js');
const board=(...a)=>a.concat(Array(16-a.length).fill(0));
test('merge each pair only once and preserve order',()=>{
 for(const [input,out,gain] of [[[2,2,2,2],[4,4,0,0],8],[[2,2,4,0],[4,4,0,0],4],[[4,0,4,8],[8,8,0,0],8],[[0,0,2,2],[4,0,0,0],4],[[2,4,8,16],[2,4,8,16],0]])assert.deepEqual(g.mergeLine(input),{line:out,score:gain});
});
test('all four directions and nonmutating rules',()=>{
 const before=board(2,2,4,0,2,0,4,0);assert.deepEqual(g.move(before,'left').board,board(4,4,0,0,2,4));assert.deepEqual(g.move(before,'right').board,board(0,0,4,4,0,0,2,4));assert.deepEqual(g.move(before,'up').board,board(4,2,8,0));assert.deepEqual(g.move(before,'down').board,[0,0,0,0,0,0,0,0,0,0,0,0,4,2,8,0]);assert.deepEqual(before,board(2,2,4,0,2,0,4,0));
});
test('fresh game generates two distinct tiles and preserves best',()=>{const s=g.fresh(90,()=>0);assert.equal(s.board.filter(Boolean).length,2);assert.equal(s.best,90);assert.equal(s.score,0);assert.equal(s.won,false)});
test('valid moves spawn exactly once, invalid moves never spawn',()=>{
 const s={board:board(2),score:0,best:15,won:false};let calls=0;const rng=()=>{calls++;return 0;};
 assert.strictEqual(g.advance(s,'left',rng).state,s);assert.equal(calls,0);
 const t=g.advance(s,'right',rng);assert.equal(calls,2);assert.equal(t.state.board.filter(Boolean).length,2);assert.equal(t.state.best,15);
});
test('win milestone triggers once, play continues, best persists',()=>{
 const s={board:board(1024,1024),score:100,best:100,won:false};const t=g.advance(s,'left',()=>0);assert.equal(t.state.score,2148);assert.equal(t.state.best,2148);assert.equal(t.wonNow,true);assert.equal(t.state.won,true);assert.equal(g.gameOver(t.state.board),false);assert.equal(g.advance(t.state,'down',()=>0).wonNow,false);
});
test('no moves on full alternating board; adjacent merge and free slots still playable',()=>{
 const dead=[2,4,2,4,4,2,4,2,2,4,2,4,4,2,4,2];assert.equal(g.gameOver(dead),true);assert.equal(g.gameOver([...dead.slice(0,15),4]),false);assert.equal(g.gameOver([...dead.slice(0,15),0]),false);
});
test('restore validates state, JSON and score, and preserves best',()=>{
 const s=g.fresh(100,()=>.99);assert.deepEqual(g.restore(JSON.stringify(s)),s);for(const v of [null,'bad',{...s,board:[1]},{...s,board:board(3)},{...s,board:board()},{...s,score:-1},{...s,best:NaN},{...s,won:0}])assert.equal(g.restore(v),null);assert.equal(g.restore({...s,score:200}).best,200);
});
test('randomized games preserve tile-sum accounting, score and power-of-two invariants',()=>{
 let seed=87654;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);for(let game=0;game<40;game++){let s=g.fresh(0,rnd);for(let turn=0;turn<400&&!g.gameOver(s.board);turn++){const r=g.advance(s,['left','right','up','down'][Math.floor(rnd()*4)],rnd);if(r.changed){const delta=r.state.board.reduce((a,b)=>a+b,0)-s.board.reduce((a,b)=>a+b,0);assert.ok(delta===2||delta===4);assert.equal(r.state.score,s.score+r.gain);assert.ok(r.state.board.every(n=>n===0||Number.isInteger(Math.log2(n))));assert.ok(r.state.best>=r.state.score);}s=r.state;}}
});
