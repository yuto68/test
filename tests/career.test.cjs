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
  assert.ok(from >= 0 && to > from, `Source section exists: ${start}`);
  return source.slice(from, to);
}

function employee(id, focus = 'balanced') {
  const keys = ['pow', 'sta', 'spd', 'tec', 'ref', 'tgh'];
  return {
    id, name: id, focus, rar: 'N', sp: 'human', gen: 'm', seed: 1,
    age0: 30, yr: 0, tr: 0, bt: 0, fat: 0, inj: 0, sick: 0,
    item: 'fist', traits: [], dept: '営業部', w: 0, l: 0,
    st: Object.fromEntries(keys.map(k => [k, 20])),
    cap: Object.fromEntries(keys.map(k => [k, 100]))
  };
}

function game(savedPeriod = {}) {
  const calls = {saves: 0, renders: 0, resumes: 0, missions: [], history: [], toasts: []};
  const context = vm.createContext({
    D: {money: 1000, roster: [], items: {}, fac: {},
      per: {n: 1, games: 0, sales: 0, spend: 0, w: 0, l: 0, ...savedPeriod}},
    B: null, S: null, lastTrain: null,
    saveD: () => { calls.saves++; }, render: () => { calls.renders++; },
    resumeBusiness: () => { calls.resumes++; },
    hist: value => calls.history.push(value), toast: value => calls.toasts.push(value),
    misAdd: (event, count = 1) => calls.missions.push([event, count]),
    esc: value => String(value).replace(/[&<>"']/g, c =>
      ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])),
    sfx() {}, buzz() {}, dropItem: () => null
  });
  const run = code => vm.runInContext(code, context);
  run(section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;');
  context.SF.setRng(() => .5);
  run([
    section('function pendingBusiness()', '\n'),
    section('const PULL1=', 'const RANKS='),
    section('const FAC=[', '/* 大型プロジェクト'),
    section('const CPU=[', 'const teamChars='),
    section('function invest(', '/* ---------- 取引先からの案件'),
    section('function spend(', 'function addSales('),
    section('function trainingFocusHTML(', 'function vTrain()'),
    section('function doTrain(', '/* ---------- 採用')
  ].join('\n'));
  return {context, run, calls};
}

function trainToLimit(SF, person) {
  let attempts = 0;
  while (person.tr < SF.trLimit(person) && attempts++ < 150) {
    const choice = SF.recommend(person);
    if (!choice) break;
    assert.equal(SF.train(person, choice.k).err, undefined);
  }
  assert.equal(person.tr, 30);
  return person;
}

test('saved employees default to balanced focus and focused recommendations differ', () => {
  const {context: {SF}} = game();
  const old = employee('legacy');
  delete old.focus;
  assert.equal(SF.focusOf(old).k, 'balanced');
  old.focus = 'toString';
  assert.equal(SF.focusOf(old).k, 'balanced');
  assert.equal(SF.recommend(employee('power', 'power')).k, 'gym');
  assert.equal(SF.recommend(employee('endurance', 'endurance')).k, 'run');
  assert.equal(SF.recommend(employee('technique', 'technique')).k, 'dojo');
});

test('focus changes actual growth over a full training allocation', () => {
  const {context: {SF}} = game();
  const balanced = trainToLimit(SF, employee('balanced'));
  const power = trainToLimit(SF, employee('power', 'power'));
  const endurance = trainToLimit(SF, employee('endurance', 'endurance'));
  const technique = trainToLimit(SF, employee('technique', 'technique'));
  assert.ok(power.st.pow > balanced.st.pow + 10, 'Power focus builds more power');
  assert.ok(endurance.st.sta > balanced.st.sta + 10, 'Endurance focus builds more HP');
  assert.ok(technique.st.tec > balanced.st.tec + 10, 'Technique focus builds more technique');
  for (const person of [balanced, power, endurance, technique]) {
    for (const [key] of SF.STATS) assert.ok(person.st[key] <= person.cap[key]);
  }
});

test('recommendation still prioritizes recovery and stops at training or stat caps', () => {
  const {context: {SF}} = game();
  for (const issue of [{inj: 1}, {sick: 2}, {fat: 55}]) {
    const person = Object.assign(employee('recover', 'power'), issue, {tr: 30});
    assert.equal(SF.recommend(person).k, 'rest');
  }
  const person = employee('capped', 'power');
  person.tr = 30;
  assert.equal(SF.recommend(person), null);
  person.tr = 0;
  person.st = {...person.cap};
  assert.equal(SF.recommend(person), null);
  person.st.sta = 20;
  assert.equal(SF.recommend(person).k, 'run', 'Capped target stats do not waste training');
});

