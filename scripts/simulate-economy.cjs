#!/usr/bin/env node
'use strict';

// Runs the functions shipped in salary.html. This file supplies player choices,
// a deterministic clock/RNG and a minimal DOM; it does not reimplement prices,
// growth, recruitment, mission rewards, settlement or the closing calculation.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'salary.html'), 'utf8');
function section(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, 'Source section exists: ' + start);
  return source.slice(a, b);
}
const engineScript = new vm.Script(section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;');
const appScript = new vm.Script([
  section('/* ---------- デイリー・回復アイテム ---------- */', '/* ---------- デイリー・回復アイテム 終わり ---------- */'),
  section('const byId=', '\n'),
  section('const stamp=', '\n'),
  section('const autoLock=', '\n'),
  section('function pendingBusiness()', '\n'),
  section('const CPU=[', 'const teamChars='),
  section('const teamChars=', '\n'),
  section('function rivalTeam(', 'function rivalHTML('),
  section('const PER_N=', 'function hist('),
  section('const T_=', 'function showEnding('),
  section('function equip(', 'function trainMsg('),
  section('function doTrain(', '/* ---------- 採用'),
  section('let hhDept=', '/* ---------- ショップ'),
  section('function normalizeWeaponProgress(', '/* ---------- 対戦'),
  section('function giftChar(rar,why)', 'function render('),
  section('function settle(', '/* ---------- 社員イベント')
].join('\n'));

function rng(seed) {
  let value = seed >>> 0;
  return () => { value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return value / 4294967296; };
}
function clone(x) { return JSON.parse(JSON.stringify(x)); }
function domFixture() {
  const nodes = new Map(); let buttons = [], markup = '';
  function parse(html, replace) {
    if (replace) { nodes.clear(); buttons = []; }
    for (const m of html.matchAll(/<(?:button|select|input|div)\b([^>]*)>/g)) {
      const a = m[1], id = /\bid="([^"]+)"/.exec(a), dataset = {};
      for (const d of a.matchAll(/data-([\w-]+)="([^"]*)"/g)) dataset[d[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = d[2];
      const el = { id: id && id[1], dataset, disabled: /\bdisabled\b/.test(a), isConnected: true, innerHTML: '', textContent: '', value: '', focus() {} };
      if (id) nodes.set(id[1], el);
      if (m[0].startsWith('<button')) buttons.push(el);
    }
  }
  const view = {
    get innerHTML() { return markup; },
    set innerHTML(html) { markup = html; parse(html, true); },
    insertAdjacentHTML(_where, html) { markup += html; parse(html, false); },
    querySelectorAll(selector) {
      const attr = /^\[data-([\w-]+)\]$/.exec(selector);
      if (!attr) return [];
      const key = attr[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      return buttons.filter(b => Object.hasOwn(b.dataset, key));
    }
  };
  return { view, get: id => id === 'view' ? view : nodes.get(id) || null };
}

