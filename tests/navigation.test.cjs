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

function employee(id, stat = 30, extra = {}) {
  const keys = ['pow', 'sta', 'spd', 'tec', 'ref', 'tgh'];
  return {
    id, name: id, rar: 'N', sp: 'human', gen: 'm', seed: 1,
    age0: 30, yr: 0, tr: 0, bt: 0, fat: 0, inj: 0, sick: 0,
    item: 'fist', traits: [], dept: '営業部', w: 0, l: 0,
    st: Object.fromEntries(keys.map(k => [k, stat])),
    cap: Object.fromEntries(keys.map(k => [k, 100])), ...extra
  };
}

function game(saved) {
  const calls = {generated: 0, saves: 0, renders: 0, resumes: 0, toasts: [], clearedTimers: []};
  const D = saved || {
    money: 1000, roster: [], team: [], fac: {}, cleared: {},
    per: {n: 1, games: 0, sales: 0, spend: 0, w: 0, l: 0}
  };
  const context = vm.createContext({
    D, B: null, S: null, shownT: -1, tab: 'battle', bulk: null,
    PER_N: 10, canReliefHire: () => false,
    saveD: () => { calls.saves++; }, render: () => { calls.renders++; },
    resumeBusiness: () => { calls.resumes++; },
    toast: text => calls.toasts.push(text), hist() {}, sfx() {}, setTimeout() {},
    clearTimeout: timer => calls.clearedTimers.push(timer),
    facV: (_key, defaultValue) => defaultValue,
    esc: value => String(value).replace(/[&<>"']/g, c =>
      ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])),
    itTxt: item => item,
    window: {__autoT: 17, scrollTo() {}}
  });
  const run = code => vm.runInContext(code, context);
  run(section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;');
  let seed = 719;
  context.SF.setRng(() => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
  const generate = context.SF.cpuTeam;
  context.SF.cpuTeam = (...args) => { calls.generated++; return generate(...args); };
  run([
    'const byId=id=>D.roster.find(c=>c.id===id);',
    section('function pendingBusiness()', '\n'),
    section('const POLICIES=', '/* 期ごとのイベント'),
    section('function applyMods()', '\n'),
    section('const era=', '\n'),
    section('const CPU=[', '/* フレンド対戦用チーム'),
    section('function activeBattle()', 'function homeStep()'),
    section('function homeStep()', 'function runHomeStep('),
    section('function go(', '\n'),
    section('function startCPU(', '/* ---------- fight view'),
    'applyMods();'
  ].join('\n'));
  return {context, run, calls};
}

test('home guidance supports affordable early training after more than three battles', () => {
  const g = game();
  Object.assign(g.context.D, {tutDone: true, games: 20,
    roster: [employee('A'), employee('B'), employee('C')], team: ['A', 'B', 'C']});
  const step = g.run('homeStep()');
  assert.equal(step.k, 'train');
  assert.equal(step.id, 'A');
  assert.match(step.text, /0\/10回/);
  g.context.D.money = 0;
  assert.equal(g.run('homeStep().k'), 'battle', 'No paid training is recommended without funds');
  g.context.D.money = 100;
  for (const c of g.context.D.roster) c.tr = 10;
  assert.equal(g.run('homeStep().k'), 'battle', 'A trained team is directed to the next opponent');
  g.context.D.roster.push(employee('newcomer'));
  g.context.D.team[0] = 'newcomer';
  assert.equal(g.run('homeStep().id'), 'newcomer', 'Replacing a team member can surface training again');
});

test('home guidance prioritizes fatigue and pending business before paid training', () => {
  const g = game();
  Object.assign(g.context.D, {tutDone: true, games: 20,
    roster: [employee('A', 30, {fat: 60}), employee('B'), employee('C')], team: ['A', 'B', 'C']});
  assert.equal(g.run('homeStep().k'), 'rest');
  g.context.D.lastKessan = {n: 1};
  assert.equal(g.run('homeStep().k'), 'resume');
});

test('automatic team chooses the strongest healthy employees and preserves roster order', () => {
  const g = game();
  const people = [employee('injured', 99, {inj: 1}), employee('low', 25),
    employee('sick', 98, {sick: 3}), employee('strong', 70),
    employee('medium', 50), employee('reserve', 20)];
  g.context.D.roster = people;
  const originalOrder = people.map(c => c.id);
  g.run('autoTeam()');
  assert.equal(g.run('JSON.stringify(D.team)'), '["strong","medium","low"]');
  assert.deepEqual(people.map(c => c.id), originalOrder);
  assert.equal(g.calls.saves, 1);
  assert.equal(g.calls.renders, 1);
});

test('automatic team can choose fewer than three employees and cannot change a live fight', () => {
  const g = game();
  g.context.D.roster = [employee('A', 25), employee('B', 50), employee('sick', 90, {sick: 1})];
  g.run('autoTeam()');
  assert.equal(g.run('JSON.stringify(D.team)'), '["B","A"]');
  g.context.D.team = ['A'];
  g.context.B = {bt: {end: null}};
  g.run('autoTeam()');
  assert.deepEqual(g.context.D.team, ['A']);
  assert.equal(g.calls.saves, 1, 'A blocked edit does not save or change the team');
});

test('rival preview stays fixed within a period and survives saved-data reload', () => {
  const g = game();
  const first = g.run('rivalTeam(2)');
  const savedTeam = JSON.stringify(first);
  assert.equal(g.calls.generated, 1);
  assert.equal(g.run('rivalTeam(2)'), first);
  g.context.D.per.games = 7;
  g.context.D.per.policy = 'sales';
  g.context.D.per.policyChosen = true;
  g.run('rivalHTML(2,[])');
  assert.equal(g.calls.generated, 1, 'Revisiting or progressing within the period cannot reroll opponents');
  assert.equal(JSON.stringify(g.run('rivalTeam(2)')), savedTeam);
  const loaded = game(JSON.parse(JSON.stringify(g.context.D)));
  assert.equal(JSON.stringify(loaded.run('rivalTeam(2)')), savedTeam);
  assert.equal(loaded.calls.generated, 0);
});

test('entering a new period replaces rival teams and invalidates old level caches', () => {
  const g = game();
  const first = JSON.stringify(g.run('rivalTeam(0)'));
  g.run('rivalTeam(2)');
  assert.equal(g.calls.generated, 2);
  g.context.D.per.n = 2;
  const next = JSON.stringify(g.run('rivalTeam(0)'));
  assert.notEqual(next, first);
  assert.equal(g.context.D.rivals.period, 2);
  assert.deepEqual(Object.keys(g.context.D.rivals.teams), ['0']);
  g.run('rivalTeam(2)');
  assert.equal(g.calls.generated, 4);
});

test('CPU battle uses the exact previewed employees and does not mutate their cached data', () => {
  const g = game();
  g.context.D.roster = [employee('A'), employee('B'), employee('C')];
  g.context.D.team = ['A', 'B', 'C'];
  const preview = g.run('rivalTeam(2)');
  const before = JSON.stringify(preview);
  const previewHTML = g.run('rivalHTML(2,teamChars())');
  for (const person of preview) assert.ok(previewHTML.includes(person.name));
  g.run('startCPU(2)');
  const fight = g.context.B;
  assert.equal(fight.cpu, 2);
  assert.equal(JSON.stringify(fight.bt.teams[1].map(c => c.id)), JSON.stringify(preview.map(c => c.id)));
  assert.equal(JSON.stringify(fight.bt.teams[1].map(c => c.name)), JSON.stringify(preview.map(c => c.name)));
  assert.equal(JSON.stringify(fight.bt.teams[1].map(c => c.item)), JSON.stringify(preview.map(c => c.item)));
  assert.equal(g.calls.generated, 1, 'Starting a battle must not regenerate the preview');
  assert.equal(g.context.D.per.policyChosen, true);
  assert.equal(g.context.D.per.policy, 'balanced');
  g.context.SF.resolve(fight.bt, 'T', 'T');
  assert.equal(JSON.stringify(preview), before, 'Turn resolution operates on fighters, not the roster cache');
});

test('pending settlement, retirement or inheritance prevents CPU battles and resumes the procedure', () => {
  for (const pending of ['settlement', 'retirement', 'inheritance']) {
    const g = game();
    g.context.D.roster = [employee('A')];
    g.context.D.team = ['A'];
    if (pending === 'settlement') g.context.D.lastKessan = {n: 1};
    if (pending === 'retirement') g.context.D.pendingRetire = ['A'];
    if (pending === 'inheritance') g.context.D.pendingInheritance = [{from: employee('former')}];
    g.run('startCPU(0)');
    assert.equal(g.context.B, null, pending);
    assert.equal(g.calls.generated, 0, pending);
    assert.equal(g.calls.resumes, 1, pending);
    assert.equal(g.calls.saves, 0, pending);
    assert.equal(g.context.D.per.policyChosen, false, pending);
  }
});

test('CPU start preserves a live fight and rejects an unhealthy team before generating opponents', () => {
  const g = game();
  g.context.D.roster = [employee('A', 30, {inj: 2})];
  g.context.D.team = ['A'];
  g.run('startCPU(0)');
  assert.equal(g.context.B, null);
  assert.equal(g.calls.generated, 0);
  assert.equal(g.context.D.per.policyChosen, false);
  assert.match(g.calls.toasts[0], /出場できません/);
  g.context.D.roster[0].inj = 0;
  const current = {bt: {end: null}, marker: 'existing'};
  g.context.B = current;
  g.run('startCPU(0)');
  assert.equal(g.context.B, current);
  assert.equal(g.calls.generated, 0);
});

test('an unfinished CPU or online battle cannot be abandoned by changing tabs', () => {
  for (const kind of ['B', 'S']) {
    const g = game();
    const ongoing = {bt: {end: null}};
    g.context[kind] = ongoing;
    g.context.D.tab = 'battle';
    g.context.shownT = 7;
    g.run('go("home")');
    assert.equal(g.context[kind], ongoing);
    assert.equal(g.context.tab, 'battle');
    assert.equal(g.context.D.tab, 'battle');
    assert.equal(g.context.shownT, 7);
    assert.equal(g.calls.saves, 0);
    assert.equal(g.calls.renders, 0);
    assert.deepEqual(g.calls.clearedTimers, []);
    assert.match(g.calls.toasts[0], /対戦中/);
  }
});

test('leaving a finished CPU result clears the fight and timer so it cannot reappear', () => {
  const g = game();
  g.context.B = {bt: {end: {w: 0}}};
  g.context.shownT = 7;
  g.run('go("home")');
  assert.equal(g.context.B, null);
  assert.equal(g.context.shownT, -1);
  assert.equal(g.context.tab, 'home');
  assert.equal(g.context.D.tab, 'home');
  assert.deepEqual(g.calls.clearedTimers, [17]);
  assert.equal(g.calls.saves, 1);
  assert.equal(g.calls.renders, 1);
  g.run('go("train");go("battle")');
  assert.equal(g.context.B, null, 'Returning to battle opens its lobby rather than the old result');
  assert.deepEqual(g.calls.clearedTimers, [17], 'The ended battle timer is cleared once');
});

test('selecting the battle tab itself preserves a finished CPU result for review', () => {
  const g = game();
  const finished = {bt: {end: {w: 0}}};
  g.context.B = finished;
  g.context.shownT = 7;
  g.run('go("battle")');
  assert.equal(g.context.B, finished);
  assert.equal(g.context.shownT, 7);
  assert.equal(g.context.tab, 'battle');
  assert.equal(g.context.D.tab, 'battle');
  assert.deepEqual(g.calls.clearedTimers, []);
  assert.equal(g.calls.saves, 1);
  assert.equal(g.calls.renders, 1);
});
