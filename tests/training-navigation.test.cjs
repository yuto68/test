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

function game() {
  const nodes = new Map(), calls = { saves: [], missions: [], locks: 0, empty: 0, focuses: [] };
  let markup = '', buttons = [], context;
  const document = { activeElement: null };
  const makeNode = attributes => {
    const attrs = Object.fromEntries([...attributes.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map(m => [m[1], m[2] || '']));
    const node = {
      id: attrs.id, attributes: attrs, dataset: {}, value: attrs.value || '', isConnected: true,
      disabled: Object.hasOwn(attrs, 'disabled'),
      focus(options) { document.activeElement = node; calls.focuses.push({ id: node.id, options }); }
    };
    for (const [key, value] of Object.entries(attrs)) if (key.startsWith('data-')) node.dataset[key.slice(5)] = value;
    if (node.id) nodes.set(node.id, node);
    return node;
  };
  const view = {
    get innerHTML() { return markup; },
    set innerHTML(html) {
      markup = html; for (const node of nodes.values()) node.isConnected = false;
      nodes.clear(); buttons = [];
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
        const node = makeNode(m[1]); node.textContent = m[2]; node.innerHTML = m[2]; buttons.push(node);
      }
      for (const m of html.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/g)) {
        const node = makeNode(m[1]);
        node.options = [...m[2].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map(option => {
          const attrs = makeNode(option[1]);
          return { value: attrs.value, selected: Object.hasOwn(attrs.attributes, 'selected'), text: option[2] };
        });
        node.value = (node.options.find(option => option.selected) || node.options[0] || {}).value || '';
      }
    },
    querySelectorAll: selector => {
      const attr = /^\[data-([^\]]+)\]$/.exec(selector);
      return attr ? buttons.filter(button => Object.hasOwn(button.dataset, attr[1])) : [];
    }
  };
  context = vm.createContext({
    D: { money: 20, roster: [], sel: 'healthy', team: [], items: {}, per: { n: 1, spend: 0 },
      rf: { d: '開発部', h: 'ready', q: '健康' } },
    lastTrain: null, allowed: true, document,
    $: id => id === 'view' ? view : nodes.get(id) || null,
    esc: value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    avatar: () => '', rarB: r => '<span>' + r + '</span>', icoImg: () => '', itStats: () => '',
    weakTo: () => [], kenCost: () => 10, PER_N: 10, MOVE_TO: 10,
    trainMsg: result => result.ev || '',
    careerReady: () => context.allowed,
    lockPolicy: () => { calls.locks++; },
    spend: n => { context.D.money -= n; context.D.per.spend += n; },
    saveD: () => calls.saves.push(JSON.parse(JSON.stringify(context.D))),
    misAdd: (...args) => calls.missions.push(args),
    hist() {}, sfx() {}, buzz() {}, toast() {}, setTimeout() {},
    render: () => context.vTrain(),
    vRoster: () => { calls.empty++; view.innerHTML = '<p>社員がいません</p>'; }
  });
  const run = code => vm.runInContext(code, context);
  run(section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;');
  let seed = 101;
  context.SF.setRng(() => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; });
  context.D.roster = ['healthy', 'sick', 'injured', 'tired'].map(id => Object.assign(context.SF.newChar('N'), { id, name: id, dept: '営業部', sick: 0, inj: 0, fat: 0 }));
  Object.assign(context.D.roster[1], { sick: 3, fat: 80 });
  Object.assign(context.D.roster[2], { inj: 2, fat: 20 });
  context.D.roster[3].fat = 80;
  context.STAT_HELP = Object.fromEntries(context.SF.STATS.map(([key, name]) => [key, [name, '能力説明']]));
  run([
    section('const selC=', '\n'), section('const byId=', '\n'),
    section('function conditionHTML(', 'function cardHTML('),
    section('function trainingFocusHTML(', 'function equip('),
    section('function doTrain(', 'function autoTrain(')
  ].join('\n'));
  context.vTrain();
  return {
    context, calls, view, nodes, document,
    choose(id) { const picker = nodes.get('trainingEmployee'); picker.value = id; picker.onchange({ target: picker }); }
  };
}

test('training picker includes every employee and their availability independently of roster filters', () => {
  const g = game(), picker = g.nodes.get('trainingEmployee');
  assert.deepEqual(picker.options.map(option => option.value), ['healthy', 'sick', 'injured', 'tired']);
  assert.equal(picker.value, 'healthy');
  assert.match(picker.options[1].text, /出場不可：体調不良/);
  assert.match(picker.options[2].text, /出場不可：ケガ/);
  assert.match(picker.options[3].text, /疲労80%・出場可/);
  assert.equal(picker.attributes['aria-describedby'], 'trainingEmployeeHelp');
  assert.equal(g.calls.saves.length, 0);
});