function createGame(seed = 20261214, options = {}) {
  const ui = domFixture(), random = rng(seed), engineRandom = rng(seed ^ 0x9e3779b9);
  let clock = Date.UTC(2026, 11, 14, 3), ctx;
  class SimDate extends Date {
    constructor(...args) { super(...(args.length ? args : [clock])); }
    static now() { return clock++; }
  }
  const math = Object.create(Math); math.random = random;
  const D = {
    money: options.startMoney == null ? 150 : options.startMoney,
    co: { body: '試算会社', kabu: 'pre', boss: '試算' },
    roster: [], team: [], ob: [], items: {}, cap: 50, free10: true, first: true,
    per: { n: 1, games: 0, sales: 0, spend: 0, w: 0, l: 0, ev: options.event || 'none' },
    games: 0, score: 0, cleared: {}, hist: [], fac: {}, mega: {},
    pendingRetire: [], pendingInheritance: [], tot: {}, gifts: []
  };
  const metrics = { minCash: D.money, trainingCost: 0, trainingSessions: 0, restSessions: 0, paidHires: 0, failedActions: [], facilityPurchases: [], cashSources: {}, saves: 0 };
  const recordMin = () => { metrics.minCash = Math.min(metrics.minCash, D.money); assert.ok(Number.isFinite(D.money) && D.money >= 0, 'Cash cannot be negative after an authorized action'); };
  ctx = vm.createContext({
    Math: math, Date: SimDate, D, B: null, S: null, CAP_MAX: 150, lastPull: null, lastTrain: null,
    hireBusy: false, hireReveal: null, showHirePresentation: () => false, hireCountsHTML: () => '',
    $: ui.get, document: { querySelector: () => null }, localStorage: { getItem: () => null },
    saveD: () => { metrics.saves++; recordMin(); },
    render: () => { if (!options.noAchievements && ctx.achCheck) ctx.achCheck(); recordMin(); },
    hist: text => { D.hist.push(text); if (D.hist.length > 120) D.hist.shift(); },
    toast() {}, sfx() {}, buzz() {}, resumeBusiness() {}, showPromo() {}, showEnding() {},
    setTimeout: () => 0, clearTimeout() {}, promoQ: [],
    // UI-only and optional post-match employee events are deliberately omitted.
    empEvent() {}, dropItem: () => null, depart: () => { throw new Error('Retirement exceeds this scenario horizon'); },
    artImg: () => '', cardHTML: () => '', icoImg: () => '', itStats: () => '', esc: x => String(x),
    go() {}, startTutorial() {},
    window: { scrollTo() {} }
  });
  engineScript.runInContext(ctx); ctx.SF.setRng(engineRandom); appScript.runInContext(ctx);
  const run = code => vm.runInContext(code, ctx);
  if (options.neutralEvents) run('rollEvent=()=>"none";');
  if (options.noAchievements) run('achCheck=()=>{};');
  if (options.noMissions) run('newMissions=()=>[];D.mis=[];');
  if (options.noGoals) run('newGoal=()=>null;');
  run('D.cases=newCases();D.goal=newGoal();');
  function chooseTeam() { D.team = D.roster.filter(c => !c.inj && !c.sick).slice().sort((a, b) => ctx.SF.power(b) - ctx.SF.power(a)).slice(0, 3).map(c => c.id); }
  function clickData(viewName, attr, value, twice) {
    ctx[viewName](); const b = ui.view.querySelectorAll('[data-' + attr + ']').find(b => b.dataset[attr] === String(value));
    if (!b || b.disabled || !b.onclick) { metrics.failedActions.push({ period: D.per.n, action: attr, value, cash: D.money }); return false; }
    const before = D.money; b.onclick(); if (twice) b.onclick(); recordMin(); return D.money !== before;
  }
  function hire(count) {
    const before = D.roster.length; ctx.pull(count); const added = D.roster.length - before;
    if (!added) metrics.failedActions.push({ period: D.per.n, action: 'pull', value: count, cash: D.money });
    else metrics.paidHires += added;
    chooseTeam(); return !!added;
  }
  function headhunt(index) {
    const before = D.roster.length, ok = clickData('vGacha', 'hh', index, true);
    metrics.paidHires += D.roster.length - before; chooseTeam(); return ok;
  }
  function facility(key, reserve = 0) {
    const desc = run('FAC.find(f=>f.k===' + JSON.stringify(key) + ')');
    if (D.money - run('facCost(FAC.find(f=>f.k===' + JSON.stringify(key) + '))') < reserve) return false;
    const ok = clickData('vShop', 'fac', key, true);
    if (ok) metrics.facilityPurchases.push({ period: D.per.n, key: desc.k, level: D.fac[key] });
    return ok;
  }
  function kit(item = 'pen') {
    for (const c of D.team.map(id => D.roster.find(c => c.id === id))) {
      if (c.item !== 'fist') continue;
      if (clickData('vShop', 'buy', item, false)) { ctx.equip(c, item); ctx.misAdd('equip'); ctx.render(); }
    }
  }
  function rest() {
    let attempts = 0;
    while (D.roster.some(c => c.inj || c.sick || c.fat >= 55)) {
      const targets = D.roster.filter(c => c.fat > 0 || c.inj || c.sick).length;
      const n = ctx.restAll(); metrics.restSessions += n;
      assert.ok(n > 0 && ++attempts < 20, 'Free rest must restore a playable roster');
      assert.ok(n <= targets);
    }
    chooseTeam();
  }
  function train(perEmployee, reserve = 0) {
    const ids = D.team.slice();
    for (const id of ids) {
      const c = D.roster.find(c => c.id === id); let count = 0, guard = 0;
      while (count < perEmployee && guard++ < 150) {
        const r = ctx.SF.recommend(c); if (!r) break;
        const cost = ctx.SF.MENU[r.k].cost || 0;
        if (D.money - cost < reserve) break;
        const before = c.tr || 0, spent = D.per.spend; ctx.doTrain(c, r.k);
        metrics.trainingCost += D.per.spend - spent;
        if ((c.tr || 0) > before) { count++; metrics.trainingSessions++; }
        else if (r.k === 'rest') metrics.restSessions++;
        else break;
      }
    }
    rest();
  }
  function stats() {
    const team = D.team.map(id => D.roster.find(c => c.id === id)).filter(Boolean);
    return { teamPower: team.reduce((s, c) => s + ctx.SF.power(c), 0), rawStats: team.reduce((s, c) => s + Object.values(c.st).reduce((a, b) => a + b, 0), 0), roster: D.roster.length };
  }
  function open() {
    ctx.ensureDaily();
    if (!options.noLogin) { const before = D.money; ctx.loginBonus(); metrics.cashSources.login = D.money - before; }
    ctx.pull(10); chooseTeam();
    const before = D.money;
    ctx.B = { tut: 0, bt: { end: { w: 0 } }, reward: 0, promo: [] }; ctx.finishCPU(); ctx.B = null; ctx.render();
    metrics.cashSources.tutorial = D.money - before;
    return { money: D.money, stats: stats(), rarities: D.roster.map(c => c.rar), initialAges: D.roster.map(c => ctx.SF.age(c)) };
  }
  function battle(won, level = 0, contract = false, actual = false) {
    rest(); assert.ok(D.team.length > 0, 'A playable employee is available');
    ctx.lockPolicy();
    const team = D.team.map(id => D.roster.find(c => c.id === id));
    let ci = null;
    if (contract) ci = D.cases.findIndex(x => !x.done && x.lv <= level && (!run('CASES')[x.k].pre || run('CASES')[x.k].pre(team, x)));
    if (ci === -1) ci = null;
    const opponentLevel = ci == null ? level : D.cases[ci].lv;
    const enemy = actual ? ctx.rivalTeam(opponentLevel) : [team[0]];
    const bt = ctx.SF.newBattle(team, enemy);
    if (actual) {
      while (!bt.end && bt.t < 450) ctx.SF.resolve(bt, ctx.SF.cpuPick(bt, 0, 4), ctx.SF.cpuPick(bt, 1, opponentLevel));
      assert.ok(bt.end, 'Actual automatic battle terminates');
    } else {
      // Outcome-controlled sensitivity analysis: not an estimate of combat odds.
      bt.end = { w: won ? 0 : 1 }; bt.t = 20;
      if (won && bt.teams[0].length > 1) bt.teams[0][0].hp = 0;
      else if (!won) bt.teams[0].forEach(c => { c.hp = 0; });
    }
    const before = D.money;
    ctx.B = { cpu: opponentLevel, case: ci, ids: D.team.slice(), bt, reward: 0, promo: [] };
    ctx.finishCPU(); const result = { won: bt.end.w === 0, draw: bt.end.w === -1, turns: bt.t, pay: ctx.B.reward, cashDelta: D.money - before };
    ctx.B = null; ctx.render();
    return result;
  }
  return { ctx, run, D, metrics, hire, headhunt, facility, kit, rest, train, stats, open, battle };
}

