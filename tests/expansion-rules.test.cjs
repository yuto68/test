'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { seeded } = require('../scripts/simulate-battle-balance.cjs');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));
function engine() {
  const start = source.indexOf('const SF=(()=>{'), end = source.indexOf('if(typeof module!==', start);
  const context = vm.createContext({});
  vm.runInContext(source.slice(start, end) + '\nglobalThis.SF=SF;', context);
  context.SF.setRng(() => .5);
  return context.SF;
}
function employee(id, options = {}) {
  return { id, name: id, rar: 'SR', sp: 'human', gen: 'm', seed: 1, age0: 28,
    yr: 0, w: 0, l: 0, tr: 0, bt: 0, fat: 0, inj: 0, sick: 0,
    dept: '営業部', item: 'fist', traits: [],
    st: { pow: 30, spd: 30, sta: 130, tec: 30, ref: 30, tgh: 80 },
    cap: { pow: 130, spd: 130, sta: 130, tec: 130, ref: 130, tgh: 130 }, ...options };
}
function battle(SF, a = {}, b = {}, size = 1) {
  const bt = SF.newBattle(Array.from({length: size}, (_, i) => employee('a' + i, a)),
    Array.from({length: size}, (_, i) => employee('b' + i, b)));
  for (const team of bt.teams) for (const F of team) F.eva = 0;
  return bt;
}
const events = (bt, reason) => bt.log.flatMap(row => row.ev).filter(ev => ev.reason === reason);

test('UR rarity stays at 0.3 percent and its five species are selected with equal partitions', () => {
  const SF = engine();
  assert.equal(SF.RAR.UR.p, .003);
  for (const [x, expected] of [[0, 'UR'], [.002999, 'UR'], [.003, 'SSR'], [.024999, 'SSR']]) {
    SF.setRng(() => x); assert.equal(SF.rollRarity(), expected);
  }
  assert.deepEqual(Array.from(SF.UR_SPECIES), ['alien', 'fish', 'tanuki', 'robot', 'tsukumogami']);
  for (let i = 0; i < 5; i++) {
    const rng = seeded(42); let first = true;
    SF.setRng(() => first ? (first = false, (i + .5) / 5) : rng());
    const c = SF.newChar('UR');
    assert.equal(c.sp, SF.UR_SPECIES[i]);
    assert.ok(c.traits.includes(SF.SPECIES[c.sp].tr));
    assert.equal(SF.retAge(c), 65);
    assert.equal(SF.severance(c), 20);
  }
});

test('unknown species, culture and item ids safely use the existing defaults', () => {
  const SF = engine();
  for (const bad of [undefined, 'future-id', '__proto__', 'constructor']) {
    const F = SF.fighter(employee('old', {sp: bad, culture: bad, item: bad}));
    assert.equal(F.sp, 'human'); assert.equal(F.culture, 'balanced'); assert.equal(F.item, 'fist');
  }
});

test('the file moves exactly one charge on the first manual team swap and never manufactures charge', () => {
  const SF = engine(), bt = battle(SF, {item: 'file'}, {}, 3);
  bt.teams[0][0].ch = 3; bt.teams[0][1].ch = 1;
  SF.resolve(bt, 'S1', 'G');
  assert.deepEqual(Array.from(bt.teams[0], c => c.ch), [2, 2, 0]);
  SF.resolve(bt, 'S2', 'G'); SF.resolve(bt, 'S0', 'G');
  assert.equal(bt.teams[0].reduce((n, c) => n + c.ch, 0), 4);
  assert.equal(events(bt, 'file').length, 1);
});

test('a full recipient does not lose the donor charge and does not defer the first-swap bonus', () => {
  const SF = engine(), bt = battle(SF, {item: 'file'}, {}, 3);
  bt.teams[0][0].ch = 2; bt.teams[0][1].ch = 4;
  SF.resolve(bt, 'S1', 'G'); SF.resolve(bt, 'S2', 'G');
  assert.equal(bt.teams[0][0].ch, 2); assert.equal(bt.teams[0][2].ch, 0);
  assert.equal(events(bt, 'file').length, 0);
});

