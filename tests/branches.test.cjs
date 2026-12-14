'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));

function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, 'Source section exists: ' + start);
  return source.slice(from, to);
}

function fixture(saved) {
  let ctx, currentModal = null;
  const saves = [], notices = [], calls = { resumes: 0, renders: 0, league: 0 }, nodes = new Map();
  const document = {activeElement: null, body: {style: {overflow: 'auto'}}};
  function makeElement(tagName) {
    let html = '';
    const children = [], handlers = new Map();
    const node = {
      tagName: tagName.toUpperCase(), isConnected: false, open: false, attributes: {},
      setAttribute(k, v) { this.attributes[k] = String(v); },
      get innerHTML() { return html; },
      set innerHTML(value) {
        for (const child of children) child.isConnected = false;
        children.length = 0; html = value;
        for (const match of value.matchAll(/<(button|article|section|h2)\b([^>]*)>/g)) {
          const attrs = match[2], dataset = {};
          for (const attr of attrs.matchAll(/data-([\w-]+)(?:="([^"]*)")?/g)) {
            dataset[attr[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = attr[2] || '';
          }
          const id = /id="([^"]+)"/.exec(attrs)?.[1];
          const contents = value.slice(match.index + match[0].length).split('</' + match[1] + '>')[0];
          const child = {
            tagName: match[1].toUpperCase(), id, dataset,
            isConnected: this.isConnected, disabled: /\bdisabled\b/.test(attrs),
            textContent: contents, innerHTML: contents,
            focus() { document.activeElement = this; },
            scrollIntoView() { this.scrolled = true; }
          };
          if (id) nodes.set(id, child);
          children.push(child);
        }
      },
      querySelectorAll(selector) {
        const buttons = children.filter(n => n.tagName === 'BUTTON');
        if (selector === 'button:not([disabled])') return buttons.filter(n => !n.disabled);
        const attr = /^\[data-([\w-]+)\]$/.exec(selector);
        if (attr) {
          const key = attr[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          return buttons.filter(n => Object.hasOwn(n.dataset, key));
        }
        return [];
      },
      querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
      addEventListener(type, handler) { handlers.set(type, handler); },
      emit(type, fields = {}) {
        const e = {defaultPrevented: false, stopped: false, preventDefault() { this.defaultPrevented = true; },
          stopPropagation() { this.stopped = true; }, ...fields};
        handlers.get(type)?.(e); return e;
      },
      showModal() { this.open = true; },
      close() { this.open = false; this.emit('close'); },
      remove() { this.isConnected = false; for (const child of children) child.isConnected = false; if (currentModal === this) currentModal = null; },
      connect() { this.isConnected = true; for (const child of children) child.isConnected = true; },
      focus() { document.activeElement = this; },
      scrollIntoView() { this.scrolled = true; }
    };
    return node;
  }
  document.createElement = makeElement;
  document.querySelector = selector => selector === '.modal' && currentModal?.isConnected ? currentModal : null;
  document.body.appendChild = node => { node.connect(); currentModal = node; };
  const view = makeElement('div'); view.connect();
  ctx = vm.createContext({
    D: saved ? clone(saved) : {money: 100000, co: {body: '支社テスト', kabu: 'pre', boss: '社長'},
      per: {n: 31, games: 4, sales: 1200, spend: 80, bonus: 20, inv: 100, w: 4, l: 0,
        policy: 'sales', policyChosen: true},
      cleared: {4: true}, league: {cleared: {regional: true, deepsea: true, orbital: true}},
      roster: [], team: [], ob: [], items: {}, fac: {pr: 3, hq: 3}, mega: {ipo: 1},
      score: 25000, games: 300, hist: [], collection: {owned: {office_garden: 14}}},
    B: null, S: null, tab: 'shop', document,
    $: id => id === 'view' ? view : nodes.get(id) || null,
    esc: value => String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])),
    saveD: () => saves.push(clone(ctx.D)), toast: text => notices.push(text),
    hist: text => ctx.D.hist.push(text), sfx() {}, applyMods() {},
    resumeBusiness: () => calls.resumes++,
    leagueCleared: id => ctx.D.league?.cleared?.[id] === true,
    activeBattle: () => !!(ctx.B && !ctx.B.bt.end || ctx.S && !ctx.S.bt.end),
    openLeague: () => calls.league++,
    render: () => {
      calls.renders++;
      view.innerHTML = ctx.tab === 'home' ? ctx.branchGoalHTML() : ctx.branchDevelopmentHTML();
      if (ctx.tab === 'home') ctx.bindBranchGoals(); else ctx.bindBranchDevelopment();
    },
    go: name => { ctx.tab = name; ctx.render(); }
  });
  const run = code => vm.runInContext(code, ctx);
  run(section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;');
  run([
    section('function pendingBusiness()', '\n'),
    section('function lockPolicy()', '\n'),
    section('function careerReady()', 'function choosePolicy('),
    section('function invest(', '\n'),
    section('/* ---------- 支社開発 ---------- */', '/* ---------- 支社開発 終わり ---------- */')
  ].join('\n'));
  let seed = 20261214;
  ctx.SF.setRng(() => {seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296;});
  if (!saved) {
    const c = ctx.SF.newChar('UR'); c.name = '支社担当';
    ctx.D.roster.push(c); ctx.D.team = [c.id];
  }
  const gameplay = () => clone({roster: ctx.D.roster, team: ctx.D.team, items: ctx.D.items, fac: ctx.D.fac,
    mega: ctx.D.mega, score: ctx.D.score, games: ctx.D.games, league: ctx.D.league, collection: ctx.D.collection});
  return {ctx, run, document, view, saves, notices, calls, gameplay, modal: () => currentModal, nodes};
}

