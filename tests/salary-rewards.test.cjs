'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{createGame}=require('../scripts/simulate-economy.cjs');
const copy=x=>JSON.parse(JSON.stringify(x));
function game(){const g=createGame(123,{startMoney:50000,noLogin:true,noAchievements:true,noMissions:true,noGoals:true,neutralEvents:true});const saves=[];g.ctx.saveD=()=>saves.push(copy(g.D));return {...g,saves};}
test('day-three SSR and login marker are in the same persisted snapshot without waiting for UI timers',()=>{
 const g=game();g.D.login={d:'2026-12-13',n:2};g.D.lgd=2;g.ctx.loginBonus();assert.equal(g.saves.length,1);const saved=g.saves[0];assert.equal(saved.sdDone,1);assert.equal(saved.lgd,3);assert.equal(saved.money,50007);assert.equal(saved.roster.length,1);assert.equal(saved.roster[0].rar,'SSR');assert.equal(saved.roster[0].lock,true);assert.equal(saved.tot.hires,1);g.ctx.loginBonus();assert.equal(g.D.roster.length,1);assert.equal(g.saves.length,1);
});
test('full roster queues SSR atomically and counts exactly one actual hire on arrival',()=>{
 const g=game();g.D.cap=1;g.D.roster=[g.ctx.SF.newChar('N')];g.D.tot.hires=1;g.D.login={d:'2026-12-13',n:2};g.D.lgd=2;g.ctx.loginBonus();const saved=g.saves[0];assert.equal(saved.sdDone,1);assert.equal(saved.gifts.length,1);const id=saved.gifts[0].c.id;assert.equal(saved.gifts[0].c.rar,'SSR');assert.equal(saved.tot.hires,1);
 g.ctx.flushGifts();assert.equal(g.saves.length,1);g.D.roster=[];g.ctx.flushGifts();assert.equal(g.D.roster[0].id,id);assert.equal(g.D.tot.hires,2);assert.equal(g.D.gifts.length,0);g.ctx.flushGifts();assert.equal(g.D.tot.hires,2);assert.equal(g.saves.length,2);
});
test('login uses Japanese midnight and a clock rollback does not grant duplicate pay',()=>{
 const g=game();g.run('Date.now=()=>Date.UTC(2026,11,14,14,59)');g.ctx.loginBonus();assert.equal(g.D.login.d,'2026-12-14');const cash=g.D.money;
 g.run('Date.now=()=>Date.UTC(2026,11,14,15,0)');g.ctx.loginBonus();assert.equal(g.D.login.d,'2026-12-15');assert.equal(g.D.money,cash+6);
 g.run('Date.now=()=>Date.UTC(2026,11,14,14,59)');g.ctx.loginBonus();assert.equal(g.D.money,cash+6);assert.equal(g.D.lgd,2);
});
test('large project saves UR in same snapshot as investment and project achievement',()=>{
 const g=game();g.D.score=5000;g.ctx.vShop();g.saves.length=0;const b=g.ctx.$('view').querySelectorAll('[data-mega]').find(b=>b.dataset.mega==='ipo');assert.ok(b&&!b.disabled);b.onclick();assert.equal(g.saves.length,0);b.onclick();assert.equal(g.saves.length,1);const saved=g.saves[0];assert.equal(saved.mega.ipo,1);assert.equal(saved.money,47000);assert.equal(saved.per.inv,3000);assert.equal(saved.roster.length,1);assert.equal(saved.roster[0].rar,'UR');assert.equal(saved.tot.hires,1);b.onclick();assert.equal(g.D.roster.length,1);
});
test('capped ordinary training costs nothing and consumes no training slot or RNG',()=>{
 const g=game(),c=g.ctx.SF.newChar('UR');g.D.roster=[c];for(const k of Object.keys(c.cap))c.st[k]=c.cap[k];const before=copy(c),cash=g.D.money;g.ctx.SF.setRng(()=>{throw Error('no RNG on rejected training');});for(const k of ['gym','run','dojo','study']){assert.equal(g.ctx.SF.trainHasRoom(c,k),false);g.ctx.doTrain(c,k);assert.deepEqual(copy(c),before);assert.equal(g.D.money,cash);}assert.equal(g.saves.length,0);assert.equal(g.ctx.SF.trainHasRoom(c,'rest'),true);assert.equal(g.ctx.SF.trainHasRoom(c,'nomi'),true);
});
