'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createGame}=require('../scripts/simulate-economy.cjs');
const maxi=fs.readFileSync(require('node:path').join(__dirname,'../maxi.html'),'utf8');
function part(a,b){const i=maxi.indexOf(a),j=maxi.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return maxi.slice(i,j);}
function maxiGame(){
 const math=Object.create(Math);math.random=()=>0.001;
 const saves=[],ctx=vm.createContext({Math:math,G:null,load:()=>({}),save:(_k,v)=>saves.push(JSON.parse(JSON.stringify(v))),sfx(){},buzz(){},setTimeout(){},UX:{record(){}},NET:{},FR:{record(){}},endEffect(){return null},lab:x=>x,nm:x=>x,pct:x=>x});
 const run=s=>vm.runInContext(s,ctx);
 run(part('const ENG=(()=>{','if(typeof module!==')+part('const LVS=','const ORDER=')+part('function merge(a,b)','let settings=')+part('const fxc=','function toast(x)')+part('function countFx(f)','function resolve(')+part('function finishGame(){','function nextGame('));
 const result=(lv,kind,winner,you='A',opp='cpu')=>{ctx.G={lv,kind,opp,you,winner,rule:'std',hist:[],w:0,l:0,matchK:1};ctx.finishGame();};
 return {run,ctx,saves,result};
}
test('master difficulty is directly selectable and the original counter-pick AI is intact in both modes and sides',()=>{
 const cpu=part('<div id="lvBox">','<details id="maxi-advanced">');
 assert.match(cpu,/data-v="master">ポケモンマスター/);
 assert.match(maxi,/CPU戦を開始（"\+LV\[cfg\.lv\]\.n/);
 const g=maxiGame();
 for(const end of ['classic','draft'])for(const side of ['A','B']){
  const actual=g.run(`(()=>{const a=['60','X'],b=['K','110'],side=${JSON.stringify(side)},end=${JSON.stringify(end)},human=side==='A'?'110':'X',own=side==='A'?a:b;
  const values=own.map(c=>side==='A'?ENG.childV(a,b,0,0,end,c,human):1-ENG.childV(a,b,0,0,end,human,c));
  const choice=ENG.cpuCode('master',side,a,b,0,0,end,human);return values[own.indexOf(choice)]===Math.max(...values)})()`);
  assert.equal(actual,true,end+' '+side);
 }
});
test('all four CPU difficulty titles unlock for draft as well as classic; dual still needs both classic sides',()=>{
 for(const [lv,id] of [['easy','apprentice'],['mid','elite'],['hard','gym'],['master','master']]){
  const g=maxiGame();g.result(lv,'draft','B');g.ctx.checkTitles();assert.equal(g.run(`!!stats.titles.${id}`),false);
  g.result(lv,'draft','A');g.ctx.checkTitles();assert.equal(g.run(`!!stats.titles.${id}`),true);assert.equal(g.run('!!stats.titles.dual'),false);
 }
 const g=maxiGame();g.result('hard','classic','A');g.result('master','classic','B','B');g.ctx.checkTitles();assert.equal(g.run('!!stats.titles.dual'),true);
});
test('hard CPU streak requires three wins, draft draw breaks it, and completed title survives later loss',()=>{
 const g=maxiGame();
 g.result('hard','draft','A');g.result('master','draft','A');g.ctx.checkTitles();assert.equal(g.run('!!stats.titles.streak'),false);
 g.result('master','draft','D');assert.equal(g.run('stats.streak'),0);
 for(let i=0;i<3;i++)g.result('master','draft','A');g.ctx.checkTitles();assert.equal(g.run('!!stats.titles.streak'),true);
 g.result('master','draft','B');g.ctx.checkTitles();assert.equal(g.run('!!stats.titles.streak'),true);
});
test('hall and secret require all base titles but no extras, and special moves persist with correct owner',()=>{
 const g=maxiGame();
 g.run('TITLES.filter(x=>x.id!=="hall"&&x.id!=="killer").forEach(x=>stats.titles[x.id]=1)');
 g.ctx.checkTitles();assert.equal(g.run('stats.secret'),false);assert.equal(g.run('TITLES.find(x=>x.id==="hall").p()[0]'),19);
 g.run('stats.titles.killer=1');g.ctx.checkTitles();assert.equal(g.run('stats.secret'),true);assert.equal(g.run('!!stats.titles.online1'),false);
 g.ctx.G={opp:'cpu',you:'A'};g.ctx.countFx({k:'kill',b:'B'});assert.equal(g.run('fxc("kill")'),0);
 g.ctx.countFx({k:'kill',b:'A'});assert.equal(g.saves.at(-1).fx.kill,1);g.ctx.countFx({k:'top',b:'both'});assert.equal(g.saves.at(-1).fx.top,1);
});
test('salary complete wins allow damaged survivors, pay exactly once at ten, and specify the actual condition',()=>{
 const g=createGame(44,{noLogin:true,noMissions:true,noGoals:true,neutralEvents:true});
 g.D.tot.perfect=9;g.ctx.achCheck();assert.equal(Boolean(g.D.ach.pf10),false);
 const before=g.D.money;
 g.ctx.misBattle({teams:[[{id:'a',hp:1},{id:'b',hp:30}]],log:[]},0,true,false);
 assert.equal(g.D.tot.perfect,10);
 g.ctx.achCheck();assert.equal(g.D.money-before,40);assert.ok(g.D.ach.pf10);
 g.ctx.achCheck();assert.equal(g.D.money-before,40);
 assert.match(g.run('ACH.find(x=>x[0]==="pf10")[2]'),/誰も倒されずに通算10勝/);
 assert.doesNotMatch(g.run('ACH.find(x=>x[0]==="pf10")[1]'),/無傷/);
});
test('salary diversity includes historical hires and rank/CPU achievement labels match actual saved predicates',()=>{
 const g=createGame(22,{noLogin:true,noMissions:true,noGoals:true,neutralEvents:true});
 g.ctx.dexScan();g.D.dex.sp={human:1,alien:1,fish:1};g.ctx.achCheck();assert.equal(Boolean(g.D.ach.sp3),false);
 g.D.dex.sp.tanuki=1;g.ctx.achCheck();assert.ok(g.D.ach.sp3);assert.match(g.run('ACH.find(x=>x[0]==="sp3")[2]'),/図鑑.*過去の社員/);
 for(let i=0;i<5;i++){
  const id='lv'+(i+1);assert.match(g.run(`ACH.find(x=>x[0]==="${id}")[2]`),/通常戦・案件・企業大会/);
  g.D.cleared[i]=true;g.ctx.achCheck();assert.ok(g.D.ach[id]);
 }
});