test('legacy and malformed branch data normalize without changing money, employees or earned free looks', () => {
  const g = fixture(), original = g.gameplay(), money = g.ctx.D.money, period = clone(g.ctx.D.per);
  assert.equal(g.ctx.normalizeBranchProgress(g.ctx.D), true);
  assert.deepEqual(clone(g.ctx.D.branches), {v: 1, owned: {}, selected: '', target: 'regional'});
  assert.equal(g.ctx.normalizeBranchProgress(g.ctx.D), false);
  const bad = {v: 9, owned: {regional: 12, deepsea: -1, orbital: Infinity, fake: 1},
    selected: '"><script>bad</script>', target: 'orbital', story: '<script>bad</script>'};
  const normalized = g.ctx.normalizeBranchData(bad);
  assert.deepEqual(clone(normalized), {v: 1, owned: {regional: 12}, selected: '', target: 'orbital'});
  assert.equal(bad.owned.orbital, Infinity, 'The normalizer does not mutate imported input');
  for (const input of [null, [], 'bad', 100, {owned: {regional: true, deepsea: '1', orbital: NaN}}]) {
    assert.deepEqual(clone(g.ctx.normalizeBranchData(input)), {v: 1, owned: {}, selected: '', target: 'regional'});
  }
  assert.deepEqual(g.gameplay(), original); assert.equal(g.ctx.D.money, money);
  assert.deepEqual(clone(g.ctx.D.per), period); assert.equal(g.saves.length, 0);
});

test('branch purchases use the real investment path, charge once and grant no battle or income modifiers', () => {
  const g = fixture(), before = g.gameplay(), beforePer = clone(g.ctx.D.per);
  const power = g.ctx.SF.power(g.ctx.D.roster[0]);
  assert.equal(g.ctx.buyBranch('regional', 100000), true);
  assert.equal(g.ctx.D.money, 97000); assert.equal(g.ctx.D.per.inv, 3100);
  assert.equal(g.ctx.D.per.spend, beforePer.spend);
  for (const key of ['games', 'w', 'l', 'sales', 'bonus']) assert.equal(g.ctx.D.per[key], beforePer[key], key);
  assert.deepEqual(g.gameplay(), before); assert.equal(g.ctx.SF.power(g.ctx.D.roster[0]), power);
  assert.deepEqual(clone(g.ctx.D.branches), {v: 1, owned: {regional: 31}, selected: 'regional', target: 'deepsea'});
  assert.equal(g.saves.length, 1); assert.equal(g.saves[0].money, 97000);
  assert.equal(g.saves[0].branches.owned.regional, 31, 'The same save contains both payment and ownership');
  assert.equal(g.ctx.buyBranch('regional', 97000), false);
  assert.equal(g.ctx.buyBranch('regional', 100000), false);
  assert.equal(g.ctx.D.money, 97000); assert.equal(g.saves.length, 1);
});

