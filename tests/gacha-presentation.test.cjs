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

// A small DOM adapter lets the real event handlers run without a browser or dependencies.
function dom(onOpen) {
  const document = { activeElement: null };
  class Element {
    constructor(tagName) {
      this.tagName = tagName.toLowerCase();
      this.attributes = {}; this.dataset = {}; this.style = {};
      this.children = []; this.listeners = {}; this.className = '';
      this.disabled = false; this.isConnected = false; this.open = false;
    }
    setAttribute(name, value) {
      value = String(value); this.attributes[name] = value;
      if (name === 'class') this.className = value;
      if (name === 'id') this.id = value;
      if (name === 'disabled') this.disabled = true;
      if (name.startsWith('data-')) this.dataset[name.slice(5).replace(/-([a-z])/g, (_m, c) => c.toUpperCase())] = value;
    }
    getAttribute(name) { return name === 'class' ? this.className : this.attributes[name] ?? null; }
    get innerHTML() { return this.markup || ''; }
    set innerHTML(markup) {
      for (const node of this.children) node.isConnected = false;
      this.markup = markup; this.children = [];
      for (const match of markup.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)) {
        const node = new Element(match[1]);
        for (const attr of match[2].matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) node.setAttribute(attr[1], attr[2] || '');
        node.isConnected = this.isConnected; node.parent = this;
        this.children.push(node);
      }
    }
    all() { return this.children.flatMap(child => [child, ...child.all()]); }
    matches(selector) {
      if (selector.includes(' ')) selector = selector.split(' ').at(-1);
      if (selector.endsWith(':not([disabled])')) return !this.disabled && this.matches(selector.replace(':not([disabled])', ''));
      if (selector.startsWith('#')) return this.id === selector.slice(1);
      if (selector.startsWith('.')) return this.className.split(/\s+/).includes(selector.slice(1));
      const attr = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector);
      if (attr) return this.getAttribute(attr[1]) !== null && (attr[2] === undefined || this.getAttribute(attr[1]) === attr[2]);
      return this.tagName === selector;
    }
    querySelectorAll(selector) { return this.all().filter(node => selector.split(',').some(part => node.matches(part.trim()))); }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    addEventListener(type, listener) { (this.listeners[type] ||= []).push(listener); }
    dispatch(type, details = {}) {
      const event = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...details };
      for (const listener of this.listeners[type] || []) listener(event);
      if (this['on' + type]) this['on' + type](event);
      return event;
    }
    focus(options) { this.focusOptions = options; document.activeElement = this; }
    appendChild(node) { this.children.push(node); node.parent = this; node.isConnected = true; return node; }
    showModal() { this.open = true; onOpen(this); }
    close() { this.open = false; this.dispatch('close'); }
    remove() { this.isConnected = false; for (const n of this.all()) n.isConnected = false; if (this.parent) this.parent.children = this.parent.children.filter(n => n !== this); }
  }
  document.body = new Element('body'); document.body.isConnected = true; document.body.style.overflow = 'auto';
  document.createElement = name => new Element(name);
  document.getElementById = id => document.body.querySelector('#' + id);
  document.querySelector = selector => document.body.querySelector(selector);
  document.querySelectorAll = selector => document.body.querySelectorAll(selector);
  const view = new Element('main'); view.setAttribute('id', 'view'); view.setAttribute('tabindex', '-1'); document.body.appendChild(view);
  return { document, view };
}

