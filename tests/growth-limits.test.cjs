'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
const from = source.indexOf('const SF=(()=>{');
const to = source.indexOf('if(typeof module!==', from);
assert.ok(from >= 0 && to > from);

function engine() {
  const context = vm.createContext({});
  vm.runInContext(source.slice(from, to) + '\nglobalThis.SF=SF;', context);
  context.SF.setRng(() => .5);
  return context.SF;
}

const KEYS = ['pow', 'spd', 'sta', 'tec', 'ref', 'tgh'];
function employee(rar = 'N', cap = 100, stat = 50) {
  return { id: 'employee', name: '社員', rar, sp: 'human', gen: 'm', seed: 1,
    age0: 30, yr: 0, tr: 0, bt: 0, fat: 0, inj: 0, sick: 0, w: 0, l: 0,
    dept: '営業部', item: 'fist', traits: [],
    cap: Object.fromEntries(KEYS.map(key => [key, cap])),
    st: Object.fromEntries(KEYS.map(key => [key, stat])) };
}
function donor() {
  const c = employee(); c.id = 'donor'; c.st.pow = 60; return c;
}
const plain = value => JSON.parse(JSON.stringify(value));

test('drinking uses one regular training slot and stops at three per employee per period', () => {
  const SF = engine(), c = employee();
  assert.equal(SF.NOMI_PER_PERIOD, 3);
  assert.equal(SF.nomiUsed(c), 0, 'Legacy employees need no counter migration to work');
  assert.equal(SF.nomiLeft(c), 3);
  for (let count = 1; count <= 3; count++) {
    assert.equal(SF.train(c, 'nomi').err, undefined);
    assert.equal(c.tr, count);
    assert.equal(c.nomiCount, count);
    assert.equal(SF.nomiLeft(c), 3 - count);
  }
  const snapshot = JSON.stringify(c);
  let rolls = 0; SF.setRng(() => { rolls++; return .1; });
  for (let i = 0; i < 1000; i++) {
    const out = SF.train(c, 'nomi');
    assert.match(out.err, /今期.*3回.*決算/);
    assert.equal(out.money, undefined);
    assert.equal(out.gain, undefined);
  }
  assert.equal(rolls, 0, 'Rejected repeat/stale actions cannot reroll money, traits or growth');
  assert.equal(JSON.stringify(c), snapshot, 'Rejected actions cannot change fatigue, counters or stats');
  assert.equal(SF.train(employee(), 'nomi').err, undefined, 'Employees have separate period limits');
});

test('a used period limit survives a JSON save and only settlement resets it', () => {
  const SF = engine(), c = employee();
  for (let i = 0; i < 3; i++) SF.train(c, 'nomi');
  const saved = plain(c);
  SF.train(saved, 'rest');
  assert.equal(SF.nomiLeft(saved), 0, 'Rest does not create new event rolls');
  assert.ok(SF.train(saved, 'nomi').err, 'Reloading preserves the limit');
  SF.yearEnd(saved);
  assert.equal(saved.nomiCount, 0);
  assert.equal(SF.nomiLeft(saved), 3);
  assert.equal(saved.tr, 3, 'Settlement does not erase already used training slots');
  assert.equal(SF.trLimit(saved), 33);
  assert.equal(SF.train(saved, 'nomi').err, undefined);
  assert.equal(saved.tr, 4);
  assert.equal(saved.nomiCount, 1);
});

test('drinking cannot bypass exhausted normal training slots or recuperation', () => {
  const SF = engine();
  for (const issue of [{tr: 30}, {inj: 2}, {sick: 2}]) {
    const c = Object.assign(employee(), issue), before = JSON.stringify(c);
    SF.setRng(() => { throw new Error('Blocked training must not consume randomness'); });
    const out = SF.train(c, 'nomi');
    assert.match(out.err, issue.tr ? /枠/ : /休ませ/);
    assert.equal(JSON.stringify(c), before);
    const rest = SF.train(c, 'rest');
    assert.equal(rest.err, undefined);
    assert.equal(c.tr, issue.tr || 0);
    if (issue.inj) assert.equal(c.inj, 1);
    if (issue.sick) assert.equal(c.sick, 1);
  }
  const c = employee(); c.tr = 29;
  SF.setRng(() => .7);
  assert.equal(SF.train(c, 'nomi').err, undefined);
  assert.equal(c.tr, 30);
  assert.ok(SF.train(c, 'nomi').err);
  assert.equal(c.nomiCount, 1);
  c.trx = SF.KENSHU;
  assert.equal(SF.train(c, 'nomi').err, undefined, 'Legitimately added training slots can be used');
});

test('all paid training prioritizes rest while injured or sick', () => {
  const SF = engine();
  for (const issue of [{inj: 1}, {sick: 1}]) for (const key of ['gym', 'run', 'dojo', 'study', 'nomi']) {
    const c = Object.assign(employee(), issue), before = JSON.stringify(c);
    assert.match(SF.train(c, key).err, /休ませ/);
    assert.equal(JSON.stringify(c), before);
  }
});

test('even guaranteed drinking rewards cannot produce more than three money or trait rolls', () => {
  const SF = engine(), rich = employee(); rich.traits = ['怪力', '根性', '強運'];
  SF.setRng(() => .1);
  const cash = Array.from({length: 1000}, () => SF.train(rich, 'nomi')).reduce((sum, out) => sum + (out.money || 0), 0);
  assert.equal(cash, 18, 'Three actual ¥60,000 rewards, then no further payout');
  assert.equal(rich.tr, 3);
  assert.equal(rich.nomiCount, 3);
  const social = employee();
  SF.setRng(() => 0);
  for (let i = 0; i < 1000; i++) SF.train(social, 'nomi');
  assert.equal(social.traits.length, 3);
  assert.equal(new Set(social.traits).size, 3);
  assert.equal(social.tr, 3);
});

