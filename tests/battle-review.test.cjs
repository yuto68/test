'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
function engine() {
  const start = source.indexOf('const SF=(()=>{');
  const end = source.indexOf('if(typeof module!==', start);
  assert.ok(start >= 0 && end > start);
  const context = vm.createContext({});
  vm.runInContext(source.slice(start, end) + '\nglobalThis.SF=SF;', context);
  context.SF.setRng(() => 0.5);
  return context.SF;
}
function employee(id, options = {}) {
  return {
    id, name: id, rar: 'N', sp: 'human', gen: 'm', seed: 1,
    age0: 30, yr: 0, bt: 0, tr: 0, item: 'fist', traits: [],
    fat: 0, inj: 0, w: 0, l: 0, dept: '営業部',
    cap: { pow: 130, spd: 130, sta: 130, tec: 130, ref: 130, tgh: 130 },
    st: { pow: 40, spd: 40, sta: 120, tec: 40, ref: 40, tgh: 40 },
    ...options
  };
}
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' should equal ' + expected);
}
function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function cases(SF) {
  const start = source.indexOf('const CASES={');
  const end = source.indexOf('function newCases()', start);
  const context = vm.createContext({SF});
  vm.runInContext(source.slice(start, end) + '\nglobalThis.rules=CASES;', context);
  return context.rules;
}

test('new defensive and relay contracts count the player’s resolved actions', () => {
  const SF = engine();
  const rules = cases(SF);
  const battle = SF.newBattle([employee('自分'), employee('控え')], [employee('相手'), employee('相手控え')]);
  SF.resolve(battle, 'G', 'G');
  assert.equal(rules.guard.post(battle), false, 'Guarding without blocking an attack does not count');
  SF.resolve(battle, 'T', 'T');
  SF.resolve(battle, 'A', 'G');
  assert.equal(rules.guard.post(battle), false, 'An opponent’s successful defense does not count');
  SF.resolve(battle, 'T', 'T');
  SF.resolve(battle, 'G', 'A');
  assert.equal(rules.guard.post(battle), false, 'One block is below the two-block target');
  SF.resolve(battle, 'T', 'T');
  SF.resolve(battle, 'G', 'A');
  assert.equal(rules.guard.post(battle), true);
  assert.equal(rules.relay.post(battle), false);
  SF.resolve(battle, 'S1', 'G');
  assert.equal(rules.relay.post(battle), true);
});

test('mixed-department contract requires three distinct departments', () => {
  const rules = cases(engine());
  assert.equal(rules.diverse.pre([employee('A'), employee('B'), employee('C')]), false);
  assert.equal(rules.diverse.pre([employee('A'), employee('B', {dept: '総務部'})]), false);
  assert.equal(rules.diverse.pre([employee('A'), employee('B', {dept: '総務部'}),
    employee('C', {dept: '開発部'})]), true);
});

test('old or unknown tactics keep the balanced fighting stats', () => {
  const SF = engine();
  const original = employee('社員', { item: 'pen', w: 8 });
  const before = JSON.stringify(original);
  const base = SF.fighter(original);
  assert.equal(base.tactic, 'balanced');
  assert.equal(base.atk, 46);
  assert.equal(base.tgh, 46);
  assert.equal(base.spd, 49);
  assert.equal(SF.tacticOf(null).k, 'balanced');
  assert.equal(SF.tacticOf('constructor').k, 'balanced');
  assert.equal(SF.tacticOf({ tactic: 'unknown' }).k, 'balanced');
  for (const tactic of [undefined, 'unknown', 'constructor', 'balanced']) {
    const fighter = SF.fighter({ ...original, tactic });
    assert.equal(fighter.atk, base.atk);
    assert.equal(fighter.spd, base.spd);
    assert.equal(fighter.tgh, base.tgh);
  }
  assert.equal(JSON.stringify(original), before, 'Preparing a fight does not mutate the employee');
});

test('assault and guard have exactly the declared tradeoffs', () => {
  const SF = engine();
  const employeeData = employee('社員', { item: 'pen', w: 8 });
  const base = SF.fighter(employeeData);
  const assault = SF.fighter({ ...employeeData, tactic: 'assault' });
  const guard = SF.fighter({ ...employeeData, tactic: 'guard' });
  near(assault.atk, base.atk * 1.12);
  near(assault.tgh, base.tgh * 0.9);
  near(assault.spd, base.spd);
  near(guard.atk, base.atk);
  near(guard.tgh, base.tgh * 1.15);
  near(guard.spd, base.spd * 0.9);
  near(guard.eva, guard.spd * 0.18);
  assert.equal(assault.hpMax, base.hpMax);
  assert.equal(guard.ref, base.ref);
  assert.equal(SF.tacticOf('assault').d, '攻撃+12%・防御-10%');
  assert.equal(SF.tacticOf('guard').d, '防御+15%・スピード-10%');
});