function game(options = {}) {
  const events = [], saves = [], sounds = [], vibrations = [], missions = [], requestedRarities = [];
  let context;
  const { document, view } = dom(() => events.push({ kind: 'open', saved: saves.at(-1) }));
  const math = Object.create(Math);
  math.random = () => options.guaranteeRoll ?? 0.5;
  context = vm.createContext({
    Math: math, document,
    D: { money: 1000, roster: [], team: [], items: {}, free10: false, first: false, cap: 50,
      per: { n: 1, games: 0, spend: 0 }, tot: { hires: 0 }, sound: true, vib: true, sdDone: true },
    B: null, lastPull: null, lastTrain: null, newFlags: {}, allowed: true,
    PULL1: 20, EXP_STEP: 10, CAP_MAX: 150, HH: [{ r: 'SSR', n: 'SSR確定', p: 200 }],
    $: id => document.getElementById(id),
    esc: value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    artImg: () => '', avatar: c => '<span class="avatar">' + c.id + '</span>',
    cardHTML: c => '<button class="card" data-id="' + c.id + '">' + c.name + '</button>',
    careerReady: () => context.allowed,
    pull10Cost: () => options.tenCost ?? 180,
    expandCost: () => 30, capMax: () => 150,
    T_: () => context.D.tot,
    spend: n => { context.D.money -= n; context.D.per.spend += n; },
    saveD: () => { const saved = JSON.parse(JSON.stringify(context.D)); saves.push(saved); events.push({ kind: 'save', saved }); },
    misAdd: (...args) => missions.push(args),
    sfx: name => sounds.push(name),
    navigator: { vibrate: pattern => vibrations.push(Array.from(pattern)) },
    hist() {}, toast() {}, setTimeout() {}, go() {}, startTutorial() {},
    render: () => context.vGacha()
  });
  const run = code => vm.runInContext(code, context);
  run(section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;');
  let seed = 29;
  context.SF.setRng(() => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; });
  const newChar = context.SF.newChar;
  let next = 0;
  context.SF.newChar = rarity => {
    requestedRarities.push(rarity);
    const c = newChar(rarity || options.rarities?.[next] || 'N');
    c.id = 'hire-' + (++next); c.name = '社員 ' + next;
    if (options.onNewChar) options.onNewChar(context, next);
    return c;
  };
  run([
    section('const byId=', '\n'), section('const stamp=', '\n'), section('const autoLock=', '\n'),
    section('const rarB=', '\n'), section('const buzz=', '\n'),
    section('function markNew(', 'let newFlags='), section('function dexScan(', 'let achBusy='),
    section('const RANKS=', '\n'), section('const maxTitle=', '\n'),
    section('const ACH=', '/* 採用時のNEW判定'), section('let achBusy=', 'function showEnding('),
    section('const HIRE_RARITIES=', '/* ---------- ショップ ---------- */')
  ].join('\n'));
  context.vGacha();
  return {
    context, run, document, view, events, saves, sounds, vibrations, missions, requestedRarities,
    modal: () => document.querySelector('.hire-modal'),
    click: selector => { const node = document.querySelector(selector); assert.ok(node, 'Control exists: ' + selector); node.dispatch('click'); }
  };
}

test('all employees, costs and mission progress are saved before the envelope opens and survive reload', () => {
  const g = game({ rarities: ['N', 'R', 'SR', 'SSR', 'UR', 'N', 'R', 'SR', 'SSR', 'UR'] });
  assert.equal(g.context.pull(10), true);
  assert.deepEqual(g.events.map(e => e.kind), ['save', 'open']);
  const saved = g.events[1].saved;
  assert.equal(saved.roster.length, 10); assert.equal(saved.money, 820); assert.equal(saved.per.spend, 180);
  assert.equal(saved.tot.hires, 10); assert.equal(saved.team.length, 3);
  assert.deepEqual(g.missions, [['hire', 10]]);
  const reloaded = game(); reloaded.context.D = JSON.parse(JSON.stringify(saved));
  assert.deepEqual(reloaded.context.D.roster.map(c => c.id), saved.roster.map(c => c.id));
  assert.equal(reloaded.context.D.money, 820);
  assert.match(g.modal().innerHTML, /10人の採用通知が届きました/);
});