test('focus UI shows measured values and selected policy targets', () => {
  const g = game();
  g.context.person = employee('A&B', 'power');
  g.context.person.st.pow = 50;
  const html = g.run('trainingFocusHTML(person)');
  assert.match(html, /A&amp;B/);
  assert.match(html, /value="power" selected/);
  assert.match(html, /50 \/ 100（50%）/);
  assert.match(html, /aria-label="パワーの到達度"[^>]*aria-valuenow="50"/);
  assert.match(html, /ディフェンス/);
  assert.doesNotMatch(html, /aria-label="HPの到達度"/);
});

test('each period permits one policy choice and records it in saved state', () => {
  const g = game();
  assert.equal(g.run('policyLocked()'), false);
  assert.equal(g.run('choosePolicy("training")'), true);
  assert.equal(g.context.D.per.policy, 'training');
  assert.equal(g.context.D.per.policyChosen, true);
  assert.equal(g.run('policyV("grow")'), 1.15);
  assert.equal(g.run('policyV("sales")'), .9);
  assert.equal(g.run('choosePolicy("sales")'), false);
  assert.equal(g.context.D.per.policy, 'training');
  assert.equal(g.calls.saves, 1);
  assert.match(g.run('policyHTML()'), /育成重視/);
  assert.doesNotMatch(g.run('policyHTML()'), /data-policy=/);
  const restored = game(g.context.D.per);
  assert.equal(restored.run('policyNow()'), 'training');
  assert.equal(restored.run('policyLocked()'), true);
});

test('starting paid spending or investment locks standard policy but a free action does not', () => {
  for (const action of ['spend(1)', 'invest(30)']) {
    const g = game();
    g.run(action);
    assert.equal(g.run('policyNow()'), 'balanced');
    assert.equal(g.run('policyLocked()'), true);
    assert.equal(g.run('choosePolicy("sales")'), false);
  }
  const g = game();
  g.run('spend(0)');
  assert.equal(g.run('policyLocked()'), false);
  assert.equal(g.run('choosePolicy("sales")'), true);
});

test('existing active periods cannot choose a favorable policy retroactively', () => {
  for (const used of [{games: 1}, {spend: 1}, {inv: 30}, {training: 1}]) {
    const g = game(used);
    assert.equal(g.context.D.per.policy, 'balanced');
    assert.equal(g.context.D.per.policyChosen, true);
    assert.equal(g.run('choosePolicy("training")'), false);
  }
});

test('mandatory rehiring remains an expense without consuming the new period policy choice', () => {
  const g = game();
  g.run('spend(35,true)');
  assert.equal(g.context.D.money, 965);
  assert.equal(g.context.D.per.spend, 35, 'Rehiring still counts in period finances');
  assert.equal(g.context.D.per.hrSpend, 35);
  assert.equal(g.run('policyLocked()'), false);
  const restored = game(g.context.D.per);
  assert.equal(restored.run('policyLocked()'), false, 'Reloading does not lock an exempt payment');
  assert.equal(restored.run('choosePolicy("training")'), true);
  assert.match(g.run('policyHTML()'), /再雇用手続き/);
});

test('a later normal expense locks standard policy even after mandatory rehiring', () => {
  const g = game();
  g.run('spend(35,true);spend(1)');
  assert.equal(g.context.D.per.spend, 36);
  assert.equal(g.context.D.per.hrSpend, 35);
  assert.equal(g.context.D.money, 964);
  assert.equal(g.run('policyLocked()'), true);
  assert.equal(g.run('choosePolicy("sales")'), false);
});

test('policy changes real training growth and CPU victory pay, but not defeat pay', () => {
  const outcomes = {};
  for (const key of ['balanced', 'training', 'sales']) {
    const g = game();
    g.run(`choosePolicy("${key}")`);
    const person = employee(key);
    const out = g.context.SF.train(person, 'gym');
    outcomes[key] = {gain: out.gain.pow, win: g.run('cpuReward(0)'), loss: g.run('cpuReward(0,false)')};
  }
  assert.ok(outcomes.training.gain > outcomes.balanced.gain);
  assert.ok(outcomes.balanced.gain > outcomes.sales.gain);
  assert.equal(outcomes.balanced.win, 15);
  assert.equal(outcomes.training.win, 14);
  assert.equal(outcomes.sales.win, 17);
  for (const outcome of Object.values(outcomes)) assert.equal(outcome.loss, 5);
});