test('a prepared file relay reaches the three-charge guard penetration threshold without extra total charge', () => {
  const SF = engine(), relay = battle(SF, {item: 'file'}, {}, 2), control = copy(relay);
  for (const bt of [relay, control]) {bt.teams[0][0].ch = 1; bt.teams[0][1].ch = 2;}
  control.swapCount[0] = 1;
  SF.resolve(relay, 'S1', 'T'); SF.resolve(control, 'S1', 'T');
  assert.equal(relay.teams[0].reduce((n, F) => n + F.ch, 0), 3);
  assert.equal(control.teams[0].reduce((n, F) => n + F.ch, 0), 3);
  SF.resolve(relay, 'A', 'G'); SF.resolve(control, 'A', 'G');
  assert.ok(SF.cur(relay, 1).hp < SF.cur(control, 1).hp);
  assert.equal(SF.cur(control, 1).hp, SF.cur(control, 1).hpMax);
  assert.ok(SF.cur(relay, 0).hp > SF.cur(control, 0).hp, 'The passed charge prevents a full block and counterattack');
});

test('old and reloaded battle logs prevent a second first-swap equipment or trait activation', () => {
  const SF = engine(); let bt = battle(SF, {item: 'file', traits: ['代打の切り札']}, {}, 3);
  bt.teams[0][0].ch = 2;
  SF.resolve(bt, 'S1', 'G'); bt = copy(bt); delete bt.swapCount;
  SF.resolve(bt, 'S2', 'G');
  assert.equal(events(bt, 'file').length, 1); assert.equal(events(bt, 'pinch').length, 1);
  assert.equal(bt.swapCount[0], 2);
});

test('the timer delivers on the following turn end and cannot queue or overflow charges', () => {
  const SF = engine(), bt = battle(SF, {item: 'timer'});
  SF.resolve(bt, 'X', 'G');
  assert.equal(SF.cur(bt, 0).ch, 0); assert.equal(SF.cur(bt, 0).timerDue, 2);
  assert.equal(SF.valid(SF.cur(bt, 0)).includes('X'), false);
  SF.resolve(bt, 'T', 'G');
  assert.equal(SF.cur(bt, 0).ch, 3); assert.equal(SF.cur(bt, 0).timerDue, 0);
  SF.resolve(bt, 'X', 'G'); SF.resolve(bt, 'T', 'G');
  assert.equal(SF.cur(bt, 0).ch, 4);
  assert.equal(events(bt, 'timer-ready').length, 2);
  assert.equal(SF.valid(SF.cur(bt, 0)).includes('X'), false);
});

test('both reservation-turn damage and a later free jab cancel the timer', () => {
  const SF = engine(), bt = battle(SF, {item: 'timer'});
  SF.cur(bt, 1).ch = 1; SF.resolve(bt, 'X', 'A');
  assert.equal(SF.cur(bt, 0).timerDue, 0);
  SF.resolve(bt, 'X', 'T'); SF.resolve(bt, 'T', 'X');
  assert.equal(SF.cur(bt, 0).timerDue, 0);
  assert.equal(events(bt, 'timer-hit').length, 2);
  assert.equal(events(bt, 'timer-ready').length, 0);
});

test('the timer has no PC damage penalty and a dodged attack does not cancel it', () => {
  const SF = engine(), reserve = battle(SF, {item: 'timer'}), normal = copy(reserve);
  SF.cur(reserve, 1).ch = SF.cur(normal, 1).ch = 1;
  SF.resolve(reserve, 'X', 'A'); SF.resolve(normal, 'T', 'A');
  assert.equal(SF.cur(reserve, 0).hp, SF.cur(normal, 0).hp);
  const dodge = battle(SF, {item: 'timer'}); SF.cur(dodge, 0).eva = 100; SF.cur(dodge, 1).ch = 1;
  SF.resolve(dodge, 'X', 'A'); assert.equal(SF.cur(dodge, 0).timerDue, 2);
});

test('manual swapping cancels the timer and a saved reservation matures only once', () => {
  const SF = engine(), swapped = battle(SF, {item: 'timer'}, {}, 2);
  SF.resolve(swapped, 'X', 'G'); SF.resolve(swapped, 'S1', 'G'); SF.resolve(swapped, 'S0', 'G');
  assert.equal(swapped.teams[0][0].timerDue, 0); assert.equal(events(swapped, 'timer-ready').length, 0);
  let saved = battle(SF, {item: 'timer'}); SF.resolve(saved, 'X', 'G'); saved = copy(saved);
  SF.resolve(saved, 'G', 'T'); SF.resolve(saved, 'G', 'T');
  assert.equal(SF.cur(saved, 0).ch, 2); assert.equal(events(saved, 'timer-ready').length, 1);
});