test('fractional drinking HP gain is exactly 2.1 and the final value stays on the cap', () => {
  const SF = engine(), c = employee();
  c.st.sta = 97.9;
  let calls = 0; SF.setRng(() => calls++ === 0 ? .3 : .4);
  const out = SF.train(c, 'nomi');
  assert.equal(out.gain.sta, 2.1);
  assert.equal(c.st.sta, 100);
  assert.equal(JSON.stringify(out.gain), '{"sta":2.1}');
  SF.setRng(() => .4);
  assert.deepEqual(plain(SF.train(c, 'nomi').gain), {});
  assert.equal(c.st.sta, 100);
});

test('training, OJT and inheritance report gains in exact displayed tenths', () => {
  const SF = engine();
  const decimal = v => assert.equal(v, Number(v.toFixed(1)), 'A reported/stored value has one decimal place');
  for (const key of ['gym', 'run', 'dojo', 'study']) {
    const c = employee('SR', 140, 137.9);
    const out = SF.train(c, key);
    for (const [stat, gain] of Object.entries(out.gain)) {
      decimal(gain); decimal(c.st[stat]);
      assert.equal(gain, SF.roundStat(c.st[stat] - 137.9));
      assert.ok(c.st[stat] <= c.cap[stat]);
    }
  }
  const sub = employee('UR', 170, 169.9);
  const taught = SF.ojt(donor(), sub);
  for (const [stat, gain] of Object.entries(taught)) {
    assert.equal(gain, .1); assert.equal(sub.st[stat], 170);
  }
  const heir = employee('SSR', 155, 152.9);
  const inherited = SF.inherit(donor(), heir);
  for (const [stat, gain] of Object.entries(inherited.gain)) {
    assert.equal(gain, 2.1); assert.equal(heir.st[stat], 155);
  }
});

test('rarity ceilings differ at full development and invalid legacy rarities use the N ceiling', () => {
  const SF = engine();
  assert.deepEqual(plain(SF.RAR_CAP), {N: 130, R: 130, SR: 140, SSR: 155, UR: 170});
  assert.equal(SF.STAT_CAP, 170);
  assert.equal(Object.isFrozen(SF.RAR_CAP), true);
  for (const [rar, cap] of Object.entries(SF.RAR_CAP)) {
    assert.equal(SF.capLimit(rar), cap); assert.equal(SF.capLimit({rar}), cap);
  }
  for (const c of [null, {}, {rar: 'toString'}, 'unknown']) assert.equal(SF.capLimit(c), 130);
});

test('promotion, inheritance and special training all stop at the employee rarity ceiling', () => {
  const SF = engine();
  for (const [rar, ceiling] of Object.entries(SF.RAR_CAP)) {
    for (const gap of [0, .1, 1, 2, 3, 4, 10]) {
      const promoted = employee(rar, ceiling - gap, ceiling - gap);
      promoted.traits = ['怪力', '根性', '強運'];
      const p = SF.promoGift(promoted);
      assert.equal(p.cap, Math.min(2, gap));
      for (const key of KEYS) {
        assert.equal(promoted.cap[key], SF.roundStat(ceiling - gap + Math.min(2, gap)));
        assert.equal(p.capGain[key], Math.min(2, gap));
      }
      const heir = employee(rar, ceiling - gap, ceiling - gap);
      SF.inherit(donor(), heir);
      for (const key of KEYS) {
        assert.equal(heir.cap[key], SF.roundStat(ceiling - gap + Math.min(3, gap)));
        assert.ok(heir.st[key] <= heir.cap[key]);
      }
      const special = employee(rar, ceiling - gap, ceiling - gap);
      const result = SF.special(special, donor(), null);
      if (!gap) assert.match(result.err, new RegExp(String(ceiling)));
      else assert.equal(result.capGain, Math.min(4, gap));
      assert.equal(special.cap.pow, SF.roundStat(ceiling - gap + Math.min(4, gap)));
      assert.equal(special.cap.spd, ceiling - gap, 'Special training changes only one chosen cap');
    }
  }
});

test('old employees above a rarity ceiling retain their trained values in every growth path', () => {
  const SF = engine();
  for (const [rar, ceiling] of Object.entries(SF.RAR_CAP)) {
    for (const cap of [ceiling + 1, ceiling + 10]) {
      const c = employee(rar, cap, cap - .1); c.traits = ['怪力', '根性', '強運'];
      const beforeCap = plain(c.cap);
      const promo = SF.promoGift(c);
      assert.equal(promo.cap, 0);
      assert.deepEqual(plain(c.cap), beforeCap);
      assert.ok(SF.special(c, donor(), null).err);
      assert.deepEqual(plain(c.cap), beforeCap);
      SF.inherit(donor(), c);
      assert.deepEqual(plain(c.cap), beforeCap);
      for (const key of KEYS) assert.equal(c.st[key], cap);
    }
  }
});

test('even repeated mixed cap-growth paths preserve distinct rarity ceilings', () => {
  const SF = engine();
  for (const [rar, ceiling] of Object.entries(SF.RAR_CAP)) {
    const c = employee(rar, 120, 100); c.traits = ['怪力', '根性', '強運'];
    for (let i = 0; i < 100; i++) {
      SF.promoGift(c); SF.inherit(donor(), c); SF.special(c, donor(), null);
    }
    for (const key of KEYS) {
      assert.equal(c.cap[key], ceiling);
      assert.equal(c.st[key], ceiling);
    }
  }
});