test('repeated clicks and reentrant calls cannot charge or recruit twice during any presentation phase', () => {
  const reentrant = [];
  const g = game({ rarities: ['SSR'], onNewChar: (ctx, i) => { if (i === 1) reentrant.push(ctx.pull(1)); } });
  assert.equal(g.context.pull(1), true); assert.deepEqual(reentrant, [false]);
  for (const action of [() => {}, () => g.click('[data-hire-all]'), () => g.click('[data-hire-skip]')]) {
    action(); assert.equal(g.context.pull(1), false); assert.equal(g.context.pull(10), false);
    assert.equal(g.context.D.roster.length, 1); assert.equal(g.context.D.money, 980);
  }
  assert.equal(g.saves.length, 1);
  g.click('[data-hire-done]');
  assert.equal(g.context.pull(1), true, 'A fresh intentional purchase is possible after closing the result');
  assert.equal(g.context.D.roster.length, 2); assert.equal(g.context.D.money, 960);
});

test('free ten-hire and discounted ten-hire preserve the existing SR-or-better replacement rule', () => {
  for (const [roll, expected] of [[0.01, 'UR'], [0.1, 'SSR'], [0.5, 'SR']]) {
    const g = game({ guaranteeRoll: roll }); g.context.D.free10 = true;
    assert.equal(g.context.pull(10), true);
    assert.equal(g.context.D.roster.length, 10); assert.equal(g.context.D.roster[9].rar, expected);
    assert.equal(g.requestedRarities.length, 11); assert.equal(g.requestedRarities[10], expected);
    assert.equal(g.context.D.money, 1000); assert.equal(g.context.D.free10, false);
  }
  const g = game({ tenCost: 140, rarities: ['SR'] });
  g.context.pull(10); assert.equal(g.context.D.money, 860);
  assert.equal(g.requestedRarities.length, 10, 'An existing SR+ keeps all ten original draws');
});

test('invalid, unaffordable, full-roster or blocked recruitment leaves the save untouched', () => {
  for (const setup of [g => { g.context.D.money = 19; }, g => { g.context.D.cap = 0; }, g => { g.context.allowed = false; }]) {
    const g = game(); setup(g); const before = JSON.stringify(g.context.D);
    assert.equal(g.context.pull(1), false); assert.equal(JSON.stringify(g.context.D), before);
    assert.equal(g.requestedRarities.length, 0); assert.equal(g.saves.length, 0); assert.equal(g.modal(), null);
  }
  const g = game();
  for (const n of [0, -1, 2, 100, '10', NaN]) assert.equal(g.context.pull(n), false);
  assert.equal(g.context.D.roster.length, 0); assert.equal(g.saves.length, 0);
});

test('batch summary includes all ten people and all five rarity counts, with visible high-rarity traits and NEW labels', () => {
  const g = game({ rarities: ['N', 'R', 'SR', 'SSR', 'UR', 'N', 'R', 'SR', 'SSR', 'UR'] });
  g.context.pull(10); g.click('[data-hire-all]');
  const html = g.modal().innerHTML;
  assert.equal((html.match(/data-hired-id=/g) || []).length, 10);
  for (const c of g.context.D.roster) {
    assert.match(html, new RegExp('data-hired-id="' + c.id + '"'));
    if (['SSR', 'UR'].includes(c.rar)) for (const t of c.traits) {
      assert.ok(html.includes(t)); assert.ok(html.includes(g.context.SF.TRAITS[t]));
    }
  }
  assert.equal((html.match(/<span>2人<\/span>/g) || []).length, 5);
  assert.match(html, /図鑑 NEW/);
  for (const rarity of ['N', 'R', 'SR', 'SSR', 'UR']) assert.ok(html.includes('data-rarity="' + rarity + '"'));
});

test('sequential opening shows every original employee, advances only on request and ends at the full summary', () => {
  const g = game({ rarities: ['N', 'R', 'SR', 'SSR', 'UR', 'N', 'R', 'SR', 'SSR', 'UR'] });
  g.context.pull(10); g.click('[data-hire-one]');
  for (let i = 0; i < 10; i++) {
    assert.equal(g.run('hireReveal.index'), i);
    assert.equal(g.run('hireReveal.list[hireReveal.index].id'), g.context.D.roster[i].id);
    assert.match(g.modal().innerHTML, new RegExp((i + 1) + ' / 10人目'));
    assert.ok(g.modal().querySelector('[data-hire-skip]'));
    g.click('[data-hire-next]');
  }
  assert.equal(g.run('hireReveal.phase'), 'summary');
  assert.equal(g.modal().querySelectorAll('[data-hired-id]').length, 10);
  assert.equal(g.saves.length, 1, 'Opening presentation never writes game progress');
});

