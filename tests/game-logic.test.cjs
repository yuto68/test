'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');

// Exercise the shipped inline functions without starting the DOM, audio, or network.
function section(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, 'Source section exists: ' + start);
  return source.slice(from, to);
}

function loadEngine() {
  const math = Object.create(Math);
  math.random = () => 0.5;
  const context = vm.createContext({ Math: math });
  vm.runInContext(
    section('const SF=(()=>{', 'if(typeof module!==') +
      '\nglobalThis.SF = SF;\n' +
      section('function employeeName(', 'function renameEmployee('),
    context
  );
  return context;
}

function character(id, cap = 100, stat = 90) {
  const keys = ['pow', 'spd', 'sta', 'tec', 'ref', 'tgh'];
  return {
    id, name: id, rar: 'N', sp: 'human', gen: 'm', seed: 1,
    age0: 30, yr: 0, bt: 0, tr: 0, item: 'fist', traits: [],
    fat: 0, inj: 0, w: 0, l: 0, dept: '営業部',
    cap: Object.fromEntries(keys.map(key => [key, cap])),
    st: Object.fromEntries(keys.map(key => [key, stat]))
  };
}

test('inheritance preserves promoted caps and keeps the original N rarity maximum', () => {
  const { SF } = loadEngine();
  assert.equal(SF.STAT_CAP, 170, 'Communication supports the highest rarity ceiling');
  assert.equal(SF.capLimit('N'), 130);
  for (const [before, after] of [[98, 101], [125, 128], [129, 130], [130, 130]]) {
    const heir = character('heir', before, before - 1);
    SF.inherit(character('mentor'), heir);
    for (const [key] of SF.STATS) {
      assert.equal(heir.cap[key], after);
      assert.ok(heir.st[key] >= before - 1, 'Existing stats cannot decrease');
      assert.ok(heir.st[key] <= heir.cap[key], 'Inherited stats stay within cap');
    }
  }
});

test('special training never lowers caps above 120 and stops at 130', () => {
  const { SF } = loadEngine();
  for (const [before, after] of [[98, 102], [125, 129], [127, 130], [129, 130]]) {
    const trainee = character('trainee', before, 90);
    const partner = character('partner');
    partner.st.pow = 100;
    const result = SF.special(trainee, partner, null);
    assert.equal(result.cap, 'pow');
    assert.equal(result.capGain, after - before);
    assert.equal(trainee.cap.pow, after);
    assert.equal(trainee.cap.spd, before, 'Only the selected stat cap changes');
  }
  const capped = character('capped', 130, 90);
  const partner = character('partner');
  const before = JSON.stringify(capped);
  assert.match(SF.special(capped, partner, null).err, /130/);
  assert.equal(JSON.stringify(capped), before, 'A fully capped special training fails without changing the employee');
});

test('promotion uses the same maximum as inheritance and special training', () => {
  const { SF } = loadEngine();
  for (const [before, after] of [[98, 100], [125, 127], [129, 130], [130, 130]]) {
    const employee = character('employee', before);
    employee.traits = ['怪力', '根性', '強運'];
    SF.promoGift(employee);
    for (const [key] of SF.STATS) assert.equal(employee.cap[key], after);
  }
});

test('online snapshots retain trained stats and support the new highest rarity ceiling', () => {
  const context = loadEngine();
  vm.runInContext(section('function snap(c)', 'const LT='), context);
  const employee = character('guest', 130, 126.5);
  const transferred = context.clean(context.snap(employee));
  for (const [key] of context.SF.STATS) {
    assert.equal(transferred.st[key], 126.5);
    assert.equal(transferred.cap[key], 130);
  }
  employee.rar = 'UR';
  employee.st.pow = 166.5;
  employee.cap.pow = 170;
  const ur = context.clean(context.snap(employee));
  assert.equal(ur.st.pow, 166.5);
  assert.equal(ur.cap.pow, 170);
  employee.st.pow = 200;
  employee.cap.pow = 200;
  const bounded = context.clean(context.snap(employee));
  assert.equal(bounded.st.pow, 170);
  assert.equal(bounded.cap.pow, 170);
});

