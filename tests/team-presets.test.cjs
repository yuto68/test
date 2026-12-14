'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createGame } = require('../scripts/simulate-economy.cjs');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));
function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}
function fixture() {
  const g = createGame(20261214, { noLogin: true, noAchievements: true, noMissions: true, noGoals: true });
  g.run(section('function weaponInventory(', 'function equipWeapon('));
  g.run(section('/* ---------- 編成保存：', '/* ---------- 編成保存 終わり ---------- */'));
  g.D.roster = ['A', 'B', 'C', 'reserve'].map(id => Object.assign(g.ctx.SF.newChar('N'), { id, name: '社員' + id, sick: 0, inj: 0, fat: 0, item: 'fist' }));
  g.D.team = ['C', 'A', 'B'];
  g.D.items = {};
  g.D.weaponLevels = { pen: 3, umb: 2 };
  return g;
}
function owned(g) {
  return Object.fromEntries(g.ctx.SF.ITEMS.filter(it => it.id !== 'fist').map(it => [it.id, g.ctx.weaponOwned(it.id)]));
}

test('old saves get five empty slots without touching their company data when merely viewed', () => {
  const g = fixture(), before = copy(g.D);
  assert.deepEqual(copy(g.ctx.teamPresetState()), { version: 1, slots: [null, null, null, null, null] });
  assert.match(g.ctx.teamPresetsHTML(), /0\/5枠/);
  assert.deepEqual(copy(g.D), before);
});

test('a preset survives serialization with employee order, tactics and equipment, without copying stats', () => {
  const g = fixture(); g.D.roster[0].item = 'pen'; g.D.roster[1].tactic = 'guard';
  assert.equal(g.ctx.saveTeamPreset(2, ' 対役員チーム '), true);
  const saved = g.ctx.teamPresetState().slots[2];
  assert.equal(saved.name, '対役員チーム');
  assert.deepEqual(copy(saved.members.map(m => m.id)), ['C', 'A', 'B']);
  assert.equal(saved.members[1].item, 'pen');
  assert.ok(saved.members.every(m => !Object.hasOwn(m, 'st')));
  const restored = fixture(); Object.assign(restored.D, copy(g.D));
  restored.D.team = ['reserve'];
  const beforeMoney = restored.D.money, beforeStats = copy(restored.D.roster.map(c => c.st));
  assert.equal(restored.ctx.applyTeamPreset(2), true);
  assert.deepEqual(copy(restored.D.team), ['C', 'A', 'B']);
  assert.equal(restored.D.money, beforeMoney);
  assert.deepEqual(copy(restored.D.roster.map(c => c.st)), beforeStats);
});

test('restoring a preset swaps available weapons atomically and retains current company upgrade levels', () => {
  const g = fixture(), [a, b, c] = g.D.roster;
  a.item = 'pen'; b.item = 'umb'; c.item = 'bag';
  g.ctx.saveTeamPreset(0, '装備入り');
  a.item = 'umb'; b.item = 'bag'; c.item = 'pen';
  a.tactic = b.tactic = c.tactic = 'charge';
  g.D.team = ['reserve'];
  const before = owned(g), money = g.D.money, saves = g.metrics.saves;
  assert.equal(g.ctx.applyTeamPreset(0), true);
  assert.deepEqual([a.item, b.item, c.item], ['pen', 'umb', 'bag']);
  assert.equal(a.weaponLv, 3); assert.equal(b.weaponLv, 2);
  assert.equal(a.tactic, g.ctx.SF.tacticOf('balanced').k);
  assert.deepEqual(owned(g), before);
  assert.equal(g.D.money, money); assert.equal(g.metrics.saves, saves + 1);
  assert.equal(g.ctx.applyTeamPreset(0), true);
  assert.deepEqual(owned(g), before, 'Repeated loads cannot create inventory');
});

