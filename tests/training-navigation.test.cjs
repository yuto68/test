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
  const nodes = new Map(), calls = { saves: [], missions: [], locks: 0, empty: 0, focuses: [], timers: [] };
  let markup = '', elements = [], context;
  const document = { activeElement: null };
  const camel = key => key.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  const makeNode = attributes => {
    const attrs = Object.fromEntries([...attributes.matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map(m => [m[1], m[2] || '']));
    const node = {
      id: attrs.id, attributes: attrs, dataset: {}, value: attrs.value || '', isConnected: true,
      disabled: Object.hasOwn(attrs, 'disabled'), hidden: Object.hasOwn(attrs, 'hidden'), open: Object.hasOwn(attrs, 'open'),
      focus(options) { document.activeElement = node; calls.focuses.push({ id: node.id, options }); }
    };
    for (const [key, value] of Object.entries(attrs)) if (key.startsWith('data-')) node.dataset[camel(key.slice(5))] = value;
    if (node.id) nodes.set(node.id, node);
    elements.push(node);
    return node;
  };
  const view = {
    get innerHTML() { return markup; },
    set innerHTML(html) {
      markup = html; for (const node of elements) node.isConnected = false;
      nodes.clear(); elements = [];
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
        const node = makeNode(m[1]); node.textContent = m[2]; node.innerHTML = m[2];
      }
      for (const m of html.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/g)) {
        const node = makeNode(m[1]);
        node.options = [...m[2].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map(option => {
          const attrs = makeNode(option[1]);
          return { value: attrs.value, selected: Object.hasOwn(attrs.attributes, 'selected'), text: option[2] };
        });
        node.value = (node.options.find(option => option.selected) || node.options[0] || {}).value || '';
      }
      for (const m of html.matchAll(/<(?:section|details|input|form)\b([^>]*)>/g)) makeNode(m[1]);
    },
    contains: node => elements.includes(node) && node.isConnected,
    querySelectorAll: selector => {
      const attr = /^\[data-([^\]]+)\]$/.exec(selector);
      return attr ? elements.filter(element => Object.hasOwn(element.dataset, camel(attr[1]))) : [];
    }
  };
  context = vm.createContext({
    D: { money: 20, co: {body:'検証',boss:'社長'}, roster: [], sel: 'healthy', team: [], items: {}, per: { n: 1, spend: 0 },
      rf: { d: '開発部', h: 'ready', q: '健康' } },
    lastTrain: null, allowed: true, document,
    $: id => id === 'view' ? view : nodes.get(id) || null,
    esc: value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    avatar: () => '', rarB: r => '<span>' + r + '</span>', icoImg: () => '', itStats: () => '',
    weakTo: () => [], kenCost: () => 10, PER_N: 10, MOVE_TO: 10,
    dropItem: () => null,
    careerReady: () => context.allowed,
    lockPolicy: () => { calls.locks++; },
    spend: n => { context.D.money -= n; context.D.per.spend += n; },
    saveD: () => calls.saves.push(JSON.parse(JSON.stringify(context.D))),
    misAdd: (...args) => calls.missions.push(args),
    hist() {}, sfx() {}, buzz() {}, toast() {}, setTimeout: fn => calls.timers.push(fn),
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
    section('/* ---------- デイリー・回復アイテム ---------- */', '/* ---------- デイリー・回復アイテム 終わり ---------- */'),
    section('const selC=', '\n'), section('const byId=', '\n'),
    section('function conditionHTML(', 'function cardHTML('),
    section('function normalizeWeaponProgress(', 'function facHTML('),
    section('function trainingFocusHTML(', 'function equip('),
    section('function equip(', 'function doTrain('),
    section('function doTrain(', 'function autoTrain(')
  ].join('\n'));
  context.D.recovery = context.normalizeRecoveryData(context.D.recovery);
  context.normalizeWeaponProgress(context.D);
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

test('training tabs support keyboard navigation without changing saved game state', () => {
  const g = game(), before = JSON.stringify(g.context.D);
  const activePane = () => ['training', 'items', 'details'].filter(key => !g.nodes.get('trainingPane-' + key).hidden);
  const keypress = key => {
    const tab = g.nodes.get('trainingTab-' + g.context.vTrain.ui.pane);
    let prevented = false;
    tab.onkeydown({ key, preventDefault() { prevented = true; } });
    return prevented;
  };
  assert.deepEqual(activePane(), ['training']);
  assert.equal(keypress('ArrowRight'), true);
  assert.deepEqual(activePane(), ['items']);
  assert.equal(g.document.activeElement, g.nodes.get('trainingTab-items'));
  assert.equal(g.nodes.get('trainingTab-items').attributes['aria-selected'], 'true');
  assert.equal(g.nodes.get('trainingTab-training').attributes.tabindex, '-1');
  assert.equal(keypress('End'), true); assert.deepEqual(activePane(), ['details']);
  assert.equal(keypress('ArrowRight'), true); assert.deepEqual(activePane(), ['training']);
  assert.equal(keypress('ArrowLeft'), true); assert.deepEqual(activePane(), ['details']);
  assert.equal(keypress('Home'), true); assert.deepEqual(activePane(), ['training']);
  assert.equal(keypress('ArrowDown'), false);
  assert.equal(JSON.stringify(g.context.D), before);
  assert.equal(g.calls.saves.length, 0);
});