const STRATEGIES = {
  lean: { label: '無料10人・追加支出なし', firstTraining: 0, laterTraining: 0 },
  develop: { label: '主力3人を10回育成＋ペン3本', firstTraining: 10, laterTraining: 3, kit: true },
  intensive: { label: '主力3人の初期30枠を育成', firstTraining: 30, laterTraining: 3 },
  cafe: { label: '食堂60万＋主力10回育成', firstTraining: 10, laterTraining: 3, cafe: true },
  sr: { label: 'SR確定75万＋主力10回育成', firstTraining: 10, laterTraining: 3, headhunt: 0 },
  singles: { label: '単発5人100万＋主力10回育成', firstTraining: 10, laterTraining: 3, singles: 5 },
  ten: { label: '追加10連180万を買える時点で購入', firstTraining: 0, laterTraining: 3, deferredTen: true },
  investment: { label: '主力10回育成・中小企業でジム投資', firstTraining: 10, laterTraining: 3, invest: true },
  contracts: { label: '主力10回育成＋可能な案件を優先', firstTraining: 10, laterTraining: 3, contracts: true }
};

function simulate({ seed = 20261214, strategy = 'develop', policy = 'balanced', wins = 5, periods = 1, level = 0, actual = false, neutralEvents = false } = {}) {
  const g = createGame(seed, { neutralEvents }), start = g.open(), plan = STRATEGIES[strategy];
  let tenBought = false; const reports = [], battles = []; let firstPlan;
  for (let period = 0; period < periods; period++) {
    assert.equal(g.ctx.choosePolicy(policy), true);
    if (period === 0) {
      if (plan.cafe) g.facility('cafe');
      if (plan.headhunt != null) g.headhunt(plan.headhunt);
      for (let i = 0; i < (plan.singles || 0); i++) g.hire(1);
      if (plan.kit) g.kit();
    }
    if (plan.invest && !g.D.fac.gym && g.run('rankIx()') >= 1) g.facility('gym', 30);
    g.train(period === 0 ? plan.firstTraining : plan.laterTraining);
    if (period === 0) firstPlan = { cash: g.D.money, trainingCost: g.metrics.trainingCost, trainingSessions: g.metrics.trainingSessions, stats: g.stats() };
    for (let game = 0; game < 10; game++) {
      if (plan.deferredTen && !tenBought && g.D.money >= g.run('pull10Cost()')) {
        tenBought = g.hire(10); if (tenBought) g.train(10);
      }
      // Evenly spread exact W/L results, avoiding an artificial winning streak.
      const won = Math.floor((game + 1) * wins / 10) > Math.floor(game * wins / 10);
      battles.push(g.battle(won, level, plan.contracts, actual));
    }
    assert.ok(g.D.lastKessan && g.D.per.games === 0, 'Ten games close exactly one period');
    const report = clone(g.D.lastKessan);
    assert.equal(g.D.pendingRetire.length, 0, 'This horizon ends before mandatory retirement');
    reports.push({ ...report, cash: g.D.money, score: g.D.score, team: g.stats(), budgetDeltaFromStart: g.D.money - start.money });
    // Player explicitly acknowledges the completed report. No employee choices
    // are skipped: all initial employees are below retirement within 20 periods.
    g.D.lastKessan = null;
  }
  return { seed, strategy, policy, outcomeModel: actual ? 'actual-auto' : 'fixed-wins', prescribedWinsPerTen: actual ? null : wins, level: level + 1, start, firstPlan, reports, metrics: g.metrics, final: { cash: g.D.money, score: g.D.score, red: g.D.red || 0, rank: g.run('rankOf(D.score)'), ...g.stats(), games: g.D.games, wins: battles.filter(b => b.won).length, draws: battles.filter(b => b.draw).length, meanTurns: actual ? battles.reduce((s, b) => s + b.turns, 0) / battles.length : null } };
}