function accountingFixture({ games = 9, winner = 0, caseKind = 'fist', turns = 3 } = {}) {
  const context = loadEngine();
  const currentCase = { k: caseKind, pay: 22, cl: '今期の取引先', done: false };
  const nextCases = [{ k: 'fist', pay: 999, cl: '翌期の取引先', done: false }];
  const calls = { settle: 0, missions: 0 };
  Object.assign(context, {
    D: {
      money: 100, score: 0, roster: [], cleared: {}, mega: {},
      cases: [currentCase],
      per: { n: 1, games, sales: 100, w: games, l: 0, spend: 0, cases: 1 },
      goal: { k: 'cases', n: 2, pay: 25, pen: 10 }
    },
    B: {
      cpu: 0, case: 0, ids: [],
      bt: { end: { w: winner }, t: turns, log: [], teams: [[{ hp: 100 }], []] }
    },
    PER_N: 10,
    BASE_SALES: 20,
    cpuPay: () => 15,
    payMul: () => 1,
    policyV: () => 1,
    facV: (_key, defaultValue) => defaultValue,
    applyMods: () => {},
    rankIx: () => 0,
    hist: () => {},
    saveD: () => {},
    setTimeout: () => {},
    showKessan: () => {},
    rollEvent: () => 'none',
    EVENTS: { none: { n: '平穏な期' } },
    newMissions: () => [],
    newCases: () => nextCases,
    newGoal: () => ({ k: 'cases', n: 2, pay: 25, pen: 10 }),
    misBattle: () => { calls.missions++; },
    settle: () => { calls.settle++; return []; },
    sfx: () => {}
  });
  vm.runInContext(
    section('const DAILY_MISSIONS=', 'function claimDaily(') +
    section('const RANKS=', 'const KABU=') +
    section('const CASES=', 'function newCases(') +
    section('const GOALS=', 'function newGoal(') +
    section('const goalText=', '\n') +
    section('const cpuReward=', '\n') +
    section('function formatFunds(', 'function addSales(') +
    section('function addSales(', 'const rehireCost=') +
    section('function finishCPU(', '/* ---------- 社員イベント'),
    context
  );
  return { context, currentCase, nextCases, calls };
}

test('a contract won on the final game counts toward the closing period and goal', () => {
  const { context, currentCase, nextCases } = accountingFixture();
  context.finishCPU();
  const { D, B } = context;

  assert.equal(currentCase.done, true);
  assert.equal(B.reward, 37, '15 battle sales plus the original 22 contract reward');
  assert.match(B.promo[0], /今期の取引先.*22万/);
  assert.equal(D.lastKessan.games, 10);
  assert.equal(D.lastKessan.sales, 137);
  assert.equal(D.lastKessan.cases, 2);
  assert.equal(D.lastKessan.goal.ok, true);
  assert.equal(D.lastKessan.goal.v, 25);
  assert.equal(D.lastKessan.total, 92, 'Closing bonus includes contract sales');
  assert.equal(D.money, 254, 'Opening budget + sales + goal + closing bonus');

  assert.equal(D.per.n, 2);
  assert.equal(D.per.games, 0);
  assert.equal(D.per.sales, 0, 'No old contract revenue leaks into the new period');
  assert.equal(D.per.cases || 0, 0);
  assert.equal(D.cases, nextCases);
  assert.equal(nextCases[0].done, false, 'Next period contract remains untouched');
});

test('a contract before the final game pays once without advancing an extra game', () => {
  const { context, currentCase, calls } = accountingFixture({ games: 8 });
  context.finishCPU();
  assert.equal(context.D.per.n, 1);
  assert.equal(context.D.per.games, 9);
  assert.equal(context.D.per.sales, 137);
  assert.equal(context.D.per.cases, 2);
  assert.equal(context.D.money, 137);
  assert.equal(currentCase.done, true);

  const paidState = JSON.stringify({ D: context.D, B: context.B, calls });
  context.finishCPU();
  assert.equal(JSON.stringify({ D: context.D, B: context.B, calls }), paidState);
  assert.equal(calls.settle, 1);
  assert.equal(calls.missions, 1);
});

test('a finished final game cannot settle again against the next period', () => {
  const { context, calls } = accountingFixture();
  context.finishCPU();
  const paidState = JSON.stringify({ D: context.D, B: context.B, calls });
  context.finishCPU();
  assert.equal(JSON.stringify({ D: context.D, B: context.B, calls }), paidState);
});

for (const scenario of [
  { name: 'an unmet post-battle contract condition', caseKind: 'fast', turns: 26, winner: 0, pay: 15 },
  { name: 'a lost contract battle', caseKind: 'fist', turns: 3, winner: 1, pay: 5 }
]) {
  test(scenario.name + ' does not receive contract pay or a goal completion', () => {
    const { context, currentCase, nextCases } = accountingFixture(scenario);
    context.finishCPU();
    assert.equal(currentCase.done, false);
    assert.equal(context.B.reward, scenario.pay);
    assert.equal(context.D.lastKessan.sales, 100 + scenario.pay);
    assert.equal(context.D.lastKessan.cases, 1);
    assert.equal(context.D.lastKessan.goal.ok, false);
    assert.equal(context.D.lastKessan.goal.v, -10);
    assert.equal(nextCases[0].done, false);
    assert.equal(context.D.per.sales, 0);
  });
}

test('tutorial reward is paid once and never enters normal battle accounting', () => {
  const { context, calls } = accountingFixture({ games: 0 });
  context.B.tut = 4;
  context.finishCPU();
  context.finishCPU();
  assert.equal(context.D.money, 110);
  assert.equal(context.B.reward, 10);
  assert.equal(context.D.tutDone, true);
  assert.equal(context.D.per.games, 0);
  assert.equal(context.D.per.sales, 100);
  assert.equal(calls.settle, 0);
  assert.equal(calls.missions, 0);
});