test('CPU training is independent of player facilities and restores player modifiers', () => {
  const SF = engine();
  SF.setMods({ grow: 1, inj: 1, relax: 0 });
  SF.setRng(seeded(42));
  const neutral = SF.cpuTeam(2, 5);
  SF.setMods({ grow: 2, inj: 0, relax: 30 });
  SF.setRng(seeded(42));
  const upgraded = SF.cpuTeam(2, 5);
  const comparable = team => JSON.stringify(team.map(c => ({
    st: c.st, cap: c.cap, traits: c.traits, item: c.item, w: c.w, dept: c.dept
  })));
  assert.equal(comparable(upgraded), comparable(neutral));
  assert.ok(upgraded.every(c => SF.tacticOf(c).k === 'balanced'));
  assert.equal(SF.injRate(employee('training', { fat: 90 }), 'gym'), 0);
  const rested = employee('resting', { fat: 80 });
  SF.train(rested, 'rest');
  assert.equal(rested.fat, 0, 'Player relaxation modifier survives CPU generation');

  SF.setRng(() => 0.5);
  const strong = SF.train(employee('strong'), 'gym');
  SF.setMods({ grow: 1 });
  SF.setRng(() => 0.5);
  const ordinary = SF.train(employee('ordinary'), 'gym');
  assert.ok(strong.gain.pow > ordinary.gain.pow * 1.9);
});

test('real resolved turns identify counterattacks, charge breaks, affinity and swaps', () => {
  const SF = engine();
  const battle = SF.newBattle(
    [employee('自分'), employee('控え')],
    [employee('相手', { dept: '開発部' }), employee('相手控え', { dept: '開発部' })]
  );
  SF.resolve(battle, 'T', 'T');
  SF.resolve(battle, 'G', 'A');
  SF.resolve(battle, 'A', 'T');
  SF.resolve(battle, 'T', 'T');
  SF.resolve(battle, 'T', 'A');
  SF.resolve(battle, 'S1', 'G');
  const review = SF.battleReview(battle, 0);
  assert.equal(review.turns, 6);
  assert.equal(review.guardSuccess, 1);
  assert.equal(review.chargeBroken, 1);
  assert.equal(review.switches, 1);
  assert.equal(review.effectiveHits, 1);
  assert.equal(review.resistedHits, 0);
  assert.equal(review.dealt, battle.teams[1].reduce((sum, c) => sum + c.hpMax - c.hp, 0));
  assert.equal(review.received, battle.teams[0].reduce((sum, c) => sum + c.hpMax - c.hp, 0));
  assert.equal(review.partial, false);
  const enemyReview = SF.battleReview(battle, 1);
  assert.equal(enemyReview.dealt, review.received);
  assert.equal(enemyReview.received, review.dealt);
  assert.equal(enemyReview.blockedAttacks, 1);
  assert.equal(enemyReview.resistedHits, 1);
  assert.equal(enemyReview.chargeBroken, 1);
  const hits = battle.log.flatMap(row => row.ev).filter(event => event.k === 'hit');
  assert.ok(hits.length >= 3);
  assert.ok(hits.every(event => event.from && event.to && Number.isFinite(event.loss)));
  assert.equal(hits[0].from, '自分', 'The guarding employee owns the counterattack');
  assert.equal(hits[0].fromSide, 0);
  assert.equal(hits[0].toSide, 1);
});

test('overkill and guts do not inflate the HP damage shown in a review', () => {
  const SF = engine();
  const battle = SF.newBattle([employee('攻撃側')], [employee('根性側', { traits: ['根性'] })]);
  battle.teams[0][0].ch = 4;
  battle.teams[1][0].hp = 10;
  SF.resolve(battle, 'A', 'T');
  const hit = battle.log[0].ev.find(event => event.k === 'hit');
  assert.ok(hit.d > 10);
  assert.equal(hit.loss, 9);
  assert.equal(battle.teams[1][0].hp, 1);
  assert.equal(SF.battleReview(battle, 0).dealt, 9);
  assert.equal(SF.battleReview(battle, 1).received, 9);
});

function reviewFixture() {
  return {
    teams: [[{ id: 'mine' }], [{ id: 'other' }]],
    log: [
      { k: ['A', 'G'], ev: [{ k: 'dodge', reason: 'guard', fromSide: 0, toSide: 1 }] },
      { k: ['G', 'A'], ev: [
        { k: 'dodge', reason: 'guard', fromSide: 1, toSide: 0 },
        { k: 'hit', fromSide: 0, toSide: 1, d: 7, loss: 7 }
      ] },
      { k: ['T', 'A'], ev: [
        { k: 'msg', reason: 'charge-break', side: 0 },
        { k: 'hit', fromSide: 1, toSide: 0, d: 20, loss: 12, ef: 1.35 }
      ] },
      { k: ['A', 'T'], ev: [{ k: 'hit', fromSide: 0, toSide: 1, d: 18, loss: 18, ef: 0.7 }] },
      { k: ['S1', 'T'], ev: [{ k: 'in', reason: 'swap', side: 0 }] },
      { k: ['A', 'T'], ev: [{ k: 'hit', fromSide: 0, toSide: 1, d: 22, loss: 22, ef: 1.35 }] }
    ]
  };
}

