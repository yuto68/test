'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('../scripts/simulate-economy.cjs');

function financialGame({ period = 31, level = 4, policy = 'sales', event = 'none', facilities = true, listing = true, money = 100000 } = {}) {
  const g = createGame(20261214, { startMoney: money, noLogin: true, noAchievements: true, noMissions: true, noGoals: true, neutralEvents: true });
  g.D.per = { n: period, games: 0, sales: 0, spend: 0, w: 0, l: 0, ev: event, policy, policyChosen: true };
  g.D.fac = facilities ? { pr: 3, hq: 3 } : {};
  g.D.mega = listing ? { ipo: 1 } : {};
  g.D.goal = null;
  g.D.roster = [];
  g.finish = (wins = 10) => {
    for (let i = 0; i < 10; i++) {
      const won = Math.floor((i + 1) * wins / 10) > Math.floor(i * wins / 10);
      g.ctx.addSales(g.run(`cpuReward(${level},${won})`), won);
    }
    return g.D.lastKessan;
  };
  return g;
}

test('large currency display groups units, cleans float noise and never changes the stored budget', () => {
  const g = financialGame();
  const before = JSON.stringify(g.D);
  for (const [input, expected] of [
    [0, '0万'], [-0, '0万'], [-0.0001, '0万'], [150, '150万'], [1234.5, '1,234.5万'],
    [2.099999999999943, '2.1万'], [9999.999999999, '1億'], [10000, '1億'],
    [12345, '1億2,345万'], [-12345, '-1億2,345万'], [100000000, '1兆'],
    [100010005.1, '1兆1億5.1万'], [NaN, '—'], [Infinity, '—']
  ]) assert.equal(g.ctx.formatFunds(input), expected);
  assert.doesNotMatch(g.ctx.formatFunds(1e21), /[eE][+-]?\d/);
  assert.equal(JSON.stringify(g.D), before);
});

test('profit brackets are marginal and continuous at 2,000 and 10,000', () => {
  const g = financialGame();
  for (const [profit, expected] of [[-1, 0], [0, 0], [1999, 599.7], [2000, 600], [2001, 600.1], [10000, 1400], [10001, 1400.05], [20000, 1900]]) {
    assert.ok(Math.abs(g.ctx.settlementProfitBonus(profit) - expected) < 1e-8, `Profit ${profit}`);
  }
  for (const invalid of [NaN, Infinity, -Infinity, undefined]) assert.equal(g.ctx.settlementProfitBonus(invalid), 0);
  let previous = 0;
  for (let profit = 0; profit <= 20000; profit++) {
    const next = g.ctx.settlementProfitBonus(profit);
    assert.ok(next >= previous && next - previous <= 0.3000001, `No payout cliff at ${profit}`);
    previous = next;
  }
});

test('all ordinary integer profits through 2,000 retain the previous closing amount with every existing multiplier', () => {
  const g = financialGame();
  for (let profit = 0; profit <= 2000; profit++) for (const win of [.8, 1, 1.2, 1.5]) {
    for (const event of [1, 1.3]) for (const office of [1, 1.2, 1.35, 1.5]) for (const listing of [1, 1.1]) {
      const oldTotal = Math.round((20 + profit * .3) * win * event * office * listing);
      const newTotal = Math.round((20 + g.ctx.settlementProfitBonus(profit)) * win * event * office * listing);
      assert.equal(newTotal, oldTotal, `Profit ${profit}, multipliers ${[win, event, office, listing]}`);
    }
  }
});

test('ten-match fiscal settlement pays the verified early and endgame amounts as integers', () => {
  for (const [options, sales, closing, increase] of [
    [{ period: 1, level: 0, policy: 'balanced', facilities: false, listing: false }, 150, 98, 248],
    [{ policy: 'balanced', facilities: false, listing: false }, 3250, 1118, 4368],
    [{}, 4860, 2242, 7102],
    [{ event: 'boom' }, 7290, 2844, 10134],
    [{ level: 0 }, 570, 473, 1043]
  ]) {
    const g = financialGame(options), before = g.D.money, report = g.finish();
    assert.equal(report.sales, sales);
    assert.equal(report.total, closing);
    assert.equal(g.D.money - before, increase);
    assert.ok(Number.isSafeInteger(g.D.money));
    assert.equal(report.bonusVersion, 2);
  }
});

