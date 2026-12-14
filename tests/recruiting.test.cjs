'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');

function section(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, 'Source section exists: ' + start);
  return source.slice(from, to);
}

function game() {
  const nodes = new Map();
  const calls = { saved: [], missions: [], routes: [], practice: 0 };
  const pick = { open: false };
  let markup = '';
  const view = {
    querySelectorAll: () => [],
    get innerHTML() { return markup; },
    set innerHTML(html) {
      markup = html;
      nodes.clear();
      for (const match of html.matchAll(/\bid="([^"]+)"/g)) nodes.set(match[1], {});
    }
  };
  const math = Object.create(Math);
  math.random = () => 0.5;
  const context = vm.createContext({
    Math: math,
    D: {
      money: 0, roster: [], free10: false, team: [], cap: 50,
      per: { n: 4, games: 0, sales: 0, spend: 0, w: 0, l: 0 },
      tot: { hires: 23 }, cleared: {}, items: {}, sdDone: true, first: false
    },
    B: null, lastPull: null, lastTrain: null, newFlags: {}, allowed: true,
    PULL1: 20, EXP_STEP: 10, HH: [{ r: 'SR', n: 'SR確定', p: 75 }],
    $: id => id === 'view' ? view : nodes.get(id) || null,
    document: { querySelector: selector => selector === '.pick' ? pick : null },
    esc: value => String(value).replace(/[&<>"]/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    cardHTML: c => '<button class="card" data-id="' + c.id + '">' + c.name + '</button>',
    artImg: () => '',
    pull10Cost: () => 180, expandCost: () => 30, capMax: () => 150,
    careerReady: () => context.allowed,
    saveD: () => calls.saved.push(JSON.parse(JSON.stringify(context.D))),
    hist() {}, sfx() {}, toast() {}, render() {},
    go: route => calls.routes.push(route),
    startTutorial: () => { calls.practice++; },
    misAdd: (...args) => calls.missions.push(args)
  });
  const run = code => vm.runInContext(code, context);
  run(section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;');
  context.SF.setRng(() => 0.5);
  run([
    section('/* ---------- デイリー・回復アイテム ---------- */', '/* ---------- デイリー・回復アイテム 終わり ---------- */'),
    section('const byId=', '\n'),
    section('const stamp=', '\n'),
    section('const autoLock=', '\n'),
    section('const rarB=', '\n'),
    section('const HIRE_RARITIES=', 'let hhDept='),
    section('let hhDept=', 'function pull(')
  ].join('\n'));
  return { context, run, nodes, view, calls, pick };
}

test('relief recruitment is offered only after the free ten-hire has been used and normal hiring is unaffordable', () => {
  const g = game();
  assert.equal(g.run('canReliefHire()'), true);
  g.context.vGacha();
  assert.match(g.view.innerHTML, /再出発の無料採用（N社員1人）/);
  for (const state of [
    { free10: true, money: 0, roster: [] },
    { free10: false, money: 20, roster: [] },
    { free10: false, money: 0, roster: [{ id: 'existing' }] }
  ]) {
    Object.assign(g.context.D, state);
    assert.equal(g.run('canReliefHire()'), false);
    assert.equal(g.context.hireRelief(), false);
  }
  assert.equal(g.calls.saved.length, 0);
});

test('relief gives one healthy unarmed N employee, fills the team and preserves adoption counters and budget', () => {
  const g = game();
  assert.equal(g.context.hireRelief(), true);
  const employee = g.context.D.roster[0];
  assert.equal(g.context.D.roster.length, 1);
  assert.equal(employee.rar, 'N');
  assert.equal(employee.relief, true);
  assert.equal(employee.item, 'fist');
  assert.equal(employee.inj, 0);
  assert.equal(employee.sick || 0, 0);
  assert.equal(employee.join, 4);
  assert.equal(g.context.D.team.join(','), employee.id);
  assert.equal(g.context.D.sel, employee.id);
  assert.equal(g.context.D.money, 0);
  assert.equal(g.context.D.tot.hires, 23);
  assert.equal(g.context.D.free10, false);
  assert.equal(g.context.D.tutDone, undefined);
  assert.equal(g.calls.missions.length, 0);
  assert.equal(g.calls.saved.length, 1);
  assert.equal(g.calls.saved[0].roster[0].relief, true);
  assert.equal(g.context.hireRelief(), false, 'A second click cannot add another employee');
});

test('relief cannot produce retirement money, including after promotion or save restoration', () => {
  const g = game();
  for (let attempt = 0; attempt < 5; attempt++) {
    assert.equal(g.context.hireRelief(), true);
    const employee = JSON.parse(JSON.stringify(g.context.D.roster[0]));
    employee.w = 150;
    assert.equal(g.context.SF.severance(employee), 0);
    g.context.D.money += g.context.SF.severance(employee);
    g.context.D.roster = [];
    g.context.D.team = [];
  }
  assert.equal(g.context.D.money, 0);
  assert.equal(g.context.D.tot.hires, 23);
  const normal = { rar: 'N', w: 0 };
  assert.equal(g.context.SF.severance(normal), 1, 'Normal retirement payouts are unchanged');
});

test('pending business or an active battle blocks relief before any save is changed', () => {
  const g = game();
  g.context.allowed = false;
  assert.equal(g.context.hireRelief(), false);
  assert.equal(g.context.D.roster.length, 0);
  assert.equal(g.calls.saved.length, 0);
});

test('recruitment result actions lead to practice, the recruited employee and a cleared battle screen', () => {
  const g = game();
  g.context.hireRelief();
  g.context.vGacha();
  assert.doesNotMatch(g.view.innerHTML, /id="reliefHire"/);
  assert.match(g.view.innerHTML, /id="hirePractice"/);
  assert.match(g.view.innerHTML, /id="hireTrain"/);
  assert.match(g.view.innerHTML, /id="hireTeam"/);

  g.nodes.get('hirePractice').onclick();
  assert.equal(g.calls.practice, 1);
  assert.equal(g.calls.routes.at(-1), 'battle');
  g.nodes.get('hireTrain').onclick();
  assert.equal(g.context.D.sel, g.context.D.roster[0].id);
  assert.equal(g.calls.routes.at(-1), 'train');
  g.context.B = { bt: { end: { w: 1 } } };
  g.nodes.get('hireTeam').onclick();
  assert.equal(g.context.B, null);
  assert.equal(g.calls.routes.at(-1), 'battle');
  assert.equal(g.pick.open, true);

  g.context.D.roster = [];
  g.context.vGacha();
  assert.doesNotMatch(g.view.innerHTML, /id="hireTrain"/, 'Removed employees do not leave stale result actions');
});

test('a zero-budget company can start a real CPU battle with the relief employee and earn sales', () => {
  const g = game();
  let seed = 12345;
  g.context.SF.setRng(() => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
  assert.equal(g.context.hireRelief(), true);
  Object.assign(g.context, {
    PER_N: 10,
    pendingBusiness: () => false,
    resumeBusiness() {},
    activeBattle: () => false,
    lockPolicy() {},
    era: () => 0,
    cpuPay: () => 15,
    facV: (_key, fallback) => fallback,
    policyV: () => 1,
    payMul: () => 1,
    misBattle() {},
    settle: () => [],
    setTimeout() {},
    window: { scrollTo() {} },
    shownT: -1,
    dropItem: () => null,
    empEvent() {}
  });
  g.run([
    section('const CPU=[', 'function rivalHTML('),
    section('function teamBlockReason(', '/* フレンド対戦用チーム'),
    section('const cpuReward=', '\n'),
    section('function startCPU(', '/* ---------- fight view'),
    section('function formatFunds(', 'function addSales('),
    section('function addSales(', 'const rehireCost='),
    section('function finishCPU(', '/* ---------- 社員イベント')
  ].join('\n'));
  g.context.startCPU(0);
  const battle = g.context.B.bt;
  assert.equal(battle.teams[0].length, 1);
  assert.equal(battle.teams[1].length, 3);
  let turns = 0;
  while (!battle.end && turns++ < 200) {
    g.context.SF.resolve(battle, g.context.SF.cpuPick(battle, 0, 4), g.context.SF.cpuPick(battle, 1, 0));
  }
  assert.ok(battle.end, 'The rescue employee can complete a full battle');
  g.context.finishCPU();
  assert.ok(g.context.D.money > 0, 'Even a loss earns a route back to paid hiring');
  assert.equal(g.context.D.per.games, 1);
  assert.equal(g.context.D.per.sales, g.context.B.reward);
});