test('review gives at most three evidence-based suggestions, prioritizing concrete problems', () => {
  const SF = engine();
  const review = SF.battleReview(reviewFixture(), 0);
  assert.equal(review.dealt, 47);
  assert.equal(review.received, 12);
  assert.equal(review.effectiveHits, 1);
  assert.equal(review.resistedHits, 1);
  assert.equal(review.exposedHits, 1);
  assert.equal(review.guardSuccess, 1);
  assert.equal(review.blockedAttacks, 1);
  assert.equal(review.chargeBroken, 1);
  assert.equal(review.switches, 1);
  assert.equal(review.advice.length, 3);
  assert.equal(review.advice.map(a => a.key).join(','), 'affinity,charge,blocked');
  assert.ok(review.advice.every(a => a.title && a.text.includes('1回')));
  assert.ok(review.advice.every(a => !/敗因|必ず勝|確実に勝/.test(a.text)));
});

test('old logs remain readable without invented attacker or defensive events', () => {
  const SF = engine();
  const legacy = {
    teams: [[{ id: 'mine' }], [{ id: 'other' }]],
    log: [
      { k: ['G', 'A'], names: ['甲', '乙'], ev: [
        { k: 'dodge', txt: '甲がぼうぎょで完全に止めた！' },
        { k: 'hit', to: 'other', d: 20, txt: '甲の反撃。' }
      ] },
      { k: ['T', 'A'], names: ['甲', '乙'], ev: [
        { k: 'msg', txt: '甲のためが崩れた（ため-1）' },
        { k: 'hit', to: 'mine', d: 40, ef: 1.35 }
      ] },
      { k: ['S1', 'T'], names: ['丙', '乙'], ev: [] }
    ]
  };
  const review = SF.battleReview(legacy, 0);
  assert.equal(review.dealt, 20);
  assert.equal(review.received, 40);
  assert.equal(review.guardSuccess, 1);
  assert.equal(review.chargeBroken, 1);
  assert.equal(review.switches, 1);
  assert.equal(review.exposedHits, 1);
  assert.equal(review.partial, true);
});

test('explicit side attribution works when both players have the same saved employee ID', () => {
  const SF = engine();
  const battle = {
    teams: [[{ id: 'same' }], [{ id: 'same' }]],
    log: [{ k: ['A', 'T'], ev: [{
      k: 'hit', from: 'same', to: 'same', fromSide: 0, toSide: 1, d: 20, loss: 20
    }] }]
  };
  assert.equal(SF.battleReview(battle, 0).dealt, 20);
  assert.equal(SF.battleReview(battle, 1).received, 20);
  delete battle.log[0].ev[0].fromSide;
  delete battle.log[0].ev[0].toSide;
  const ambiguous = SF.battleReview(battle, 0);
  assert.equal(ambiguous.dealt, 0);
  assert.equal(ambiguous.received, 0);
  assert.equal(ambiguous.partial, true);
  assert.equal(ambiguous.advice.length, 0);
});

test('empty or unfinished records do not invent a losing reason or inspect hidden choices', () => {
  const SF = engine();
  const battle = { teams: [[], []], log: [], end: { w: 1 } };
  Object.defineProperty(battle, 'picked', { get() { throw new Error('Hidden choice accessed'); } });
  Object.defineProperty(battle, 'hab', { get() { throw new Error('CPU model accessed'); } });
  const review = SF.battleReview(battle, 0);
  assert.equal(review.advice.length, 0);
  assert.equal(review.dealt, 0);
  assert.equal(review.received, 0);
  assert.equal(SF.battleReview(null, 0).advice.length, 0);
  assert.equal(SF.battleReview(battle, -1).advice.length, 0);
});

test('damaged old log entries are skipped without poisoning metrics', () => {
  const SF = engine();
  const review = SF.battleReview({
    teams: [null, []],
    log: [null, {}, { ev: [null, { k: 'hit', d: NaN }, { k: 'msg' }] }]
  }, 0);
  assert.equal(review.partial, true);
  assert.equal(review.advice.length, 0);
  assert.equal(review.dealt, 0);
  assert.equal(review.received, 0);
});
test('fight UI state exposes only whether the opponent has chosen, never the hidden action', () => {
  const from = source.indexOf('function fightState()');
  const to = source.indexOf('const affMark=', from);
  assert.ok(from >= 0 && to > from);
  const context = vm.createContext({
    B: null, S: { bt: {}, picked: ['G', 'A'] },
    myI: () => 0, onReward: 0, onPromo: []
  });
  vm.runInContext(source.slice(from, to), context);
  assert.equal(context.fightState().picked, 'G');
  assert.equal(context.fightState().opPicked, '?');
  context.S.picked[1] = null;
  assert.equal(context.fightState().opPicked, null);
});