test('skip and Escape expose everyone immediately and never alter adopted employees or budget', () => {
  for (const phase of ['envelope', 'one']) {
    const g = game({ rarities: ['SR'] }); g.context.pull(10);
    if (phase === 'one') g.click('[data-hire-one]');
    const before = JSON.stringify(g.context.D);
    assert.equal(g.modal().dispatch('cancel').defaultPrevented, true);
    assert.equal(g.run('hireReveal.phase'), 'summary');
    assert.equal(g.modal().querySelectorAll('[data-hired-id]').length, 10);
    g.modal().dispatch('cancel'); assert.equal(g.modal(), null);
    assert.equal(JSON.stringify(g.context.D), before); assert.equal(g.saves.length, 1);
  }
});

test('the modal has an accessible name, traps Tab and returns focus and page scrolling on close', () => {
  const g = game({ rarities: ['SSR'] }); g.context.pull(1);
  const m = g.modal();
  assert.equal(m.tagName, 'dialog'); assert.equal(m.open, true);
  assert.equal(m.getAttribute('aria-modal'), 'true'); assert.equal(m.getAttribute('aria-labelledby'), 'hireTitle');
  assert.equal(g.document.body.style.overflow, 'hidden');
  assert.equal(g.document.activeElement, m.querySelector('[data-hire-primary]'));
  let buttons = m.querySelectorAll('button');
  buttons.at(-1).focus(); assert.equal(m.dispatch('keydown', { key: 'Tab' }).defaultPrevented, true);
  assert.equal(g.document.activeElement, buttons[0]);
  m.dispatch('keydown', { key: 'Tab', shiftKey: true }); assert.equal(g.document.activeElement, buttons.at(-1));
  g.click('[data-hire-all]'); assert.equal(g.document.activeElement.id, 'hireTitle');
  m.dispatch('keydown', { key: 'Tab' }); assert.equal(g.document.activeElement, m.querySelector('[data-hire-skip]'));
  g.click('[data-hire-skip]'); g.click('[data-hire-done]');
  assert.equal(g.document.activeElement.id, 'hireResults'); assert.equal(g.document.body.style.overflow, 'auto');
});

test('individual reveal keeps the artwork at the top and lets the arrival note use normal Tab navigation', () => {
  const g = game({ rarities: ['UR'] }); g.context.pull(1); g.click('[data-hire-all]');
  const m = g.modal(), title = m.querySelector('#hireTitle'), note = m.querySelector('summary');
  assert.equal(title.focusOptions.preventScroll, true, 'Focusing the name cannot scroll past the artwork');
  assert.equal(m.querySelector('.hire-shell').scrollTop, 0);
  assert.ok(note, 'The arrival note remains an interactive disclosure');
  note.focus();
  assert.equal(m.dispatch('keydown', { key: 'Tab' }).defaultPrevented, false, 'Tab continues past the note normally');
  assert.equal(m.dispatch('keydown', { key: 'Tab', shiftKey: true }).defaultPrevented, false, 'Shift+Tab can return to the preceding control');
});

test('sound and vibration preferences are respected, and skipping does not play reveal audio', () => {
  const quiet = game({ rarities: ['UR'] }); quiet.context.D.sound = false; quiet.context.D.vib = false;
  quiet.context.pull(1); quiet.click('[data-hire-all]');
  assert.deepEqual(quiet.sounds, []); assert.deepEqual(quiet.vibrations, []);
  const loud = game({ rarities: ['UR'] }); loud.context.pull(1); loud.click('[data-hire-all]');
  assert.deepEqual(loud.sounds, ['hireUR']); assert.equal(loud.vibrations.length, 1);
  const skip = game({ rarities: ['UR'] }); skip.context.pull(1); skip.click('[data-hire-skip]');
  assert.deepEqual(skip.sounds, []); assert.deepEqual(skip.vibrations, []);
});

