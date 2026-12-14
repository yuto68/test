'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
const clone = x => JSON.parse(JSON.stringify(x));
function section(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, start);
  return source.slice(a, b);
}
function employee(id, options = {}) {
  return { id, name: id, rar: 'UR', sp: 'alien', gen: 'm', seed: 1, age0: 28,
    yr: 0, w: 0, l: 0, tr: 0, bt: 0, fat: 0, inj: 0, sick: 0, dept: '営業部',
    item: 'pen', traits: [], st: {pow: 80, spd: 80, sta: 80, tec: 80, ref: 80, tgh: 80},
    cap: {pow: 100, spd: 100, sta: 100, tec: 100, ref: 100, tgh: 100}, ...options };
}
function harness(options = {}) {
  const nodes = new Map(), calls = {saves: 0, renders: 0, spend: 0, messages: []};
  let markup = '', buttons = [], details = [];
  function parse() {
    for (const b of buttons) b.isConnected = false;
    buttons = [...markup.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(m => {
      const dataset = {};
      for (const d of m[1].matchAll(/data-([\w-]+)="([^"]*)"/g)) dataset[d[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = d[2];
      const b = {dataset, disabled: /\bdisabled\b/.test(m[1]), isConnected: true, innerHTML: m[2], textContent: m[2]};
      const id = /id="([^"]+)"/.exec(m[1]); if (id) nodes.set(id[1], b);
      return b;
    });
    details = [...markup.matchAll(/<details\b([^>]*)>/g)].map(m => ({isConnected: true, open: /\bopen\b/.test(m[1]), dataset: {arsenalCatalog: /data-arsenal-catalog="([^"]+)"/.exec(m[1])?.[1]}}));
  }
  const view = {get innerHTML() {return markup;}, set innerHTML(value) {markup = value; parse();},
    insertAdjacentHTML(_, value) {if (value) {markup += value; parse();}},
    querySelectorAll(selector) {
      if (selector === '[data-arsenal-catalog]') return details;
      const key = /^\[data-([\w-]+)\]$/.exec(selector)?.[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      return key ? buttons.filter(b => b.dataset[key] != null) : [];
    }};
  const context = vm.createContext({
    D: {money: 1000, items: {pen: 1}, roster: [employee('A'), employee('B')], ob: [], per: {spend: 0}, weaponLevels: {}},
    $: id => id === 'view' ? view : nodes.get(id), esc: String,
    icoImg: () => '', itStats: it => `パワー+${it.pow}・HP+${it.hp}・スピード+${it.spd}`,
    careerReady: () => !context.blocked,
    byId: id => context.D.roster.find(c => c.id === id),
    saveD: () => calls.saves++,
    spend: value => {context.D.money -= value; context.D.per.spend += value; calls.spend += value;},
    hist: text => calls.messages.push(text), toast: text => calls.messages.push(text), sfx() {}, misAdd() {},
    priceOf: it => it.price, setTimeout() {},
    render: () => {calls.renders++; for (const b of buttons) b.isConnected = false;},
    facHTML: () => '', vTrain() {}, go() {}, ...options
  });
  vm.runInContext(section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;', context);
  context.SF.setRng(() => .5);
  vm.runInContext(section('function employeeName(', 'function renameEmployee('), context);
  vm.runInContext(section('function normalizeWeaponProgress(', 'function facHTML('), context);
  vm.runInContext(section('function vShop(){', '/* ---------- 対戦 ---------- */'), context);
  vm.runInContext(section('function snap(c)', 'const LT='), context);
  return {context, SF: context.SF, calls, view, buttons: () => buttons};
}

test('legacy equipment at level zero preserves all base numbers and existing move types', () => {
  const {SF} = harness();
  for (const it of SF.ITEMS.filter(it => !it.exclusive)) {
    const noLevel = employee('legacy', {item: it.id});
    const effective = SF.weaponOf(noLevel);
    for (const k of ['id', 'pow', 'hp', 'spd', 'crit', 'fav']) assert.equal(effective[k], it[k], `${it.id}.${k}`);
    assert.deepEqual(clone(SF.fighter(noLevel)), clone(SF.fighter({...noLevel, weaponLv: 0})));
  }
});

test('weapon development has five bounded levels and small additive bonuses', () => {
  const {SF} = harness();
  for (const [input, expected] of [[undefined, 0], [NaN, 0], [Infinity, 0], [-1, 0], [1.9, 1], ['3', 3], [999, 5]]) assert.equal(SF.weaponLevel(input), expected);
  for (const it of SF.ITEMS.filter(it => it.id !== 'fist')) {
    const stats = SF.weaponStats(it.id, 5);
    assert.equal(stats.pow - it.pow, 4);
    assert.equal(stats.hp - it.hp, 10);
    assert.equal(stats.spd - it.spd, 2);
    assert.equal(stats.crit - it.crit, 2);
    assert.equal(stats.fav, it.fav);
  }
  assert.equal(SF.weaponStats('pen', 3).pow, 2.4);
  assert.equal(SF.weaponStats('fist', 5).level, 0);
  assert.equal(SF.weaponStats('unknown', 5).pow, 0);
});

test('every dedicated weapon requires both UR rarity and its own species in the engine', () => {
  const {SF} = harness(), dedicated = SF.ITEMS.filter(it => it.exclusive);
  assert.equal(dedicated.length, 5);
  assert.deepEqual(Array.from(dedicated, it => it.exclusive).sort(), Array.from(SF.UR_SPECIES).sort());
  for (const it of dedicated) {
    const legal = employee('A', {sp: it.exclusive, item: it.id, weaponLv: 5});
    assert.equal(SF.canEquip(legal, it.id), true);
    assert.equal(SF.fighter(legal).item, it.id);
    for (const invalid of [{...legal, rar: 'SSR'}, {...legal, sp: 'human'}]) {
      assert.equal(SF.canEquip(invalid, it.id), false);
      assert.equal(SF.fighter(invalid).item, 'fist');
      assert.equal(SF.fighter(invalid).weaponLv, 0);
      assert.equal(SF.power(invalid), SF.power({...invalid, item: 'fist'}));
    }
  }
  assert.equal(SF.canEquip(employee('A'), '__proto__'), false);
});

test('migration sanitizes company progress and current equipment but freezes OB and opponents', () => {
  const {context: g} = harness();
  const illegal = employee('illegal', {rar: 'N', item: 'sig_alien', weaponLv: 5});
  const ob = employee('OB', {weaponLv: 2, ob: 'retired'});
  const rival = employee('rival', {weaponLv: 0});
  Object.assign(g.D, {weaponLevels: {pen: 4.9, fist: 5, unknown: 5, timer: -2}, ob: [ob], rivals: {teams: [[rival]]}, tournament: {opponents: [clone(rival)]}});
  g.D.roster.push(illegal);
  assert.equal(g.normalizeWeaponProgress(g.D), true);
  assert.deepEqual(clone(g.D.weaponLevels), {pen: 4});
  assert.equal(g.D.roster[0].weaponLv, 4);
  assert.equal(illegal.item, 'fist'); assert.equal(illegal.weaponLv, 0);
  assert.equal(g.D.items.sig_alien, 1);
  assert.equal(ob.weaponLv, 2); assert.equal(rival.weaponLv, 0);
  assert.equal(g.D.tournament.opponents[0].weaponLv, 0);
  assert.equal(g.normalizeWeaponProgress(g.D), false);
  assert.equal(g.D.items.sig_alien, 1, 'Repeated migration never duplicates the returned exclusive weapon');
});

test('equipment changes enforce inventory, current roster identity and species at execution time', () => {
  const {context: g} = harness(), c = g.D.roster[0];
  g.D.items.sig_alien = 1; g.D.items.sig_fish = 1; g.D.weaponLevels.sig_alien = 3;
  assert.equal(g.equipWeapon(c, 'sig_fish'), false);
  assert.equal(g.D.items.sig_fish, 1); assert.equal(c.item, 'pen');
  assert.equal(g.equipWeapon(c, 'sig_alien'), true);
  assert.equal(c.weaponLv, 3); assert.equal(g.D.items.pen, 2); assert.equal(g.D.items.sig_alien, 0);
  assert.equal(g.equipWeapon(c, 'sig_alien'), false);
  assert.equal(g.equipWeapon(c, 'chair'), false);
  assert.equal(g.equipWeapon(clone(c), 'fist'), false, 'An old screen cannot mutate a replaced/imported employee');
  g.blocked = true; assert.equal(g.equipWeapon(c, 'fist'), false);
  g.blocked = false; assert.equal(g.equipWeapon(c, 'fist'), true);
  assert.equal(c.weaponLv, 0); assert.equal(g.D.items.sig_alien, 1);
});

test('company upgrades charge increasing expenses once, update active copies, and stop at Lv5', () => {
  const {context: g, calls} = harness();
  g.D.ob.push(employee('OB', {weaponLv: 1}));
  assert.equal(g.upgradeWeapon('chair', 0), false, 'Cannot upgrade a type without an owned copy');
  for (let level = 0; level < 5; level++) {
    assert.equal(g.weaponUpgradeCost('pen', level), 6 * (level + 1));
    assert.equal(g.upgradeWeapon('pen', level), true);
    assert.equal(g.upgradeWeapon('pen', level), false, 'A stale confirmation cannot spend twice');
    for (const c of g.D.roster) assert.equal(c.weaponLv, level + 1);
  }
  assert.equal(g.D.money, 910); assert.equal(g.D.per.spend, 90); assert.equal(calls.spend, 90);
  assert.equal(g.D.ob[0].weaponLv, 1);
  assert.equal(g.upgradeWeapon('pen', 5), false); assert.equal(g.D.money, 910);
  assert.equal(g.weaponUpgradeCost('sig_alien', 4), 70);
  assert.equal(g.weaponUpgradeCost('fpen', 4), 75);
});

test('purchase and upgrade recheck funds, lock conditions and active business procedures', () => {
  const {context: g} = harness();
  assert.equal(g.buyWeapon('sig_fish'), false);
  g.D.roster.push(employee('fish', {sp: 'fish'}));
  assert.equal(g.buyWeapon('sig_fish'), true); assert.equal(g.D.money, 910);
  g.D.money = 5; assert.equal(g.upgradeWeapon('pen', 0), false); assert.equal(g.D.money, 5);
  g.D.money = 1000; g.blocked = true;
  assert.equal(g.upgradeWeapon('pen', 0), false); assert.equal(g.buyWeapon('pen'), false);
  g.blocked = false;
  assert.equal(g.buyWeapon('fist'), false); assert.equal(g.buyWeapon('unknown'), false);
  assert.equal(g.D.money, 1000);
});

test('battle statistics are snapshots, with no upgrade leakage into generated CPU or saved opponents', () => {
  const {context: g, SF} = harness();
  const player = g.D.roster[0], cpu = SF.cpuTeam(0, 0), saved = clone(cpu);
  const before = SF.newBattle([player], cpu), baseline = clone(before.teams);
  assert.equal(g.upgradeWeapon('pen', 0), true);
  assert.deepEqual(clone(before.teams), baseline);
  assert.deepEqual(clone(cpu), saved);
  const after = SF.newBattle([player], cpu);
  assert.equal(after.teams[0][0].weaponLv, 1);
  assert.equal(after.teams[0][0].hpMax - before.teams[0][0].hpMax, 2);
  assert.deepEqual(clone(after.teams[1]), baseline[1]);
  for (const c of SF.cpuTeam(0, 0)) assert.equal(SF.fighter(c).weaponLv, 0);
});

test('online snapshots preserve equipment levels, sanitize malicious values and enforce eligibility', () => {
  const {context: g, SF} = harness();
  const c = employee('online', {item: 'sig_alien', weaponLv: 4});
  const clean = g.clean(g.snap(c));
  assert.equal(clean.item, c.item); assert.equal(clean.weaponLv, 4);
  for (const key of ['atk', 'hpMax', 'spd', 'crit', 'fav']) assert.equal(SF.fighter(clean)[key], SF.fighter(c)[key]);
  assert.equal(g.clean({...c, weaponLv: 1000}).weaponLv, 5);
  assert.equal(g.clean({...c, weaponLv: -1000}).weaponLv, 0);
  assert.equal(g.clean({...c, sp: 'fish'}).item, 'fist');
  assert.equal(g.clean({...c, rar: 'SR'}).weaponLv, 0);
  assert.equal(g.clean({...c, item: 'fpen', weaponLv: undefined}).weaponLv, 0);
});

test('a twelve-code-point employee name and Lv5 exclusive equipment survive serialized online round trips', () => {
  const {context: g, SF} = harness();
  const name = '𠮷野🌊営業部の新星社員Ａ';
  assert.equal(Array.from(name).length, 12);
  assert.ok(name.length > 12, 'Supplementary characters must not be truncated by UTF-16 code units');
  const c = employee('unicode', {name, sp: 'fish', item: 'sig_fish', weaponLv: 5});
  let received = c;
  for (let trip = 0; trip < 2; trip++) {
    received = g.clean(clone(g.snap(received)));
    assert.equal(received.name, name);
    assert.equal(received.item, 'sig_fish');
    assert.equal(received.weaponLv, 5);
    assert.equal(received.sp, 'fish');
    assert.equal(received.rar, 'UR');
    for (const key of ['name', 'item', 'weaponLv', 'atk', 'hpMax', 'spd', 'crit', 'fav']) {
      assert.equal(SF.fighter(received)[key], SF.fighter(c)[key], key);
    }
  }
});

test('shop distinguishes shared/exclusive weapons, shows actual upgraded stats and preserves collapsed sections', () => {
  const {context: g, view} = harness();
  g.D.weaponLevels.pen = 3; g.vShop();
  assert.match(view.innerHTML, /共通の持ち物/); assert.match(view.innerHTML, /UR専用装備/);
  assert.match(view.innerHTML, /パワー\+2\.4/);
  const fish = /<button[^>]+data-buy="sig_fish"[^>]*>/.exec(view.innerHTML)[0];
  assert.match(fish, /disabled/);
  const signature = view.querySelectorAll('[data-arsenal-catalog]').find(n => n.dataset.arsenalCatalog === 'signature');
  signature.open = true; signature.ontoggle(); g.vShop();
  assert.match(view.innerHTML, /data-arsenal-catalog="signature" open/);
});

test('upgrade button requires confirmation and rejects detached or changed-state events', () => {
  const {context: g, buttons, calls} = harness();
  g.vShop(); const b = buttons().find(b => b.dataset.weaponUpgrade === 'pen');
  b.onclick(); assert.match(b.textContent, /もう一度/); assert.equal(calls.spend, 0);
  b.isConnected = false; b.onclick(); assert.equal(calls.spend, 0);
  g.vShop(); const next = buttons().find(b => b.dataset.weaponUpgrade === 'pen');
  next.onclick(); next.onclick(); assert.equal(calls.spend, 6);
  next.onclick(); assert.equal(calls.spend, 6);
  g.vShop(); const stale = buttons().find(b => b.dataset.weaponUpgrade === 'pen');
  stale.onclick(); g.D.weaponLevels.pen = 2; stale.onclick(); assert.equal(calls.spend, 6);
});