test('the pinch trait adds twenty critical points for exactly the turn after the first swap', () => {
  const SF = engine(), bt = battle(SF, {traits: ['代打の切り札']}, {}, 2);
  SF.setRng(() => .25); SF.resolve(bt, 'S1', 'G');
  SF.cur(bt, 0).ch = 1; SF.resolve(bt, 'A', 'T');
  assert.equal(bt.log[1].ev.find(ev => ev.k === 'hit').crit, true);
  SF.cur(bt, 0).ch = 1; SF.resolve(bt, 'A', 'T');
  assert.equal(bt.log[2].ev.find(ev => ev.k === 'hit').crit, false);
  SF.resolve(bt, 'S0', 'G'); assert.equal(events(bt, 'pinch').length, 1);
});

test('last focus requires losing teammates and discounts only one positive-cost skill', () => {
  const SF = engine(), solo = battle(SF, {item: 'umb', traits: ['土壇場の集中']});
  SF.resolve(solo, 'G', 'G');
  assert.equal(SF.skillOf(SF.cur(solo, 0)).cost, 1);
  const bt = battle(SF, {item: 'umb', traits: ['土壇場の集中']}, {}, 2);
  SF.cur(bt, 0).hp = 1; SF.cur(bt, 1).ch = 3; SF.resolve(bt, 'T', 'A');
  const last = SF.cur(bt, 0); assert.equal(last.lastSolo, true);
  assert.equal(last.ch, 1, 'Existing last-survivor charge remains intact');
  last.ch = 0; assert.equal(SF.valid(last).includes('X'), true);
  SF.resolve(bt, 'X', 'G');
  assert.equal(last.lastFocusUsed, true); assert.equal(last.ch, 0);
  assert.equal(SF.valid(last).includes('X'), false);
  const restored = copy(bt); SF.cur(restored, 0).ch = 0;
  assert.equal(SF.skillOf(SF.cur(restored, 0)).cost, 1);
  last.fav = ''; assert.equal(SF.skillOf(last).cost, 0);
});

test('last focus and guts remain single-use when combined with the last-survivor bonus', () => {
  const SF = engine(), bt = battle(SF, {item: 'umb', traits: ['土壇場の集中', '根性']}, {}, 2);
  bt.teams[0][0].traits = []; bt.teams[0][0].hp = 1; SF.cur(bt, 1).ch = 3;
  SF.resolve(bt, 'T', 'A'); const last = SF.cur(bt, 0); last.hp = 1; SF.cur(bt, 1).ch = 3;
  SF.resolve(bt, 'X', 'A');
  assert.equal(last.hp, 1); assert.equal(last.guts, false); assert.equal(last.lastFocusUsed, true);
  assert.equal(last.ch, 1, 'The discounted skill leaves the existing charge, but creates none');
  SF.cur(bt, 1).ch = 3; SF.resolve(bt, 'T', 'A'); assert.equal(bt.end.w, 1);
});

test('robot reserve power restores one charge once, including overlapping timer and normal charge breaks', () => {
  const SF = engine(), bt = battle(SF, {sp: 'robot', item: 'timer', traits: ['予備電源']});
  SF.resolve(bt, 'X', 'T'); SF.resolve(bt, 'T', 'A');
  assert.equal(SF.cur(bt, 0).ch, 1); assert.equal(SF.cur(bt, 0).batteryUsed, true);
  SF.cur(bt, 1).ch = 1; SF.resolve(bt, 'T', 'A');
  assert.equal(SF.cur(bt, 0).ch, 0); assert.equal(events(bt, 'battery').length, 1);
});

test('item care heals at most eight percent once, cannot resurrect, and does not apply to bare hands', () => {
  const SF = engine(), bt = battle(SF, {sp: 'tsukumogami', item: 'pen', traits: ['備品の恩返し']});
  const F = SF.cur(bt, 0); F.hp -= 50; const before = F.hp;
  SF.resolve(bt, 'X', 'T'); assert.equal(F.hp - before, Math.round(F.hpMax * .08));
  SF.resolve(bt, 'X', 'T'); assert.equal(events(bt, 'item-care').length, 1);
  const full = battle(SF, {item: 'pen', traits: ['備品の恩返し']});
  SF.resolve(full, 'X', 'T'); SF.cur(full, 0).hp -= 50; SF.resolve(full, 'X', 'T');
  assert.equal(SF.cur(full, 0).hp, SF.cur(full, 0).hpMax - 50);
  const dead = battle(SF, {item: 'timer', traits: ['備品の恩返し']});
  SF.cur(dead, 0).hp = 1; SF.cur(dead, 1).ch = 3; SF.resolve(dead, 'X', 'A');
  assert.equal(SF.cur(dead, 0).hp, 0); assert.equal(dead.end.w, 1);
  const bare = battle(SF, {traits: ['備品の恩返し']}); SF.cur(bare, 0).hp -= 50;
  SF.resolve(bare, 'X', 'T'); assert.equal(events(bare, 'item-care').length, 0);
});