function distribution(values) {
  const a = values.slice().sort((x, y) => x - y), q = p => a[Math.floor((a.length - 1) * p)];
  return { min: a[0], p10: q(.1), median: q(.5), p90: q(.9), max: a.at(-1), mean: Math.round(a.reduce((s, v) => s + v, 0) / a.length * 100) / 100 };
}
function aggregate(runs, config) {
  return { ...config, samples: runs.length,
    cash: distribution(runs.map(r => r.final.cash)), minCash: distribution(runs.map(r => r.metrics.minCash)),
    firstPlanCash: distribution(runs.map(r => r.firstPlan.cash)),
    score: distribution(runs.map(r => r.final.score)), teamPower: distribution(runs.map(r => r.final.teamPower)),
    actualWinFraction: config.actual ? distribution(runs.map(r => r.final.wins / r.final.games)) : null,
    actualMeanTurns: config.actual ? distribution(runs.map(r => r.final.meanTurns)) : null,
    trainingCost: distribution(runs.map(r => r.metrics.trainingCost)), trainingSessions: distribution(runs.map(r => r.metrics.trainingSessions)),
    openingGrowth: distribution(runs.map(r => r.firstPlan.stats.rawStats - r.start.stats.rawStats)),
    firstPeriodRedFraction: runs.filter(r => r.reports[0].bal < 0).length / runs.length,
    repeatedRedFraction: runs.filter(r => r.reports.some(p => p.red >= 2)).length / runs.length,
    firstMiddleCompanyPeriod: distribution(runs.map(r => { const i = r.reports.findIndex(p => p.score >= 1500); return i < 0 ? config.periods + 1 : i + 1; })),
    periods: Array.from({ length: config.periods }, (_, i) => ({ n: i + 1, cash: distribution(runs.map(r => r.reports[i].cash)), score: distribution(runs.map(r => r.reports[i].score)), sales: distribution(runs.map(r => r.reports[i].sales)), spend: distribution(runs.map(r => r.reports[i].spend)), bonus: distribution(runs.map(r => r.reports[i].bonus || 0)), closing: distribution(runs.map(r => r.reports[i].total)) })),
    examples: [runs[0]]
  };
}