test('equipment and employee changes stay in the item pane and preserve inventory accounting', () => {
  const g = game();
  g.context.D.items.pen = 1;
  g.context.D.roster[0].item = 'fist';
  g.nodes.get('trainingTab-items').onclick();
  const equipButton = g.nodes.get('train-item-pen');
  equipButton.focus(); equipButton.onclick();
  assert.equal(g.context.D.roster[0].item, 'pen');
  assert.equal(g.context.D.items.pen, 0);
  assert.equal(g.context.D.money, 20);
  assert.equal(g.nodes.get('trainingPane-items').hidden, false);
  assert.equal(g.nodes.get('train-item-pen').attributes['aria-pressed'], 'true');
  assert.match(g.nodes.get('train-item-pen').textContent, /装備中/);
  assert.equal(g.document.activeElement, g.nodes.get('train-item-pen'));
  g.nodes.get('train-item-fist').onclick();
  assert.equal(g.context.D.items.pen, 1);
  assert.equal(g.context.D.roster[0].item, 'fist');
  g.choose('sick');
  assert.equal(g.nodes.get('trainingPane-items').hidden, false);
  g.nodes.get('train-item-pen').onclick();
  assert.equal(g.context.D.roster[1].item, 'pen');
  assert.equal(g.context.D.items.pen, 0);
  g.nodes.get('trainRestNow').onclick();
  assert.equal(g.context.D.roster[1].sick, 2);
  assert.equal(g.nodes.get('trainingPane-items').hidden, false);
  assert.equal(g.context.D.roster[1].item, 'pen');
});

test('training keeps the current action focused and preserves expanded guidance across rerenders', () => {
  const g = game();
  const fold = name => g.view.querySelectorAll('[data-trainfold]').find(node => node.dataset.trainfold === name);
  fold('focus').open = true;
  fold('rules').open = true;
  const action = g.nodes.get('train-menu-study');
  action.focus(); action.onclick();
  assert.equal(g.document.activeElement, g.nodes.get('train-menu-study'));
  assert.equal(g.calls.focuses.at(-1).options.preventScroll, true);
  assert.equal(fold('focus').open, true); assert.equal(fold('rules').open, true);
  assert.equal(g.context.D.roster[0].tr, 1);
  assert.equal(g.context.D.money, 19);
  assert.equal(g.context.lastTrain.id, 'healthy');
  g.nodes.get('trainingTab-details').onclick(); g.nodes.get('trainingTab-training').onclick();
  assert.equal(fold('focus').open, true); assert.equal(fold('rules').open, true);
});

test('leaving a pane cancels its confirmations and detached training controls cannot affect another employee', () => {
  const g = game(), workshop = g.nodes.get('kenshu'), oldTraining = g.nodes.get('train-menu-gym');
  workshop.onclick(); assert.match(workshop.textContent, /本当に/);
  g.nodes.get('trainingTab-items').onclick();
  const before = JSON.stringify(g.context.D), saves = g.calls.saves.length;
  workshop.onclick();
  assert.equal(JSON.stringify(g.context.D), before); assert.equal(g.calls.saves.length, saves);
  g.choose('sick');
  const afterSelection = JSON.stringify(g.context.D);
  oldTraining.onclick();
  assert.equal(JSON.stringify(g.context.D), afterSelection);
  g.nodes.get('trainingTab-training').onclick();
  g.nodes.get('kenshu').onclick();
  assert.equal(g.context.D.money, 20, 'A newly rendered action requires a fresh confirmation');
  g.nodes.get('kenshu').onclick();
  assert.equal(g.context.D.money, 10); assert.equal(g.context.D.roster[1].ken, 1);
  assert.equal(g.context.D.roster[0].ken || 0, 0);
});