test('automatic training follows personal focus and counts only actual training sessions', () => {
  const values = {};
  for (const focus of ['power', 'endurance']) {
    const g = game();
    const person = employee(focus, focus);
    g.context.D.roster = [person];
    g.context.person = person;
    g.run('autoTrain(person)');
    assert.equal(person.tr, 30);
    assert.equal(g.context.D.per.training, 30);
    assert.equal(g.context.D.per.policy, 'balanced');
    assert.equal(g.context.D.per.policyChosen, true);
    assert.ok(g.context.D.money < 1000);
    values[focus] = person.st;
  }
  assert.ok(values.power.pow > values.endurance.pow + 15);
  assert.ok(values.endurance.sta > values.power.sta + 15);
});

test('failed training does not consume a policy choice or training count', () => {
  for (const failure of ['no-money', 'injured', 'cap']) {
    const g = game();
    g.context.person = employee(failure);
    if (failure === 'no-money') g.context.D.money = 0;
    if (failure === 'injured') g.context.person.inj = 2;
    if (failure === 'cap') g.context.person.tr = 30;
    const before = JSON.stringify(g.context.person);
    g.run('doTrain(person,"gym")');
    assert.equal(JSON.stringify(g.context.person), before);
    assert.equal(g.context.D.per.training || 0, 0);
    assert.equal(g.run('policyLocked()'), false);
  }
});

test('rest all recovers only affected employees once, for free, and persists the result', () => {
  const g = game();
  const healthy = employee('healthy');
  const tired = Object.assign(employee('tired'), {fat: 100});
  const injured = Object.assign(employee('injured'), {inj: 2});
  const sick = Object.assign(employee('sick'), {sick: 3});
  const archived = Object.assign(employee('archive'), {ob: 'retire', sick: 2});
  g.context.D.roster = [healthy, tired, injured, sick, archived];
  assert.equal(g.run('restAll()'), 3);
  assert.equal(tired.fat, 45);
  assert.equal(injured.inj, 1);
  assert.equal(sick.sick, 2);
  assert.equal(archived.sick, 2);
  assert.deepEqual(healthy, employee('healthy'));
  assert.equal(g.context.D.money, 1000);
  assert.equal(g.context.D.per.training || 0, 0);
  assert.deepEqual(g.calls.missions, [['rest', 3]]);
  assert.equal(g.calls.saves, 1);
  assert.equal(g.calls.renders, 1);
  assert.match(g.calls.history[0], /3人.*無料/);
});

test('recovery and policy changes cannot mutate a live fight or pending business', () => {
  for (const busy of ['cpu', 'online', 'settlement', 'retirement', 'inheritance']) {
    const g = game();
    const person = Object.assign(employee(busy), {sick: 2, fat: 80});
    g.context.D.roster = [person];
    if (busy === 'cpu') g.context.B = {bt: {end: null}};
    if (busy === 'online') g.context.S = {bt: {end: null}};
    if (busy === 'settlement') g.context.D.lastKessan = {n: 1};
    if (busy === 'retirement') g.context.D.pendingRetire = ['A'];
    if (busy === 'inheritance') g.context.D.pendingInheritance = [{from: person}];
    assert.equal(g.run('restAll()'), 0, busy);
    assert.equal(g.run('choosePolicy("sales")'), false, busy);
    assert.equal(person.sick, 2);
    assert.equal(person.fat, 80);
    assert.equal(g.calls.saves, 0);
  }
});

test('a new period returns to neutral modifiers and allows a fresh policy choice', () => {
  const g = game();
  g.run('choosePolicy("training")');
  g.context.D.per = {n: 2, games: 0, sales: 0, spend: 0, w: 0, l: 0};
  g.run('applyMods()');
  assert.equal(g.run('policyNow()'), 'balanced');
  assert.equal(g.run('policyV("grow")'), 1);
  assert.equal(g.run('policyV("sales")'), 1);
  assert.equal(g.run('policyLocked()'), false);
  assert.equal(g.run('choosePolicy("sales")'), true);
});