test('replaying presentation keeps the saved result and existing practice, training and team actions', () => {
  const g = game({ rarities: ['SSR'] }); g.context.pull(1); g.click('[data-hire-skip]'); g.click('[data-hire-done]');
  const before = JSON.stringify(g.context.D);
  for (const id of ['hirePractice', 'hireTrain', 'hireTeam']) assert.ok(g.document.getElementById(id));
  g.click('#hireReplay'); g.click('[data-hire-all]'); g.click('[data-hire-next]');
  assert.equal(JSON.stringify(g.context.D), before); assert.equal(g.saves.length, 1); assert.equal(g.requestedRarities.length, 1);
  g.click('[data-hire-done]');
  g.context.D.roster = []; g.context.vGacha();
  assert.equal(g.document.getElementById('hireReplay'), null, 'Employees who left cannot appear in a stale replay');
});

test('head hunting confirms once, saves before presentation and cannot be repeated while revealing', () => {
  const g = game(); const headhunt = g.view.querySelector('[data-hh]');
  headhunt.dispatch('click'); assert.equal(g.context.D.roster.length, 0); assert.equal(g.saves.length, 0);
  headhunt.dispatch('click'); assert.equal(g.context.D.roster.length, 1); assert.equal(g.context.D.money, 800);
  assert.equal(g.context.D.roster[0].rar, 'SSR'); assert.deepEqual(g.events.map(e => e.kind), ['save', 'open']);
  headhunt.dispatch('click'); assert.equal(g.context.D.roster.length, 1); assert.equal(g.context.D.money, 800);
});