function floorCases() {
  const results = [];
  for (const event of ['none', 'slump', 'boom']) for (const debt of [false, true]) {
    const g = createGame(5, { startMoney: 0, event, noLogin: true, noAchievements: true, noMissions: true, neutralEvents: true, noGoals: true });
    g.open(); g.D.money = 0; g.D.per.debt = debt ? 1 : 0; g.D.goal = { k: 'win', n: 6, pay: 25, pen: 10 };
    g.D.roster.forEach(c => { c.sick = 3; c.inj = 2; c.fat = 100; });
    g.rest(); const healthRecovered = g.D.roster.every(c => !c.sick && !c.inj && c.fat < 55);
    const matchPay = g.run('cpuReward(0,false)');
    for (let i = 0; i < 10; i++) g.battle(false);
    results.push({ event, debt, healthRecovered, lossPay: matchPay, sales: g.D.lastKessan.sales, closing: g.D.lastKessan.total, goal: g.D.lastKessan.goal.v, cashAfterTenLosses: g.D.money, negativeCash: g.metrics.minCash < 0 });
  }
  return results;
}

function recruitment(samples = 10000) {
  const rows = [];
  for (const n of [1, 10]) {
    const g = createGame(11000 + n, { noAchievements: true, noMissions: true, noGoals: true });
    let high = 0, ssr = 0, ur = 0, sumHigh = 0, sumPower = 0;
    g.D.free10 = false;
    for (let i = 0; i < samples; i++) {
      g.D.money = 1000000; g.D.roster = []; g.D.team = []; g.ctx.pull(n);
      const rares = g.D.roster.map(c => c.rar);
      high += rares.some(r => ['SR', 'SSR', 'UR'].includes(r)); ssr += rares.some(r => ['SSR', 'UR'].includes(r)); ur += rares.includes('UR');
      sumHigh += rares.filter(r => ['SR', 'SSR', 'UR'].includes(r)).length;
      sumPower += Math.max(...g.D.roster.map(c => g.ctx.SF.power(c)));
    }
    rows.push({ count: n, samples, normalPrice: n === 1 ? g.run('PULL1') : g.run('PULL10'), hireEventPrice: n === 1 ? g.run('PULL1') : g.run('PULL10_HIRE'), atLeastSR: high / samples, atLeastSSR: ssr / samples, atLeastUR: ur / samples, meanHighEmployees: sumHigh / samples, meanBestInitialPower: sumPower / samples });
  }
  const g = createGame(47);
  return { random: rows, headhunt: clone(g.run('HH')), rarityProbabilities: Object.fromEntries(Object.entries(g.ctx.SF.RAR).map(([k, v]) => [k, v.p])) };
}

