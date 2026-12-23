'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,playRound,copy,section}=require('../scripts/lib/league-fixture.cjs');

for(let level=0;level<5;level++)test('salary CPU Lv'+(level+1)+' fully resolves and settles one normal match',()=>{
 const g=fixture(undefined,12345+level);
 g.D.team=g.D.roster.slice(0,3).map(c=>c.id);
 const before=g.D.games, r=g.battle(true,level,false,true);
 assert.ok(r.turns>0&&r.turns<=450);assert.equal(g.D.games,before+1);assert.ok(Number.isFinite(r.pay));
});

function trained(g){for(const c of g.D.roster){for(const [k] of g.ctx.SF.STATS)c.st[k]=c.cap[k]=g.ctx.SF.capLimit(c);c.fat=c.inj=c.sick=0;}}
for(const kind of ['street','industry','board'])test('salary tournament '+kind+' from enrollment to final result with actual combat',()=>{
 const g=fixture(undefined,91);trained(g);const before=g.D.games;g.ctx.startTournament(kind);assert.ok(g.ctx.B);
 for(let n=0;n<3;n++){
  playRound(g);assert.ok(g.ctx.B.settled);const r=g.ctx.tournamentState().run;assert.equal(r.results.length,n+1);assert.equal(g.D.games,before+n+1);
  if(r.status==='won'||r.status==='lost'){assert.ok(r.results.length===3||r.status==='lost');return;}
  assert.equal(r.status,'ready');g.ctx.B=null;for(const c of g.D.roster)c.fat=c.inj=c.sick=0;g.ctx.startTournamentRound();assert.ok(g.ctx.B);
 }
 assert.fail('tournament never settled');
});

for(const kind of ['regional','deepsea','orbital'])test('salary '+kind+' league plays all three rounds and settles without normal battle charges',()=>{
 const g=fixture(undefined,913);trained(g);const l=g.ctx.leagueState();l.cleared.regional=true;l.cleared.deepsea=true;assert.ok(g.ctx.autoLeagueTeams());assert.ok(g.ctx.startLeague(kind));const before=g.D.games,money=g.D.money;
 for(let n=0;n<3;n++){
  playRound(g);assert.ok(g.ctx.B.settled);assert.equal(g.ctx.leagueState().run.results.length,n+1);
  if(n<2){g.ctx.B=null;assert.ok(g.ctx.startLeagueRound());}
 }
 assert.ok(['won','lost'].includes(g.ctx.leagueState().run.status));assert.equal(g.D.games,before);assert.equal(g.D.money,money);
});

test('salary chairman rematch fully plays with isolated progress',()=>{
 const g=fixture(undefined,81);trained(g);const before=g.D.games,money=g.D.money;
 assert.ok(g.ctx.startChairmanRematch());playRound(g);assert.ok(g.ctx.B.settled);assert.ok(['won','lost'].includes(g.ctx.chairmanRematchState().run.status));assert.equal(g.D.games,before);assert.equal(g.D.money,money);
});

test('salary three-on-three online host resolves real turns, validates each guest snapshot and settles once',()=>{
 const g=fixture(undefined,123);const c=g.ctx;let paid=0,updates=0;
 Object.assign(c,{S:null,NET:{me:'host',room:'ABCD',members:[{id:'host',n:'H'},{id:'guest',n:'G'}],sync(){updates++}},HOST:()=>true,GUEST:()=>false,matchKey:s=>s.matchId,saveHost(){},renderLobby(){},onlineEnd(){paid++},setTimeout:()=>1,clearTimeout(){},employeeName:s=>s,RANKS:[],coName:()=>'',rankOf:()=>''});
 g.run(section('function snap(c)','/* 1手15秒')+section('/* 1手15秒','function startOnline()')+section('function acceptRoomState(m)','NET=createNet({prefix:'));
 c.S={matchId:'match',ids:['host','guest'],bt:c.SF.newBattle(g.D.roster.slice(0,3),g.D.roster.slice(3,6)),picked:[null,null]};
 let n=0;while(!c.S.bt.end&&n++<450){
  const turn=c.S.bt.t,moves=[0,1].map(i=>c.SF.cpuPick(c.S.bt,i,4));
  for(const i of [0,1])c.hostAct(c.S.ids[i],{a:'pick',v:moves[i],matchId:'match',turn});
  assert.equal(c.S.bt.t,turn+1);assert.equal(c.acceptRoomState({L:{room:'ABCD',members:c.NET.members,teams:{host:[],guest:[]},cos:{}},S:copy(c.S)}),true);
  c.hostAct('guest',{a:'pick',v:moves[1],matchId:'match',turn});assert.equal(c.S.bt.t,turn+1);
 }
 assert.ok(c.S.bt.end);assert.equal(paid,1);assert.ok(updates>=2*n);
});