test('CPU culture changes neither generated abilities nor equipment and survives battle/save conversion', () => {
  const SF = engine();
  const results = ['balanced', 'bureaucracy', 'deadline', 'research'].map(culture => {
    SF.setRng(seeded(123));
    const team = SF.cpuTeam(2, 3, culture);
    assert.ok(team.every(c => c.culture === culture));
    const bt = copy(SF.newBattle(team, team)); assert.equal(bt.teams[0][0].culture, culture);
    return JSON.stringify(team.map(({id, culture, ...c}) => c));
  });
  assert.ok(results.every(result => result === results[0]));
});

test('three cultures measurably favor their advertised actions using only public state', () => {
  const SF = engine(), bt = battle(SF, {item: 'pc'}, {item: 'fist'});
  SF.cur(bt, 0).ch = SF.cur(bt, 1).ch = 1;
  Object.defineProperty(bt, 'picked', { get() { throw new Error('Hidden selection must not be read'); } });
  const result = {};
  for (const culture of ['balanced', 'bureaucracy', 'deadline', 'research']) {
    SF.setRng(seeded(123)); const counts = {T: 0, A: 0, G: 0, X: 0};
    for (let i = 0; i < 6000; i++) counts[SF.cpuPick(bt, 0, 4, culture)]++;
    result[culture] = counts;
  }
  assert.ok(result.bureaucracy.G > result.balanced.G + 150);
  assert.ok(result.deadline.A > result.balanced.A + 150);
  assert.ok(result.research.T + result.research.X > result.balanced.T + result.balanced.X + 150);
  for (const culture of ['unknown', '__proto__']) {
    SF.setRng(seeded(55)); const a = SF.cpuPick(bt, 0, 4, culture);
    SF.setRng(seeded(55)); assert.equal(a, SF.cpuPick(bt, 0, 4, 'balanced'));
  }
});

test('the AI respects a publicly available zero-charge guard break instead of treating its cost as one', () => {
  const SF = engine(), bt = battle(SF);
  SF.cur(bt, 0).ch = 1;
  const op = SF.cur(bt, 1); op.traits = ['土壇場の集中']; op.lastSolo = true; op.ch = 0;
  const samples = fav => {
    op.fav = fav; SF.setRng(seeded(20261214)); const counts = {T: 0, A: 0, G: 0, X: 0};
    for (let i = 0; i < 6000; i++) counts[SF.cpuPick(bt, 0, 4)]++;
    return counts;
  };
  const jab = samples('Q'), breaker = samples('B');
  assert.ok(breaker.G < jab.G); assert.ok(breaker.A > jab.A);
});

test('cached rival cultures migrate without rerolling employees and remain fixed during a period', () => {
  const SF = engine(); SF.setRng(seeded(42));
  const old = SF.cpuTeam(2, 0); old.forEach(c => delete c.culture);
  const before = JSON.stringify(old); let saves = 0;
  const D = {per: {n: 1}, rivals: {period: 1, teams: {2: old}}};
  const context = vm.createContext({SF, D, era: () => 0, saveD: () => saves++, esc: String, itTxt: id => id});
  const start = source.indexOf('const CPU=['), end = source.indexOf('function teamBlockReason', start);
  vm.runInContext(source.slice(start, end), context);
  const run = expression => vm.runInContext(expression, context);
  run('rivalTeam(2)'); assert.equal(D.rivals.cultures[2], 'research');
  assert.equal(JSON.stringify(D.rivals.teams[2].map(({culture, ...c}) => c)), before);
  assert.match(run('rivalHTML(2,[])'), /研究開発/);
  assert.equal(saves, 1);
  D.rivals = copy(D.rivals); run('rivalTeam(2)'); assert.equal(saves, 1);
  D.per.n++; run('rivalTeam(2)'); assert.equal(D.rivals.period, 2); assert.equal(D.rivals.cultures[2], 'bureaucracy');
});
