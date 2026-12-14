'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, 'Source section exists: ' + start);
  return source.slice(from, to);
}
function employee(id) {
  const keys = ['pow', 'spd', 'sta', 'tec', 'ref', 'tgh'];
  return {
    id, name: id, rar: 'N', sp: 'human', gen: 'm', seed: 1, age0: 30,
    yr: 0, tr: 0, bt: 0, w: 0, l: 0, fat: 0, inj: 0, sick: 0,
    dept: '営業部', traits: [], item: 'fist', lock: false,
    st: Object.fromEntries(keys.map(k => [k, k === 'pow' ? 50 : 40])),
    cap: Object.fromEntries(keys.map(k => [k, 100]))
  };
}
function game(cap, traits = []) {
  const target = employee('target'), partner = employee('partner');
  target.cap.pow = cap;
  partner.traits = traits;
  partner.item = 'pen';
  const nodes = new Map(), calls = { saves: 0, toasts: [] };
  let markup = '', buttons = [];
  const view = {
    get innerHTML() { return markup; },
    set innerHTML(html) {
      markup = html;
      buttons = [...html.matchAll(/<button\b([^>]*\bdata-abs="([^"]+)"[^>]*)>([\s\S]*?)<\/button>/g)]
        .map(m => ({
          dataset: { abs: m[2], trt: /data-trt="([^"]+)"/.exec(m[1])?.[1] },
          textContent: m[3], disabled: /\bdisabled\b/.test(m[1]), isConnected: true
        }));
    },
    querySelectorAll: selector => selector === '[data-abs]' ? buttons : []
  };
  const node = id => {
    if (id === 'view') return view;
    if (!nodes.has(id)) nodes.set(id, {});
    return nodes.get(id);
  };
  const context = vm.createContext({
    D: { money: 100, roster: [target, partner], sel: 'target', team: ['target', 'partner'], items: {} },
    lastTrain: null, document: { activeElement: null },
    selC: () => target,
    byId: id => context.D.roster.find(c => c.id === id),
    $: node, PER_N: 10, MOVE_TO: 10,
    esc: String, avatar: () => '', rarB: () => '', icoImg: () => '',
    itStats: () => '', weakTo: () => [], kenCost: () => 10,
    trainingFocusHTML: () => '',
    trainMsg: result => result.ev || '',
    saveD: () => { calls.saves++; }, hist() {}, sfx() {}, buzz() {},
    toast: text => calls.toasts.push(text), setTimeout() {},
    careerReady: () => true
  });
  vm.runInContext(section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;', context);
  context.SF.setRng(() => 0.5);
  context.STAT_HELP = Object.fromEntries(context.SF.STATS.map(([key, name]) => [key, [name, '能力説明']]));
  // Render the shipped weapon/recovery controls alongside special training.
  vm.runInContext([
    section('function normalizeWeaponProgress(', 'function weaponCardHTML('),
    section('const RECOVERY_STOCK_MAX=', '/* ---------- デイリー・回復アイテム 終わり ---------- */')
  ].join('\n'), context);
  vm.runInContext(section('function conditionHTML(', 'function cardHTML('), context);
  vm.runInContext(section('function vTrain()', 'function equip('), context);
  context.vTrain();
  return { context, target, partner, calls, view, button: () => buttons[0] };
}

test('a capped special-training option is disabled and its handler cannot consume the partner', () => {
  const g = game(130);
  const button = g.button();
  assert.equal(button.disabled, true);
  assert.match(button.textContent, /パワーは上限到達/);
  button.onclick();
  assert.equal(g.context.D.roster.length, 2);
  assert.equal(g.target.cap.pow, 130);
  assert.equal(g.calls.saves, 0);
  assert.equal(g.context.D.items.pen, undefined);
});

test('special training revalidates the cap after the confirmation was armed', () => {
  const g = game(126);
  const button = g.button();
  assert.equal(button.disabled, false);
  button.onclick();
  assert.match(button.textContent, /吸収する？/);
  g.target.cap.pow = 130;
  button.onclick();
  assert.equal(g.context.D.roster.length, 2);
  assert.equal(g.calls.saves, 0);
  assert.equal(g.button().disabled, true);
});

test('near the cap, the shown and reported gain equals the actual increase', () => {
  const g = game(127);
  const button = g.button();
  assert.match(button.textContent, /パワーの上限\+3/);
  button.onclick();
  button.onclick();
  assert.equal(g.target.cap.pow, 130);
  assert.equal(g.context.D.roster.length, 1);
  assert.equal(g.context.D.items.pen, 1);
  assert.equal(g.calls.saves, 1);
  assert.match(g.context.lastTrain.out.ev, /上限が3上がった/);
  assert.doesNotMatch(g.context.lastTrain.out.ev, /上限が4上がった/);
});

test('a useful trait can still be inherited when the corresponding stat cap is full', () => {
  const g = game(130, ['怪力']);
  const button = g.button();
  assert.equal(button.disabled, false);
  assert.equal(button.dataset.trt, '怪力');
  button.onclick();
  button.onclick();
  assert.ok(g.target.traits.includes('怪力'));
  assert.equal(g.target.cap.pow, 130);
  assert.equal(g.context.D.roster.length, 1);
});

test('new species traits do not hide an available third normal trait in special training', () => {
  for (const [sp, trait] of [['robot', '予備電源'], ['tsukumogami', '備品の恩返し']]) {
    const g = game(130, ['怪力']);
    g.target.sp = sp;
    g.target.traits = [trait, '動体視力', '根性'];
    g.context.vTrain();
    const button = g.button();
    assert.equal(button.disabled, false);
    assert.equal(button.dataset.trt, '怪力');
    button.onclick(); button.onclick();
    assert.ok(g.target.traits.includes('怪力'));
    assert.ok(g.target.traits.includes(trait));
    assert.equal(g.target.traits.length, 4);
    assert.equal(g.context.D.roster.length, 1);
  }
});