test('an expired confirmation for a previous employee cannot relabel the current employee action', () => {
  const g = game();
  g.nodes.get('trainingTab-details').onclick();
  g.nodes.get('fire').onclick();
  const oldTimeout = g.calls.timers.at(-1);
  g.choose('sick');
  const fire = g.nodes.get('fire'); fire.onclick();
  assert.match(fire.textContent, /本当にsickさん/);
  oldTimeout();
  assert.match(fire.textContent, /本当にsickさん/);
  assert.equal(g.context.D.roster.length, 4);
});


test('the rename form preserves the selected employee, open pane, focus and stable team references', () => {
  const g=game(),c=g.context.D.roster[0];g.context.D.team=[c.id];c.lock=true;
  g.nodes.get('trainingTab-details').onclick();
  const input=g.nodes.get('employeeNewName'),form=g.nodes.get('renameEmployeeForm'),before=g.context.D.money;
  input.value='<新係長>';input.focus();let prevented=false;
  form.onsubmit({preventDefault(){prevented=true;}});
  assert.equal(prevented,true);assert.equal(c.name,'<新係長>');assert.equal(g.context.D.sel,c.id);
  assert.deepEqual(g.context.D.team,[c.id]);assert.equal(g.context.D.money,before);assert.equal(c.lock,true);
  assert.equal(g.nodes.get('trainingPane-details').hidden,false);
  assert.equal(g.document.activeElement,g.nodes.get('employeeNewName'));
  assert.match(g.view.innerHTML,/&lt;新係長&gt;/);assert.doesNotMatch(g.view.innerHTML,/<新係長>/);
  const saves=g.calls.saves.length;g.choose('sick');form.onsubmit({preventDefault(){}});
  assert.equal(c.name,'<新係長>');assert.equal(g.calls.saves.length,saves+1);
});

test('drinking is limited in the screen as well as the engine and the fourth request cannot change money or the employee', () => {
  const g=game(),c=g.context.D.roster[0];c.nomiCount=2;g.context.vTrain();
  assert.equal(g.nodes.get('train-menu-nomi').disabled,false);assert.match(g.view.innerHTML,/今期あと1回/);
  g.nodes.get('train-menu-nomi').onclick();assert.equal(c.nomiCount,3);assert.equal(c.tr,1);
  assert.equal(g.context.D.per.training,1);assert.equal(g.nodes.get('train-menu-nomi').disabled,true);
  const before=JSON.stringify(g.context.D),saves=g.calls.saves.length;
  g.nodes.get('train-menu-nomi').onclick();g.context.doTrain(c,'nomi');
  assert.equal(JSON.stringify(g.context.D),before);assert.equal(g.calls.saves.length,saves);
  assert.match(g.view.innerHTML,/今期あと0回/);
});

test('the actual training report formats a fractional HP gain once without exposing binary precision', () => {
  const g=game();g.context.lastTrain={id:'healthy',out:{gain:{sta:2.099999999999943},ev:null}};g.context.vTrain();
  assert.match(g.view.innerHTML,/HP\+2\.1/);assert.doesNotMatch(g.view.innerHTML,/099999|999943/);
});

test('the health shortcut reaches recovery items and consumes one item only for the currently selected injured employee', () => {
  const g=game();g.context.D.recovery={aid:1,care:0};g.choose('injured');
  g.nodes.get('trainRecoveryNow').onclick();assert.equal(g.nodes.get('trainingPane-items').hidden,false);
  const c=g.context.D.roster.find(x=>x.id==='injured'),fat=c.fat,tr=c.tr;
  const use=g.view.querySelectorAll('[data-recovery-use]').find(x=>x.dataset.recoveryUse==='aid');assert.equal(use.disabled,false);
  use.onclick();assert.equal(c.inj,0);assert.equal(c.fat,fat);assert.equal(c.tr,tr);assert.equal(g.context.D.recovery.aid,0);
  assert.equal(g.nodes.get('trainingPane-items').hidden,false);
  const saves=g.calls.saves.length;use.onclick();assert.equal(g.calls.saves.length,saves);
});

test('weapon strengthening from the training pane requires confirmation and updates the visible effective level', () => {
  const g=game(),c=g.context.D.roster[0];c.item='pen';c.weaponLv=0;g.context.D.money=100;g.context.vTrain();
  g.nodes.get('trainingTab-items').onclick();
  const upgrade=g.view.querySelectorAll('[data-weapon-upgrade]')[0];upgrade.onclick();assert.equal(g.context.D.money,100);
  upgrade.onclick();assert.equal(c.weaponLv,1);assert.equal(g.context.D.weaponLevels.pen,1);assert.equal(g.context.D.money,94);
  assert.equal(g.nodes.get('trainingPane-items').hidden,false);assert.match(g.view.innerHTML,/Lv1\/5/);
  const before=g.context.D.money;upgrade.onclick();assert.equal(g.context.D.money,before);
});