test('all three branches consume 4億3,000万 once, then remain free to display after reload', () => {
  const g = fixture();
  for (const id of ['regional', 'deepsea', 'orbital']) assert.equal(g.ctx.buyBranch(id, g.ctx.D.money), true);
  assert.equal(g.ctx.D.money, 57000); assert.equal(g.ctx.D.per.inv, 43100);
  assert.equal(g.ctx.D.branches.target, ''); assert.equal(g.ctx.D.branches.selected, 'orbital');
  const restored = fixture(g.saves.at(-1)), per = clone(restored.ctx.D.per);
  assert.equal(restored.ctx.selectBranch('regional'), true);
  assert.equal(restored.ctx.selectBranch(''), true);
  assert.equal(restored.ctx.D.money, 57000); assert.deepEqual(clone(restored.ctx.D.per), per);
  for (const id of ['regional', 'deepsea', 'orbital']) assert.equal(restored.ctx.buyBranch(id, 57000), false);
  assert.match(restored.ctx.branchGoalHTML(), /3つの支社を開設しました/);
});

test('unknown, locked, unaffordable and stale quotes cannot charge or create ownership', () => {
  const g = fixture();
  delete g.ctx.D.league.cleared.deepsea;
  assert.equal(g.ctx.buyBranch('deepsea', g.ctx.D.money), false);
  for (const id of ['missing', '__proto__', 'constructor']) assert.equal(g.ctx.buyBranch(id, g.ctx.D.money), false);
  assert.equal(g.ctx.buyBranch('regional', g.ctx.D.money - 1), false);
  assert.equal(g.ctx.buyBranch('regional', '100000'), false);
  g.ctx.D.money = 2999; assert.equal(g.ctx.buyBranch('regional', 2999), false);
  for (const money of [Infinity, NaN, -50]) {
    g.ctx.D.money = money;
    assert.equal(g.ctx.buyBranch('regional', money), false);
  }
  assert.equal(g.ctx.D.per.inv, 100); assert.deepEqual(clone(g.ctx.branchState().owned), {});
  assert.equal(g.saves.length, 0);
});

test('actual unfinished CPU, online and pending business guards prevent a purchase', () => {
  const g = fixture();
  for (const state of [{key: 'B', value: {bt: {end: null}}}, {key: 'S', value: {bt: {end: null}}}]) {
    g.ctx[state.key] = state.value;
    assert.equal(g.ctx.buyBranch('regional', 100000), false);
    g.ctx[state.key] = null;
  }
  for (const field of ['lastKessan', 'pendingRetire', 'pendingInheritance']) {
    g.ctx.D[field] = field === 'lastKessan' ? {} : ['pending'];
    assert.equal(g.ctx.buyBranch('regional', 100000), false);
    delete g.ctx.D[field];
  }
  assert.equal(g.calls.resumes, 3); assert.equal(g.saves.length, 0);
  assert.equal(g.ctx.D.money, 100000); assert.equal(g.ctx.D.per.inv, 100);
});

test('investment targets and owned-scene selections are free, bounded and persistent preferences', () => {
  const g = fixture();
  g.ctx.branchState(); const before = g.gameplay(), per = clone(g.ctx.D.per), money = g.ctx.D.money;
  assert.equal(g.ctx.setBranchTarget('orbital'), true);
  assert.equal(g.ctx.setBranchTarget('orbital'), false);
  assert.equal(g.ctx.setBranchTarget('unknown'), false);
  assert.equal(g.ctx.selectBranch('orbital'), false);
  assert.equal(g.ctx.selectBranch(''), false);
  assert.equal(g.ctx.D.branches.target, 'orbital');
  assert.equal(g.ctx.D.money, money); assert.deepEqual(clone(g.ctx.D.per), per); assert.deepEqual(g.gameplay(), before);
  assert.equal(g.ctx.buyBranch('regional', money), true);
  assert.equal(g.ctx.D.branches.target, 'orbital', 'Buying another branch preserves an explicitly selected goal');
  assert.equal(g.ctx.setBranchTarget('regional'), false);
  assert.equal(g.ctx.selectBranch(''), true);
  const restored = fixture(g.saves.at(-1)); assert.equal(restored.ctx.branchState().selected, '');
  assert.equal(restored.ctx.branchState().target, 'orbital');
});