test('an optional 1億 investment lowers cash once without cutting the operating bonus or causing red ink', () => {
  const normal = financialGame(), invested = financialGame();
  invested.ctx.invest(10000);
  assert.equal(invested.D.money, 90000);
  assert.equal(invested.D.per.spend, 0);
  assert.equal(invested.D.per.inv, 10000);
  const a = normal.finish(), b = invested.finish();
  assert.equal(b.bal, a.bal);
  assert.equal(b.total, a.total);
  assert.equal(b.red, 0);
  assert.equal(b.inv, 10000);
  assert.equal(normal.D.money - invested.D.money, 10000);
});

test('ordinary expenses still reduce operating profit and a deficit grants no closing bonus', () => {
  const g = financialGame();
  g.ctx.spend(5000);
  const r = g.finish();
  assert.equal(r.bal, -140);
  assert.equal(r.total, 0);
  assert.equal(r.bonusProfit, 0);
  assert.equal(r.red, 1);
  assert.equal(g.D.money, 99860);
});

test('a pending legacy report displays its original payout without changing the report or wallet', () => {
  const g = financialGame();
  const legacy = { n: 30, games: 10, w: 10, l: 0, sales: 4860, spend: 0, base: 20, bal: 4860, bm: 1.5, total: 3658, profit: 8518, ret: [], soon: [] };
  g.D.lastKessan = legacy;
  const before = JSON.stringify(g.D);
  let modal;
  g.ctx.document = {
    querySelector: () => null,
    createElement: () => ({ setAttribute() {}, isConnected: true }),
    body: { appendChild: value => { modal = value; } }
  };
  g.ctx.$ = () => ({});
  g.ctx.businessHeader = title => `<h2>${title}</h2>`;
  g.ctx.bindBusinessModal = () => {};
  g.ctx.BGM = { play() {} };
  g.ctx.showKessan();
  assert.match(modal.innerHTML, /改定前の30%方式/);
  assert.match(modal.innerHTML, /決算ボーナス<\/th><td>\+3,658万/);
  assert.doesNotMatch(modal.innerHTML, /2,242万|×10%/);
  assert.equal(JSON.stringify(g.D), before);
});

test('new reports preserve the calculation parts even if facilities change before they are viewed', () => {
  const g = financialGame(), report = g.finish();
  const saved = JSON.parse(JSON.stringify(report));
  g.D.fac = {}; g.D.mega = {}; g.D.per.ev = 'slump';
  const formula = g.ctx.settlementFormulaHTML(report);
  assert.match(formula, /2,000万×30%＋2,860万×10%/);
  assert.match(formula, /会議室×1.5/);
  assert.match(formula, /上場×1.1/);
  assert.doesNotMatch(formula, /不景気/);
  assert.deepEqual(JSON.parse(JSON.stringify(report)), saved);
});

test('simulation harness uses actual daily progress and explicit single-claim rewards through a real battle', () => {
  const g = createGame(20261214, { noLogin: true, noAchievements: true, noMissions: true, noGoals: true });
  g.open();
  assert.equal(g.D.daily.done.login, true);
  const opening = g.D.money;
  assert.equal(g.ctx.claimDaily('login'), true);
  assert.equal(g.ctx.claimDaily('login'), false);
  const battle = g.battle(false, 0, false, true);
  assert.equal(g.D.daily.done.cpu, true);
  assert.equal(g.ctx.claimDaily('cpu'), true);
  assert.equal(g.ctx.claimDaily('cpu'), false);
  g.D.roster[0].fat = 10;
  assert.ok(g.ctx.restAll() > 0);
  assert.equal(g.D.daily.done.rest, true);
  assert.equal(g.ctx.claimDaily('rest'), true);
  assert.equal(g.ctx.claimDaily('rest'), false);
  assert.equal(g.D.per.bonus, 20);
  assert.equal(g.D.money, opening + battle.pay + 20);
  assert.ok(battle.turns > 0 && battle.turns <= 450);
});