function spendingStress() {
  const g = createGame(20261214, { noAchievements: true, noMissions: true, neutralEvents: true, noGoals: true });
  g.open(); const periods = [];
  for (let p = 0; p < 4; p++) {
    g.ctx.choosePolicy('balanced');
    const opening = g.D.money, hired = g.headhunt(0);
    g.train(p === 0 ? 10 : 3);
    g.D.goal = { k: 'win', n: 6, pay: 25, pen: 10 };
    const beforeBattles = g.D.money, lossPay = g.run('cpuReward(0,false)');
    for (let i = 0; i < 10; i++) g.battle(false);
    periods.push({ n: p + 1, opening, hiredSR: hired, beforeBattles, lossPay, report: clone(g.D.lastKessan), ending: g.D.money, nextDebt: !!g.D.per.debt });
    g.D.lastKessan = null;
  }
  return { plan: 'Each period attempt one SR headhunt, then first-period 10 or later 3 trainings per team member. Ten losses; no mission/achievement windfalls; neutral events; an unmet 10-cost goal.', periods, minCash: g.metrics.minCash, refusedActions: g.metrics.failedActions };
}

function actualScenarios(samples = 32) {
  const configs = [
    { strategy: 'lean', policy: 'balanced' },
    { strategy: 'develop', policy: 'balanced' },
    { strategy: 'develop', policy: 'training' },
    { strategy: 'develop', policy: 'sales' },
    { strategy: 'intensive', policy: 'balanced' },
    { strategy: 'sr', policy: 'balanced' }
  ];
  return configs.map(base => {
    const config = { ...base, actual: true, wins: null, periods: 3, level: 0 };
    return aggregate(Array.from({ length: samples }, (_, i) => simulate({ ...config, seed: 20261214 + i })), config);
  });
}