test('home goals wait for late-game progress, show actual remaining funds and preserve purchased stories', () => {
  const g = fixture(); g.ctx.D.cleared = {};
  assert.equal(g.ctx.branchGoalHTML(), '');
  g.ctx.D.cleared[4] = true; g.ctx.D.money = 800;
  let html = g.ctx.branchGoalHTML();
  assert.match(html, /地方支社/); assert.match(html, /3,000万/); assert.match(html, /あと 2,200万/);
  delete g.ctx.D.league.cleared.regional;
  assert.match(g.ctx.branchGoalHTML(), /リーグ制覇が必要/);
  g.ctx.D.money = 5000; g.ctx.D.league.cleared.regional = true;
  assert.equal(g.ctx.buyBranch('regional', 5000), true);
  delete g.ctx.D.cleared[4]; delete g.ctx.D.league.cleared.regional;
  html = g.ctx.branchGoalHTML();
  assert.match(html, /わが社の支社/); assert.match(html, /九人でつないだ、新しい街/);
  assert.match(html, /海底支社/); assert.match(html, /あと 8,000万/);
});

test('the development controls ignore detached callbacks and navigate without spending', () => {
  const g = fixture(); g.ctx.render();
  const target = g.view.querySelectorAll('[data-branch-target]').find(b => b.dataset.branchTarget === 'orbital');
  target.onclick(); assert.equal(g.ctx.D.branches.target, 'orbital');
  const saves = g.saves.length; target.dataset.branchTarget = 'deepsea'; target.onclick();
  assert.equal(g.ctx.D.branches.target, 'orbital'); assert.equal(g.saves.length, saves);
  g.view.querySelector('[data-branch-league]').onclick(); assert.equal(g.calls.league, 1);
  assert.equal(g.ctx.D.money, 100000);
  assert.equal(g.ctx.openBranchDevelopment('deepsea'), true);
  assert.equal(g.document.activeElement.id, 'branch-card-deepsea');
  assert.equal(g.document.activeElement.scrolled, true);
});

test('closing confirmation by top close, footer cancel or Escape leaves the company unchanged', () => {
  for (const way of ['top', 'footer', 'escape']) {
    const g = fixture(); g.ctx.render();
    const previous = g.view.querySelector('[data-branch-buy]'); previous.focus();
    const before = clone(g.ctx.D);
    assert.equal(g.ctx.showBranchPurchase('regional'), true);
    const modal = g.modal();
    assert.equal(g.document.body.style.overflow, 'hidden');
    assert.match(modal.innerHTML, /開設費用/); assert.match(modal.innerHTML, /9億7,000万/);
    if (way === 'escape') {
      const event = modal.emit('keydown', {key: 'Escape'});
      assert.equal(event.defaultPrevented, true); assert.equal(event.stopped, true);
    } else {
      const close = modal.querySelectorAll('[data-branch-close]');
      close[way === 'top' ? 0 : close.length - 1].onclick();
    }
    assert.equal(g.modal(), null); assert.equal(g.document.body.style.overflow, 'auto');
    assert.equal(g.document.activeElement, previous); assert.deepEqual(clone(g.ctx.D), before);
    assert.equal(g.saves.length, 0);
  }
});

test('confirming an opening pays once, survives closing the celebration and can be shown on home', () => {
  const g = fixture(); g.ctx.render(); assert.equal(g.ctx.showBranchPurchase('regional'), true);
  const modal = g.modal(), button = modal.querySelector('[data-branch-confirm]');
  button.onclick();
  assert.equal(g.ctx.D.money, 97000); assert.equal(g.saves.length, 1);
  assert.match(modal.innerHTML, /地方支社、開設！/); assert.match(modal.innerHTML, /九人でつないだ、新しい街/);
  button.onclick(); assert.equal(g.ctx.D.money, 97000); assert.equal(g.saves.length, 1);
  modal.querySelector('[data-branch-home]').onclick();
  assert.equal(g.ctx.tab, 'home'); assert.equal(g.modal(), null);
  assert.equal(g.document.body.style.overflow, 'auto'); assert.match(g.view.innerHTML, /branch-regional/);
  assert.equal(g.ctx.showBranchPurchase('regional'), false);
});