test('weapons used by other employees are never stolen and a shortage leaves the entire state unchanged', () => {
  const g = fixture(), [a, b, , reserve] = g.D.roster;
  a.item = b.item = 'pen'; g.ctx.saveTeamPreset(0, 'ペン2本');
  a.item = 'fist'; reserve.item = 'pen'; g.D.team = ['reserve'];
  const before = copy(g.D), saves = g.metrics.saves;
  assert.equal(g.ctx.applyTeamPreset(0), false);
  assert.match(g.ctx.teamPresetPlan(0).error, /在庫が足りません/);
  assert.deepEqual(copy(g.D), before); assert.equal(g.metrics.saves, saves);
  assert.equal(g.ctx.applyTeamPreset(0, false), true);
  assert.deepEqual(copy(g.D.team), ['C', 'A', 'B']);
  assert.equal(a.item, 'fist'); assert.equal(reserve.item, 'pen');
  assert.deepEqual(copy(g.D.items), before.items);
});

test('an absent employee blocks all changes, while unwell employees remain visible and require recovery before battle', () => {
  const g = fixture(); g.ctx.saveTeamPreset(0, '前のチーム');
  g.D.roster = g.D.roster.filter(c => c.id !== 'B');
  const before = copy(g.D);
  assert.equal(g.ctx.applyTeamPreset(0), false);
  assert.match(g.ctx.teamPresetPlan(0).error, /社員B/);
  assert.deepEqual(copy(g.D), before);
  assert.match(g.ctx.teamPresetsHTML(), /不在/);
  const h = fixture(); h.ctx.saveTeamPreset(0, '療養中'); h.D.roster[0].inj = 2;
  assert.equal(h.ctx.applyTeamPreset(0), true); assert.equal(h.D.roster[0].inj, 2);
  assert.match(h.ctx.teamPresetsHTML(), /要回復/);
});

test('saved exclusive equipment is revalidated at application and can be omitted without changing stock', () => {
  const g = fixture(), a = g.D.roster[0];
  Object.assign(a, { rar: 'UR', sp: 'robot', item: 'sig_robot' });
  assert.equal(g.ctx.SF.canEquip(a, 'sig_robot'), true);
  g.ctx.saveTeamPreset(0, 'ロボ社員');
  a.sp = 'alien'; a.item = 'fist'; g.D.items.sig_robot = 1;
  const before = copy(g.D);
  assert.equal(g.ctx.applyTeamPreset(0), false); assert.deepEqual(copy(g.D), before);
  assert.equal(g.ctx.applyTeamPreset(0, false), true); assert.equal(g.D.items.sig_robot, 1);
});

test('active battles and unfinished business prevent preset edits and loading', () => {
  for (const kind of ['battle', 'online', 'business']) {
    const g = fixture(); g.ctx.saveTeamPreset(0, '保存済み');
    if (kind === 'battle') g.ctx.B = { bt: { end: null } };
    if (kind === 'online') g.ctx.S = { bt: { end: null } };
    if (kind === 'business') g.D.lastKessan = { n: 1 };
    const before = copy(g.D);
    assert.equal(g.ctx.applyTeamPreset(0), false);
    assert.equal(g.ctx.saveTeamPreset(1, '変更'), false);
    assert.equal(g.ctx.clearTeamPreset(0), false);
    assert.deepEqual(copy(g.D), before);
  }
});

test('malformed, duplicate and oversized saved teams are rejected; clearing removes only the selected slot', () => {
  const g = fixture();
  g.D.teamPresets = { slots: [
    { name: 'duplicate', members: [{ id: 'A' }, { id: 'A' }] },
    { name: 'large', members: ['A', 'B', 'C', 'reserve'].map(id => ({ id })) },
    { name: '<script>', members: [{ id: 'A', name: '<script>', item: 'missing', tactic: '__proto__' }] }
  ] };
  const normalized = g.ctx.teamPresetState();
  assert.equal(normalized.slots[0], null); assert.equal(normalized.slots[1], null);
  assert.equal(normalized.slots[2].members[0].item, 'fist');
  assert.equal(normalized.slots[2].members[0].tactic, 'balanced');
  assert.equal(g.ctx.saveTeamPreset(4, '最後'), true);
  const before = copy(g.D);
  assert.equal(g.ctx.clearTeamPreset(4), true);
  assert.deepEqual(copy(g.D.teamPresets.slots[2]), before.teamPresets.slots[2]);
  assert.deepEqual(copy(g.D.team), before.team); assert.deepEqual(copy(g.D.roster), before.roster);
  assert.deepEqual(copy(g.D.items), before.items); assert.equal(g.D.money, before.money);
  assert.equal(g.ctx.saveTeamPreset(5, '範囲外'), false);
});