function main() {
  const samplesArg = process.argv.indexOf('--samples'), samples = samplesArg < 0 ? 64 : Number(process.argv[samplesArg + 1]);
  assert.ok(Number.isInteger(samples) && samples >= 1 && samples <= 1000);
  const baseSeed = 20261214, opening = [], longTerm = [];
  for (const strategy of ['lean', 'develop', 'intensive', 'cafe', 'sr', 'singles', 'ten', 'contracts']) {
    for (const policy of ['balanced', 'training', 'sales']) for (const wins of [0, 2, 5, 8, 10]) {
      const config = { strategy, label: STRATEGIES[strategy].label, policy, wins, periods: 1, level: 0 };
      opening.push(aggregate(Array.from({ length: samples }, (_, i) => simulate({ ...config, seed: baseSeed + i })), config));
    }
    process.stderr.write('Opening scenarios complete: ' + strategy + '\n');
  }
  for (const strategy of ['develop', 'investment', 'contracts']) for (const policy of ['balanced', 'training', 'sales']) for (const wins of [0, 2, 5, 8]) {
    const config = { strategy, label: STRATEGIES[strategy].label, policy, wins, periods: 10, level: 0 };
    longTerm.push(aggregate(Array.from({ length: samples }, (_, i) => simulate({ ...config, seed: baseSeed + i })), config));
    if (wins === 8) process.stderr.write('Long-term scenarios complete: ' + strategy + '/' + policy + '\n');
  }
  const levels = [];
  for (const level of [0, 1, 2, 3, 4]) {
    const config = { strategy: 'develop', policy: 'balanced', wins: 5, periods: 10, level };
    levels.push(aggregate(Array.from({ length: samples }, (_, i) => simulate({ ...config, seed: baseSeed + i })), config));
  }
  const report = {
    source: 'salary.html', sourceSha256: crypto.createHash('sha256').update(source).digest('hex'), seed: baseSeed, samples,
    measurementScope: { caseKinds: Object.keys(createGame(baseSeed).run('CASES')).length, note: 'This run uses the source hash above. Later source changes, including the contract pool, can change sampled outcomes.' },
    method: {
      authoritativeLogic: ['SF.newChar/train/recommend/yearEnd/promoGift/afterBattle', 'pull', 'vGacha headhunt callback', 'vShop purchase/invest callbacks', 'choosePolicy', 'doTrain/restAll', 'misAdd/misBattle', 'finishCPU/settle/addSales', 'newMissions/newGoal/newCases/rollEvent', 'loginBonus/achCheck'],
      outcomes: 'Exact 0/2/5/8/10 wins per ten matches are prescribed sensitivity cases, not measured combat win probabilities. Prescribed wins have one KO and an empty action log, so perfect/guard/affinity/large-charge/switch bonuses are not invented.',
      included: 'Start 150; actual free ten-hire; one initial login; first practice reward; achievements; paid training/recovery; purchases; random period events and goals/missions; fiscal transitions; age/health/promotion; actual daily mission progression without automatic claiming.',
      excluded: 'Unclaimed daily rewards, optional random post-match employee events, item drops, repeat-day login/gifts, OJT/subordinates, optional cash for poaching, and retirement after year 20. These choices and windfalls can improve the real outcome.',
      horizons: '10-period scenarios are 100 matches and do not reach retirement for initial recruits aged 22-34. Acknowledging closing reports is scripted; no retirement decision is skipped.',
      figures: 'All money is in 万. RNG seed and virtual clock are deterministic. Aggregate intervals show seed variation, not confidence intervals on real player win rates. Opening raw-stat change includes employee replacement in recruitment strategies.',
      actualBattleScenarios: 'Six coupled three-period runs use SF.resolve + SF.cpuPick(side 0,4) versus period-fixed rivalTeam(0), with actual logs/bonuses. These are model-controlled automatic games, not observations of human players.'
    }, strategies: STRATEGIES, opening, longTerm, levels, floor: floorCases(), recruitment: recruitment(Math.max(10000, samples * 100)), spendingStress: spendingStress(), actual: actualScenarios(Math.min(samples, 32))
  };
  const output = path.join(root, 'docs', 'economy-results-20261214.json');
  fs.mkdirSync(path.dirname(output), { recursive: true }); fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ output: path.relative(root, output), samples, openingGroups: opening.length, longTermGroups: longTerm.length, levelGroups: levels.length, floor: report.floor }, null, 2));
}
if (require.main === module) main();
module.exports = { createGame, simulate, aggregate, STRATEGIES, floorCases, recruitment, spendingStress, actualScenarios };