test('a changed balance requires a refreshed quote and a detached confirm cannot spend it', () => {
  const g = fixture(); g.ctx.render(); g.ctx.showBranchPurchase('regional');
  const modal = g.modal(), old = modal.querySelector('[data-branch-confirm]');
  g.ctx.D.money = 8000; old.onclick();
  assert.equal(g.ctx.D.money, 8000); assert.equal(g.saves.length, 0);
  assert.match(modal.innerHTML, /予算が更新されました/); assert.match(modal.innerHTML, /5,000万/);
  assert.equal(old.isConnected, false);
  old.onclick(); assert.equal(g.ctx.D.money, 8000); assert.equal(g.saves.length, 0);
  modal.querySelector('[data-branch-confirm]').onclick();
  assert.equal(g.ctx.D.money, 5000); assert.equal(g.saves.length, 1);
});

test('conditions and company identity are rechecked after confirmation opens', () => {
  const locked = fixture(); locked.ctx.showBranchPurchase('regional');
  delete locked.ctx.D.league.cleared.regional;
  locked.modal().querySelector('[data-branch-confirm]').onclick();
  assert.equal(locked.ctx.D.money, 100000); assert.equal(locked.saves.length, 0);
  assert.match(locked.modal().innerHTML, /地方企業リーグの制覇が必要/);
  assert.equal(locked.modal().querySelector('[data-branch-confirm]').disabled, true);
  const poor = fixture(); poor.ctx.showBranchPurchase('regional'); poor.ctx.D.money = 100;
  poor.modal().querySelector('[data-branch-confirm]').onclick();
  assert.equal(poor.modal().querySelector('[data-branch-confirm]').disabled, true);
  assert.equal(poor.ctx.D.money, 100); assert.equal(poor.saves.length, 0);
  const moved = fixture(); moved.ctx.showBranchPurchase('regional');
  const old = moved.ctx.D; moved.ctx.D = clone(old);
  moved.modal().querySelector('[data-branch-confirm]').onclick();
  assert.equal(moved.ctx.D.money, 100000); assert.equal(old.money, 100000);
  assert.equal(moved.saves.length, 0);
});

test('dialog focus wraps, native cancel restores focus and a closed confirm cannot transact', () => {
  const g = fixture(); g.ctx.render(); const previous = g.view.querySelector('[data-branch-buy]'); previous.focus();
  g.ctx.showBranchPurchase('regional');
  const modal = g.modal(), buttons = modal.querySelectorAll('button:not([disabled])');
  buttons.at(-1).focus(); assert.equal(modal.emit('keydown', {key: 'Tab'}).defaultPrevented, true);
  assert.equal(g.document.activeElement, buttons[0]);
  assert.equal(modal.emit('keydown', {key: 'Tab', shiftKey: true}).defaultPrevented, true);
  assert.equal(g.document.activeElement, buttons.at(-1));
  const confirm = modal.querySelector('[data-branch-confirm]');
  assert.equal(modal.emit('cancel').defaultPrevented, true);
  assert.equal(g.document.activeElement, previous); confirm.onclick();
  assert.equal(g.ctx.D.money, 100000); assert.equal(g.saves.length, 0);
});

test('unknown branch identifiers are never rendered as CSS, HTML or unlocked content', () => {
  const g = fixture();
  g.ctx.D.branches = {owned: {regional: 31, '"><script>bad</script>': 1},
    selected: '"><script>bad</script>', target: '"><script>bad</script>'};
  const html = g.ctx.branchDevelopmentHTML() + g.ctx.branchGoalHTML();
  assert.doesNotMatch(html, /<script>bad|branch-"><|onerror=/);
  assert.equal(g.ctx.branchSceneHTML('"><script>bad</script>', ''), '');
  assert.equal(g.ctx.branchById('__proto__'), null);
  assert.equal(g.ctx.branchFunds(-12345), '−1億2,345万');
});