test('switching trainees saves selection, resets the old report and preserves filters when leaving and returning', () => {
  const g = game(), filters = JSON.stringify(g.context.D.rf);
  g.context.lastTrain = { id: 'healthy', out: { gain: {}, ev: '以前の結果' } };
  g.choose('sick');
  assert.equal(g.context.D.sel, 'sick'); assert.equal(g.context.lastTrain, null);
  assert.equal(g.calls.saves.at(-1).sel, 'sick'); assert.equal(g.context.D.money, 20); assert.equal(g.calls.locks, 0);
  assert.equal(JSON.stringify(g.context.D.rf), filters);
  assert.equal(g.document.activeElement, g.nodes.get('trainingEmployee'));
  assert.equal(g.calls.focuses.at(-1).options.preventScroll, true);
  assert.match(g.view.innerHTML, /train-profile[\s\S]*出場不可[\s\S]*体調不良・あと3回休養/);
  g.view.innerHTML = '<p>別の画面</p>'; g.context.vTrain();
  assert.equal(g.nodes.get('trainingEmployee').value, 'sick');
  const reloaded = game(); reloaded.context.D = JSON.parse(JSON.stringify(g.calls.saves.at(-1))); reloaded.context.vTrain();
  assert.equal(reloaded.nodes.get('trainingEmployee').value, 'sick');
});

test('the profile rest action recovers the selected sick employee for free and keeps that employee selected', () => {
  const g = game(); g.choose('sick');
  const other = JSON.stringify(g.context.D.roster.filter(c => c.id !== 'sick'));
  g.nodes.get('trainRestNow').onclick();
  const sick = g.context.D.roster.find(c => c.id === 'sick');
  assert.equal(sick.sick, 2); assert.ok(sick.fat < 80);
  assert.equal(g.context.D.money, 20); assert.equal(g.context.D.per.spend, 0);
  assert.equal(g.context.D.sel, 'sick'); assert.equal(g.nodes.get('trainingEmployee').value, 'sick');
  assert.equal(JSON.stringify(g.context.D.roster.filter(c => c.id !== 'sick')), other);
  assert.deepEqual(g.calls.missions, [['rest']]);
  assert.match(g.view.innerHTML, /体調不良・あと2回休養/);
  assert.equal(g.calls.saves.at(-1).roster.find(c => c.id === 'sick').sick, 2);
});

test('injured employees stay selectable and the new rest shortcut preserves existing business and battle guards', () => {
  const g = game(); g.choose('injured');
  g.context.allowed = false;
  const before = JSON.stringify(g.context.D), count = g.calls.saves.length;
  g.nodes.get('trainRestNow').onclick();
  assert.equal(JSON.stringify(g.context.D), before); assert.equal(g.calls.saves.length, count);
  g.context.allowed = true; g.nodes.get('trainRestNow').onclick();
  assert.equal(g.context.D.roster.find(c => c.id === 'injured').inj, 1);
  assert.match(g.view.innerHTML, /ケガ・あと1回休養/);
});

test('a departed selection falls back to a remaining employee and an empty roster clears stale selection', () => {
  const g = game(); g.choose('injured');
  g.context.lastTrain = { id: 'injured', out: { gain: {}, ev: '古い結果' } };
  g.context.D.roster = g.context.D.roster.filter(c => c.id !== 'injured');
  g.context.vTrain();
  assert.equal(g.context.D.sel, 'healthy'); assert.equal(g.context.lastTrain, null);
  assert.equal(g.nodes.get('trainingEmployee').value, 'healthy');
  assert.equal(g.nodes.get('trainingEmployee').options.some(option => option.value === 'injured'), false);
  const count = g.calls.saves.length;
  g.choose('departed'); assert.equal(g.context.D.sel, 'healthy'); assert.equal(g.calls.saves.length, count);
  assert.equal(g.nodes.get('trainingEmployee').value, 'healthy');
  g.context.D.roster = []; g.context.vTrain();
  assert.equal(g.context.D.sel, null); assert.equal(g.calls.empty, 1); assert.equal(g.calls.saves.at(-1).sel, null);
});

test('health badges distinguish unavailable illness or injury from fatigue without relying on color', () => {
  const g = game();
  const blocked = g.context.conditionHTML({ sick: 3, inj: 2, fat: 80 });
  assert.equal((blocked.match(/出場不可/g) || []).length, 1);
  assert.match(blocked, /体調不良・あと3回休養/); assert.match(blocked, /ケガ・あと2回休養/);
  assert.match(blocked, /class="condition tired">疲労 80%/); assert.doesNotMatch(blocked, /出場可）/);
  const tired = g.context.conditionHTML({ fat: 80 });
  assert.match(tired, /疲労 80%（出場可）/); assert.doesNotMatch(tired, /出場不可/);
  assert.equal(g.context.conditionHTML({ sick: 0, inj: 0, fat: 0 }), '');
});
