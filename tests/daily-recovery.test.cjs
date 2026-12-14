'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));
function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, 'Shipped source section exists: ' + start);
  return source.slice(from, to);
}

function fixture(saved, at = '2026-12-14T03:00:00Z') {
  let now = Date.parse(at), markup = '', nodes = [], ctx;
  const calls = { writes: [], locks: 0, resumed: 0, renders: 0, history: [], toasts: [], navigation: [], battleModes: [] };
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const view = {
    get innerHTML() { return markup; },
    set innerHTML(html) {
      markup = html; for (const node of nodes) node.isConnected = false; nodes = [];
      for (const match of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
        const attrs = Object.fromEntries([...match[1].matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map(a => [a[1], a[2] || '']));
        const node = { dataset: {}, attrs, isConnected: true, disabled: Object.hasOwn(attrs, 'disabled'), text: match[2] };
        for (const [key, value] of Object.entries(attrs)) if (key.startsWith('data-')) node.dataset[key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
        nodes.push(node);
      }
    },
    querySelectorAll(selector) {
      const attr = /^\[data-([^\]]+)\]$/.exec(selector);
      if (!attr) return [];
      const key = attr[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      return nodes.filter(node => Object.hasOwn(node.dataset, key));
    }
  };
  const employee = { id: 'one', name: '一郎', inj: 3, sick: 2, fat: 70, tr: 10, yr: 2 };
  ctx = vm.createContext({
    Date: Clock,
    D: saved ? copy(saved) : { co: { body: '検証会社' }, money: 20, per: { n: 1, games: 0, sales: 0, bonus: 2, spend: 0 }, roster: [employee], sel: 'one', recovery: { aid: 2, care: 2 } },
    tab: 'home', B: null, S: null, business: false, lastTrain: { id: 'one', out: {} },
    $: id => id === 'view' ? view : null,
    esc: value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    byId: id => ctx.D.roster.find(c => c.id === id),
    pendingBusiness: () => ctx.business,
    resumeBusiness: () => { calls.resumed++; },
    lockPolicy: () => { calls.locks++; },
    spend: n => { calls.locks++; ctx.D.money -= n; ctx.D.per.spend += n; },
    saveD: () => { calls.writes.push(copy(ctx.D)); },
    hist: message => calls.history.push(message),
    toast: message => calls.toasts.push(message),
    sfx() {},
    vTrain() {},
    setBattleMode: mode => calls.battleModes.push(mode),
    go: target => { calls.navigation.push(target); ctx.tab = target; ctx.render(); },
    render() {
      calls.renders++;
      if (ctx.tab === 'shop') { view.innerHTML = ctx.recoveryShopHTML(); ctx.bindRecoveryShop(); }
      else if (ctx.tab === 'train') { const c = ctx.byId(ctx.D.sel); view.innerHTML = ctx.recoveryEmployeeHTML(c); if (c) ctx.bindRecoveryEmployee(c); }
      else { view.innerHTML = ctx.dailyHTML(); ctx.bindDaily(); }
    }
  });
  vm.runInContext(section('const IMGD=', 'const rankNo=') + '\n' +
    section('function careerReady()', 'function choosePolicy(') + '\n' +
    section('/* ---------- デイリー・回復アイテム ---------- */', '/* ---------- デイリー・回復アイテム 終わり ---------- */'), ctx);
  return {
    ctx, calls, view,
    at(value) { now = Date.parse(value); },
    button(key, value) { return nodes.find(node => node.dataset[key] === value); },
    show(tab) { ctx.tab = tab; ctx.render(); }
  };
}

test('daily reset uses Japan midnight regardless of local timezone, including year and leap boundaries', () => {
  const { ctx } = fixture();
  for (const [instant, day] of [
    ['2026-12-13T14:59:59.999Z', '2026-12-13'], ['2026-12-13T15:00:00Z', '2026-12-14'],
    ['2026-12-31T15:00:00Z', '2027-01-01'], ['2028-02-28T15:00:00Z', '2028-02-29']
  ]) assert.equal(ctx.dailyDayKey(Date.parse(instant)), day);
  for (const day of ['2026-02-29', '2026-13-01', '2026-1-01', '', null, 20261214]) assert.equal(ctx.validDailyDay(day), false);
  assert.equal(ctx.validDailyDay('2028-02-29'), true);
});

test('old, malformed and imported daily fields normalize to a whitelisted state without mutating the input', () => {
  const { ctx } = fixture();
  const raw = { v: 88, day: '2026-12-14', done: { login: false, rest: 'true', cpu: 1, injected: true }, claimed: { rest: true, cpu: 'true', injected: true }, injected: 999 };
  const before = copy(raw), state = copy(ctx.normalizeDailyData(raw));
  assert.deepEqual(raw, before);
  assert.deepEqual(state, { v: 1, day: '2026-12-14', done: { login: true, rest: true, cpu: true }, claimed: { login: false, rest: true, cpu: false } });
  for (const invalid of [undefined, null, [], 'legacy', { day: '2026-02-30', claimed: { login: true } }, { day: '2026-12-13', claimed: { login: true } }]) {
    const normalized = copy(ctx.normalizeDailyData(invalid));
    assert.equal(normalized.day, '2026-12-14'); assert.equal(normalized.claimed.login, false); assert.equal(normalized.done.login, true);
  }
});

test('progress has no cash effect and each of the three claims atomically awards the correct total once', () => {
  const g = fixture(), { ctx, calls } = g;
  assert.equal(ctx.dailyProgress('rest'), true); assert.equal(ctx.dailyProgress('rest', 80), false);
  assert.equal(ctx.dailyProgress('cpu'), true); assert.equal(ctx.dailyProgress('cpu', 2), false);
  assert.equal(ctx.dailyProgress('injected', 1000), false); assert.equal(ctx.dailyProgress('cpu', Infinity), false);
  assert.equal(ctx.D.money, 20); assert.equal(calls.writes.length, 0);
  for (const [id, amount] of [['login', 5], ['rest', 5], ['cpu', 10]]) {
    const before = ctx.D.money, writes = calls.writes.length;
    assert.equal(ctx.claimDaily(id, '2026-12-14'), true);
    assert.equal(ctx.D.money, before + amount); assert.equal(calls.writes.length, writes + 1);
    const stored = calls.writes.at(-1);
    assert.equal(stored.daily.claimed[id], true); assert.equal(stored.money, before + amount);
    assert.equal(stored.per.bonus, stored.money - 18, 'Claim marker, available money and period bonus share one save');
    assert.equal(ctx.claimDaily(id, '2026-12-14'), false); assert.equal(calls.writes.length, writes + 1);
  }
  assert.equal(ctx.D.money, 40); assert.equal(ctx.D.per.bonus, 22); assert.equal(ctx.D.per.sales, 0); assert.equal(ctx.D.per.spend, 0);
  assert.equal(calls.locks, 0, 'Receiving a daily reward does not lock the chosen management policy');
  const reload = fixture(calls.writes.at(-1));
  for (const id of ['login', 'rest', 'cpu']) assert.equal(reload.ctx.claimDaily(id, '2026-12-14'), false);
  assert.equal(reload.ctx.D.money, 40); assert.equal(reload.calls.writes.length, 0);
});

test('unfinished missions cannot be claimed, and drawing the panels does not change saved money or daily state', () => {
  const { ctx, calls } = fixture();
  ctx.ensureDaily(); const before = copy(ctx.D);
  assert.equal(ctx.claimDaily('rest'), false); assert.equal(ctx.claimDaily('cpu'), false);
  for (let i = 0; i < 10; i++) { ctx.dailyHTML(); ctx.recoveryShopHTML(); ctx.recoveryEmployeeHTML(ctx.D.roster[0]); }
  assert.deepEqual(copy(ctx.D), before); assert.equal(calls.writes.length, 0);
});

test('yesterday’s live claim button cannot claim the new day at the JST reset boundary', () => {
  const g = fixture(undefined, '2026-12-14T14:59:59.999Z'); g.ctx.ensureDaily(); g.show('home');
  const yesterday = g.button('dailyClaim', 'login');
  g.at('2026-12-14T15:00:00Z'); yesterday.onclick();
  assert.equal(g.ctx.D.money, 20); assert.equal(g.ctx.D.daily.day, '2026-12-15'); assert.equal(g.ctx.D.daily.claimed.login, false);
  assert.equal(g.calls.writes.length, 1, 'Only the new unclaimed day is persisted');
  g.button('dailyClaim', 'login').onclick(); yesterday.onclick();
  assert.equal(g.ctx.D.money, 25); assert.equal(g.calls.writes.length, 2);
  assert.equal(g.ctx.D.daily.done.cpu, false); assert.equal(g.ctx.D.daily.done.rest, false);
});

test('clock rollback keeps the most recent claims and only a later JST day resets them', () => {
  const g = fixture(); g.ctx.dailyProgress('rest'); g.ctx.dailyProgress('cpu');
  for (const id of ['login', 'rest', 'cpu']) g.ctx.claimDaily(id, '2026-12-14');
  const saved = copy(g.ctx.D);
  for (const instant of ['2026-12-12T03:00:00Z', '2026-12-13T03:00:00Z', '2026-12-14T03:00:00Z']) {
    g.at(instant); g.ctx.ensureDaily();
    for (const id of ['login', 'rest', 'cpu']) assert.equal(g.ctx.claimDaily(id), false);
    assert.equal(g.ctx.D.money, 40); assert.equal(g.ctx.D.daily.day, '2026-12-14');
  }
  const reload = fixture(saved, '2026-12-12T03:00:00Z');
  assert.equal(reload.ctx.claimDaily('login'), false); assert.match(reload.ctx.dailyHTML(), /2026-12-14分の受取状況を保持/);
  g.at('2026-12-14T15:00:00Z'); assert.equal(g.ctx.claimDaily('login'), true);
  assert.equal(g.ctx.D.money, 45); assert.equal(g.ctx.claimDaily('login'), false);
});

test('daily claims, purchases and recovery all respect the actual CPU, online and HR guards', () => {
  for (const mode of ['cpu', 'online', 'hr']) {
    const g = fixture(); g.ctx.ensureDaily();
    if (mode === 'cpu') g.ctx.B = { bt: { end: null } };
    if (mode === 'online') g.ctx.S = { bt: { end: null } };
    if (mode === 'hr') g.ctx.business = true;
    const before = copy(g.ctx.D), c = g.ctx.D.roster[0];
    assert.equal(g.ctx.claimDaily('login'), false, mode); assert.equal(g.ctx.buyRecovery('aid'), false, mode); assert.equal(g.ctx.useRecovery(c, 'aid'), false, mode);
    assert.deepEqual(copy(g.ctx.D), before, mode); assert.equal(g.calls.writes.length, 0, mode);
    assert.equal(g.calls.resumed, mode === 'hr' ? 3 : 0);
  }
});

test('consumable imports clamp finite numeric quantities and remove unknown inventory types', () => {
  const { ctx } = fixture();
  assert.deepEqual(copy(ctx.normalizeRecoveryData({ aid: 100.9, care: -6, injected: 999 })), { aid: 99, care: 0 });
  assert.deepEqual(copy(ctx.normalizeRecoveryData({ aid: 3.9, care: 2 })), { aid: 3, care: 2 });
  for (const invalid of [null, [], 'legacy', { aid: Infinity, care: NaN }, { aid: '99', care: true }]) assert.deepEqual(copy(ctx.normalizeRecoveryData(invalid)), { aid: 0, care: 0 });
});

test('purchase changes budget, expenses and exactly one inventory count in the same save', () => {
  const { ctx, calls } = fixture();
  assert.equal(ctx.buyRecovery('aid'), true); assert.equal(ctx.D.money, 15); assert.equal(ctx.D.per.spend, 5);
  assert.deepEqual(copy(ctx.D.recovery), { aid: 3, care: 2 }); assert.equal(calls.locks, 1); assert.equal(calls.writes.length, 1);
  assert.equal(calls.writes[0].money, 15); assert.equal(calls.writes[0].per.spend, 5); assert.equal(calls.writes[0].recovery.aid, 3);
  ctx.D.money = 4; const before = copy(ctx.D);
  assert.equal(ctx.buyRecovery('aid'), false); assert.deepEqual(copy(ctx.D), before);
  ctx.D.money = 100; ctx.D.recovery.aid = 99; const full = copy(ctx.D);
  assert.equal(ctx.buyRecovery('aid'), false); assert.equal(ctx.buyRecovery('constructor'), false); assert.equal(ctx.buyRecovery('unknown'), false);
  assert.deepEqual(copy(ctx.D), full); assert.equal(calls.writes.length, 1);
});

test('first aid heals only injury without advancing age or growth, and ineffective repeated use consumes nothing', () => {
  const { ctx, calls } = fixture(), c = ctx.D.roster[0], before = copy(c), other = { id: 'two', name: '二郎', inj: 2, sick: 1, fat: 90 };
  ctx.D.roster.push(other); const otherBefore = copy(other), account = copy(ctx.D.per);
  assert.equal(ctx.useRecovery(c, 'aid'), true); assert.equal(c.inj, 0);
  assert.deepEqual(copy(c), { ...before, inj: 0 }); assert.deepEqual(copy(other), otherBefore);
  assert.equal(ctx.D.recovery.aid, 1); assert.equal(ctx.D.recovery.care, 2); assert.equal(ctx.D.money, 20); assert.deepEqual(copy(ctx.D.per), account);
  assert.equal(ctx.lastTrain, null); assert.equal(calls.locks, 1); assert.equal(calls.writes.length, 1);
  assert.equal(calls.writes[0].recovery.aid, 1); assert.equal(calls.writes[0].roster[0].inj, 0);
  const after = copy(ctx.D); assert.equal(ctx.useRecovery(c, 'aid'), false); assert.deepEqual(copy(ctx.D), after); assert.equal(calls.writes.length, 1);
});

test('condition care heals only illness and rejects empty stock, copies, departed and retired targets', () => {
  const { ctx, calls } = fixture(), c = ctx.D.roster[0];
  assert.equal(ctx.useRecovery(c, 'care'), true); assert.equal(c.sick, 0); assert.equal(c.inj, 3); assert.equal(c.fat, 70); assert.equal(ctx.D.recovery.care, 1);
  ctx.D.recovery.aid = 0; const noStock = copy(ctx.D);
  assert.equal(ctx.useRecovery(c, 'aid'), false); assert.deepEqual(copy(ctx.D), noStock);
  ctx.D.recovery.aid = 3;
  assert.equal(ctx.useRecovery(copy(c), 'aid'), false); c.ob = true; assert.equal(ctx.useRecovery(c, 'aid'), false); delete c.ob;
  ctx.D.roster = []; assert.equal(ctx.useRecovery(c, 'aid'), false); assert.equal(ctx.useRecovery(null, 'aid'), false); assert.equal(ctx.useRecovery(c, 'constructor'), false);
  assert.equal(ctx.D.recovery.aid, 3); assert.equal(c.inj, 3); assert.equal(calls.writes.length, 1);
});

test('shop callbacks recheck stock and money, and detached or old-company controls cannot transact', () => {
  const g = fixture(); g.show('shop'); const stale = g.button('recoveryBuy', 'aid');
  stale.onclick(); stale.onclick(); assert.equal(g.ctx.D.recovery.aid, 3); assert.equal(g.ctx.D.money, 15);
  const insufficient = g.button('recoveryBuy', 'aid'); g.ctx.D.money = 0; insufficient.onclick(); assert.equal(g.ctx.D.recovery.aid, 3);
  g.ctx.D.money = 20; g.show('shop'); const oldCompany = g.button('recoveryBuy', 'aid'); g.ctx.D = copy(g.ctx.D); oldCompany.onclick(); assert.equal(g.ctx.D.money, 20);
  g.show('shop'); const wrongPage = g.button('recoveryBuy', 'aid'); g.ctx.tab = 'home'; wrongPage.onclick(); assert.equal(g.ctx.D.money, 20);
});

test('employee callbacks reject stale selection, a new training-page token, and a repeated detached click', () => {
  const g = fixture(), c = g.ctx.D.roster[0]; g.show('train');
  const changedSelection = g.button('recoveryUse', 'aid'); g.ctx.D.sel = 'another'; changedSelection.onclick(); assert.equal(c.inj, 3);
  g.ctx.D.sel = c.id; g.show('train'); let live = false;
  g.ctx.bindRecoveryEmployee(c, () => live); g.button('recoveryUse', 'aid').onclick(); assert.equal(c.inj, 3);
  live = true; const button = g.button('recoveryUse', 'aid'); button.onclick(); button.onclick();
  assert.equal(c.inj, 0); assert.equal(g.ctx.D.recovery.aid, 1); assert.equal(g.calls.writes.length, 1);
});

test('daily controls reject old render, old company and wrong page and keep clear next actions', () => {
  const g = fixture(); g.ctx.ensureDaily(); g.show('home');
  assert.match(g.view.innerHTML, /合計20万/); assert.match(g.view.innerHTML, /日本時間/);
  const claim = g.button('dailyClaim', 'login'); claim.onclick(); claim.onclick(); assert.equal(g.ctx.D.money, 25); assert.equal(g.calls.writes.length, 1);
  assert.match(g.view.innerHTML, /受取 1 \/ 3/); assert.match(g.view.innerHTML, /受取済み/);
  g.ctx.dailyProgress('rest'); g.show('home'); const wrongPage = g.button('dailyClaim', 'rest'); g.ctx.tab = 'train'; wrongPage.onclick(); assert.equal(g.ctx.D.money, 25);
  g.show('home'); const oldCompany = g.button('dailyClaim', 'rest'); g.ctx.D = copy(g.ctx.D); oldCompany.onclick(); assert.equal(g.ctx.D.money, 25);
  g.show('home'); g.button('dailyGo', 'battle').onclick(); assert.deepEqual(g.calls.navigation, ['battle']); assert.deepEqual(g.calls.battleModes, ['cpu']);
  const rest = fixture(); rest.ctx.vTrain.ui = { pane: 'items', open: {} }; rest.show('home'); rest.button('dailyGo', 'train').onclick();
  assert.equal(rest.ctx.vTrain.ui.pane, 'training'); assert.deepEqual(rest.calls.navigation, ['train']);
});

test('recovery display escapes employee names and explains stock, symptom, effect and the free alternative', () => {
  const { ctx } = fixture(), c = ctx.D.roster[0]; c.name = '<img src=x onerror=alert(1)>'; c.inj = 0; ctx.D.recovery.care = 0;
  const html = ctx.recoveryEmployeeHTML(c);
  assert.doesNotMatch(html, /<img src=x/); assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/); assert.match(html, /回復の必要なし/); assert.match(html, /在庫なし/);
  assert.match(html, /「休養」は無料/); assert.match(html, /体調不良あり/); assert.match(html, /ケガなし/); assert.match(html, /購買・設備/);
  assert.match(ctx.recoveryShopHTML(), /所持 2 \/ 99個/); assert.match(ctx.recoveryShopHTML(), /1個購入 · 5万/);
  for (const markup of [html, ctx.recoveryShopHTML()]) {
    const sources = [...markup.matchAll(/<img\b[^>]*src="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(sources, ['img/recovery_aid.png', 'img/recovery_care.png']);
  }
});

test('home integration persists daily rollover and the compact panel has touch-friendly responsive controls', () => {
  const home = section('function vHome()', '/* ---------- 会社設立 ---------- */');
  assert.match(home, /const dailyChanged=ensureDaily\(\)/);
  assert.match(home, /if\(collectionScan\(\)\|\|dailyChanged(?:\|\|branchChanged)?\)saveD\(\)/);
  assert.match(home, /\$\{dailyHTML\(\)\}/); assert.match(home, /bindDaily\(\)/);
  const style = section('<style id="salary-daily-recovery">', '</style>');
  assert.match(style, /min-height:44px/); assert.match(style, /@media\(max-width:420px\)/); assert.match(style, /grid-template-columns:minmax\(0,1fr\)/);
});