test('presentation escapes employee text and does not hide SSR/UR traits behind a tooltip', () => {
  const g = game();
  const employee = g.context.SF.newChar('SSR'); employee.name = '<img src=x onerror=alert(1)>'; employee.dept = '<script>bad</script>';
  const html = g.context.hireSummaryHTML([employee], { [employee.id]: ['<b>NEW</b>'] });
  assert.doesNotMatch(html, /<img src=x|<script>bad|<b>NEW/);
  assert.match(html, /&lt;img/); assert.match(html, /&lt;b&gt;NEW/);
  assert.match(html, /<dt>/); assert.match(html, /<dd>/);
  assert.match(source, /@media\(prefers-reduced-motion:reduce\)\{\.hire-modal \*/);
  assert.match(source, /\.hire-modal \*::after\{animation:none!important;transition:none!important/);
  assert.match(source, /\.hire-modal::backdrop\{background:#[\da-f]{6}\}/i, 'The envelope backdrop must be opaque so unrevealed results cannot be read');
});

test('unsupported native dialogs fall back to the complete saved result without locking recruitment', () => {
  const g = game({ rarities: ['UR'] });
  const create = g.document.createElement;
  g.document.createElement = name => { const node = create(name); if (name === 'dialog') node.showModal = undefined; return node; };
  assert.equal(g.context.pull(1), true);
  assert.equal(g.modal(), null); assert.equal(g.run('hireReveal'), null); assert.equal(g.run('hireBusy'), false);
  assert.equal(g.document.activeElement.id, 'hireResults'); assert.equal(g.document.body.style.overflow, 'auto');
  assert.equal(g.saves[0].roster.length, 1); assert.equal(g.saves[0].money, 980);
  assert.match(g.view.innerHTML, /今回の採用・1人/); assert.match(g.view.innerHTML, /hire-1/);
});

test('a failed showModal call removes the overlay and restores scrolling while retaining the saved hires', () => {
  for (const openedBeforeError of [false, true]) {
    const g = game({ rarities: ['SSR'] });
    const create = g.document.createElement;
    g.document.createElement = name => {
      const node = create(name);
      if (name === 'dialog') node.showModal = () => { node.open = openedBeforeError; throw new Error('Dialog unavailable'); };
      return node;
    };
    assert.equal(g.context.pull(1), true);
    assert.equal(g.modal(), null); assert.equal(g.run('hireReveal'), null); assert.equal(g.run('hireBusy'), false);
    assert.equal(g.document.activeElement.id, 'hireResults'); assert.equal(g.document.body.style.overflow, 'auto');
    assert.equal(g.saves[0].roster.length, 1); assert.equal(g.saves[0].money, 980);
  }
});

test('focus restoration finds fresh result nodes after the background HTML is rendered again', () => {
  const g = game({ rarities: ['UR'] }); g.context.pull(1);
  const old = g.document.getElementById('hireResults');
  g.context.vGacha();
  const current = g.document.getElementById('hireResults');
  assert.notEqual(current, old); assert.equal(old.isConnected, false);
  g.click('[data-hire-skip]'); g.click('[data-hire-done]');
  assert.equal(g.document.activeElement, current); assert.equal(g.document.body.style.overflow, 'auto');
});

test('an exception after saving cannot leave the purchase guard set or roll back saved employees', () => {
  const g = game({ rarities: ['SSR'] });
  g.context.render = () => { throw new Error('Rendering interrupted'); };
  assert.throws(() => g.context.pull(1), /Rendering interrupted/);
  assert.equal(g.run('hireBusy'), false); assert.equal(g.run('hireReveal'), null);
  assert.equal(g.saves[0].roster.length, 1); assert.equal(g.saves[0].money, 980);
  g.context.render = () => g.context.vGacha();
  g.context.render();
  assert.match(g.view.innerHTML, /今回の採用・1人/);
  assert.equal(g.context.pull(1), true);
});

test('ten-hire preview shows the exact remaining budget and period expense for normal and discounted prices', () => {
  for (const [cost, after, expense] of [[180, 20, 205], [140, 60, 165]]) {
    const g = game({ tenCost: cost });
    g.context.D.money = 200; g.context.D.per.spend = 25; g.context.vGacha();
    assert.match(g.view.innerHTML, new RegExp('採用後の予算：<b>' + after + '万</b> ／ 今期経費：<b>' + expense + '万</b>'));
    assert.match(g.view.innerHTML, /基本育成は1回1〜2万/);
    assert.equal(g.document.getElementById('p10').getAttribute('aria-describedby'), 'hireBudgetPreview');
    assert.equal(g.document.getElementById('p10').disabled, false);
    assert.equal(g.saves.length, 0, 'Showing the estimate never spends budget');
  }
});

test('ten-hire preview explains a shortfall without negative budgets and keeps the first ten hires free', () => {
  const g = game({ tenCost: 140 }); g.context.D.money = 25; g.context.vGacha();
  assert.match(g.view.innerHTML, /採用費が115万不足しています/);
  assert.doesNotMatch(g.view.innerHTML, /採用後の予算：|\-115万/);
  assert.equal(g.document.getElementById('p10').disabled, true);
  g.context.D.free10 = true; g.context.D.money = 0; g.context.vGacha();
  assert.match(g.view.innerHTML, /創業記念の10人採用は無料です（採用費0万）/);
  assert.doesNotMatch(g.view.innerHTML, /採用費が\d+万不足/);
  assert.equal(g.document.getElementById('p10').disabled, false);
  assert.equal(g.context.D.money, 0); assert.equal(g.saves.length, 0);
});

test('first SSR achievement is credited before the initial hiring header and budget preview are rendered, exactly once', () => {
  for (const method of ['ten', 'headhunt']) {
    const g = game({ rarities: ['SSR'] });
    Object.assign(g.context.D, { co: { boss: 'テスト社長' }, money: 5000, mega: {}, cleared: {} });
    g.context.D.per.sales = 0;
    Object.assign(g.context, { PER_N: 10, nextRank: () => null, rankOf: () => '零細企業', rankNo: () => 1, coName: () => 'テスト会社', evNow: () => 'none' });
    g.run(section('function formatFunds(', 'function settlementBonusTiers(') + section('function moneyHTML()', '/* ログインボーナス'));
    const header = g.document.createElement('div'); header.setAttribute('id', 'money'); g.document.body.appendChild(header);
    g.context.render = () => { header.innerHTML = g.context.moneyHTML(); g.context.vGacha(); };
    if (method === 'ten') g.context.pull(10);
    else { const button = g.view.querySelector('[data-hh]'); button.dispatch('click'); button.dispatch('click'); }
    const cost = method === 'ten' ? 180 : 200, budget = 5000 - cost + 15;
    assert.equal(g.context.D.ach.ssr, 1);
    assert.equal(g.context.D.money, budget);
    assert.match(header.innerHTML, new RegExp('予算 <b>' + g.context.formatFunds(budget) + '</b>'));
    assert.match(g.view.innerHTML, new RegExp('採用後の予算：<b>' + (budget - 180) + '万</b> ／ 今期経費：<b>' + (cost + 180) + '万</b>'));
    const opened = g.events.find(e => e.kind === 'open');
    assert.equal(opened.saved.money, budget); assert.equal(opened.saved.ach.ssr, 1);
    const saves = g.saves.length;
    g.context.achCheck(); g.context.achCheck();
    assert.equal(g.context.D.money, budget, 'The scheduled achievement check cannot credit the same reward again');
    assert.equal(g.saves.length, saves);
    g.click('[data-hire-skip]'); g.click('[data-hire-done]');
    assert.match(header.innerHTML, new RegExp('予算 <b>' + g.context.formatFunds(budget) + '</b>'));
  }
});

test('executive and species arrivals follow the saved rarity and can be skipped immediately without extra hires', () => {
  for (const [rarity, species, expected] of [
    ['N', 'human', 'office'], ['R', 'human', 'office'], ['SR', 'human', 'office'], ['SSR', 'human', 'board'],
    ['UR', 'alien', 'alien'], ['UR', 'fish', 'fish'], ['UR', 'tanuki', 'tanuki'],
    ['UR', 'robot', 'robot'], ['UR', 'tsukumogami', 'tsukumogami'], ['UR', 'future-species', 'special']
  ]) {
    const g = game(); const employee = g.context.SF.newChar(rarity); employee.sp = species;
    g.context.D.roster = [employee];
    const before = JSON.stringify(g.context.D), generated = g.requestedRarities.length;
    g.context.showHirePresentation([employee], {}); g.click('[data-hire-all]');
    const html = g.modal().innerHTML;
    assert.match(html, new RegExp('data-scene="' + expected + '"'));
    assert.match(html, new RegExp('hire-upgrade-envelope" data-rarity="' + rarity + '"'));
    assert.match(html, /入社メモを読む/);
    assert.ok(g.modal().querySelector('[data-hire-next]'), 'The reveal never disables the next action while animating');
    g.click('[data-hire-skip]');
    assert.equal(g.run('hireReveal.phase'), 'summary');
    assert.equal(JSON.stringify(g.context.D), before); assert.equal(g.requestedRarities.length, generated);
    assert.equal(g.saves.length, 0, 'The animation reads an existing result without changing the save');
  }
});

test('arrival text is deterministic, escaped, and uses the company seal already selected by the player', () => {
  const g = game();
  const employee = g.context.SF.newChar('SSR'); employee.name = '<img src=x onerror=bad>';
  g.context.D.collection = { selected: { seal: 'seal_master' }, owned: { seal_master: 1 } };
  const memo = g.context.hireEntryMemo(employee);
  assert.equal(g.context.hireEntryMemo(employee), memo);
  g.context.showHirePresentation([employee], {}); g.click('[data-hire-all]');
  assert.match(g.modal().innerHTML, /company-seal seal_master/);
  assert.match(g.modal().innerHTML, /役員面接/);
  assert.doesNotMatch(g.modal().innerHTML, /<img src=x/);
  assert.match(g.modal().innerHTML, /&lt;img/);
  assert.match(source, /\.hire-upgrade-envelope\{display:none\}/, 'Reduced motion leaves the portrait visible instead of an unopened envelope');
});
