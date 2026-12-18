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

function employee(id, extra = {}) {
  const keys = ['pow', 'spd', 'sta', 'tec', 'ref', 'tgh'];
  return Object.assign({
    id, name: id, rar: 'N', sp: 'human', gen: 'm', seed: 1,
    age0: 30, yr: 0, bt: 0, tr: 0, item: 'fist', traits: [],
    fat: 0, inj: 0, sick: 0, w: 0, l: 0, dept: '営業部',
    cap: Object.fromEntries(keys.map(k => [k, 100])),
    st: Object.fromEntries(keys.map(k => [k, 50]))
  }, extra);
}

function engine() {
  const math = Object.create(Math);
  math.random = () => 0.5;
  const ctx = vm.createContext({ Math: math });
  vm.runInContext(section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;', ctx);
  return ctx;
}

// A small DOM adapter executes the actual modal callbacks, including stale clicks.
function documentFixture() {
  const doc = { modals: [], activeElement: null };
  function matches(node, selector) {
    selector = selector.trim();
    if (selector.startsWith('#')) return node.id === selector.slice(1);
    if (selector === '[data-heir]') return node.dataset.heir != null;
    if (selector === '[data-business-later]') return node.dataset.businessLater != null;
    if (selector === '[tabindex="0"]') return node.tabIndex === 0;
    if (selector === 'button:not([disabled])') return node.tagName === 'BUTTON' && !node.disabled;
    return false;
  }
  doc.createElement = () => {
    const element = {
      attrs: {}, nodes: [], buttons: [], className: '', listeners: {},
      setAttribute(k, v) { this.attrs[k] = v; },
      get isConnected() { return doc.modals.includes(this); },
      addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
      dispatchEvent(event) { for (const fn of this.listeners[event.type] || []) fn(event); },
      remove() {
        doc.modals = doc.modals.filter(m => m !== this);
        if (this.nodes.includes(doc.activeElement)) doc.activeElement = doc.body;
      },
      querySelectorAll(selector) { return this.nodes.filter(b => selector.split(',').some(s => matches(b, s))); },
      querySelector(selector) {
        return this.querySelectorAll(selector)[0] || null;
      },
      set innerHTML(value) {
        this.html = value;
        this.nodes = [...value.matchAll(/<(button|div)\b([^>]*)>/g)].filter(match => match[1] === 'button' || /tabindex="0"/.test(match[2])).map(match => {
          const attrs = match[2], id = /\bid="([^"]*)"/.exec(attrs), heir = /data-heir="([^"]*)"/.exec(attrs);
          const node = { tagName: match[1].toUpperCase(), id: id && id[1], dataset: heir ? { heir: heir[1] } : {}, disabled: /\bdisabled\b/.test(attrs), tabIndex: /tabindex="0"/.test(attrs) ? 0 : -1 };
          if (/\bdata-business-later\b/.test(attrs)) node.dataset.businessLater = '';
          Object.defineProperty(node, 'isConnected', { get: () => element.isConnected });
          node.focus = () => { if (node.isConnected) doc.activeElement = node; };
          return node;
        });
        this.buttons = this.nodes.filter(n => n.tagName === 'BUTTON');
      }
    };
    return element;
  };
  doc.body = { style: { overflow: '' }, appendChild: m => { doc.modals.push(m); }, isConnected: true };
  doc.querySelector = selector => {
    if (selector === '.modal') return doc.modals[0] || null;
    if (selector === '.modal[data-business]') return doc.modals.find(m => m.attrs['data-business']) || null;
    return doc.modals.map(m => m.querySelector(selector)).find(Boolean) || null;
  };
  return doc;
}

function appFixture(data = {}, storage = {}) {
  const ctx = engine(), doc = documentFixture(), writes = [], timers = [], calls = { locks: 0, missions: 0, records: [], sends: [], syncs: 0 };
  const D = Object.assign({
    money: 200, games: 0, score: 0, roster: [employee('local')], team: ['local'],
    items: {}, ob: [], cleared: {}, mega: {}, hist: [], cases: [],
    tot: { games: 0, w: 0, l: 0, streak: 0, best: 0 },
    per: { n: 1, games: 0, sales: 0, spend: 0, w: 0, l: 0 }
  }, copy(data));
  Object.assign(ctx, {
    D, document: doc, $: id => doc.querySelector('#' + id), storage, calls,
    sv: (key, value) => { storage[key] = copy(value); writes.push({ key, value: copy(value) }); },
    ld: (key, fallback) => storage[key] == null ? fallback : copy(storage[key]),
    setTimeout: (fn, delay) => { timers.push({ fn, delay }); return timers.length; },
    clearTimeout: id => { if (timers[id - 1]) timers[id - 1].cleared = true; },
    hist: text => D.hist.push(text), avatar: () => '', rarB: () => '', artImg: () => '', esc: x => String(x),
    coName: () => 'Test Company', render: () => {}, renderLobby: () => {}, vFight: () => {},
    toast: () => {}, sfx: () => {}, BGM: { play: () => {} }, evIs: () => false,
    syncBusinessReady: () => {},
    addOB: c => D.ob.push(copy(c)),
    lockPolicy: () => { calls.locks++; if (!D.per.policy) D.per.policy = 'balanced'; },
    facV: (_k, fallback) => fallback, applyMods: () => {}, rankIx: () => 0,
    PER_N: 10, BASE_SALES: 20, rollEvent: () => 'none', EVENTS: { none: { n: '平穏', d: '' } },
    newMissions: () => [], newCases: () => [], newGoal: () => null,
    misBattle: () => { calls.missions++; },
    payMul: () => 1, cpuReward: (_level, won) => won ? 15 : 5,
    FR: { id: 'local-friend', record: (...args) => calls.records.push(args) },
    showPromo: () => {}, promoQ: [], tab: 'battle', shownT: -1,
    go: next => { ctx.tab = next; },
    netSend: message => { calls.sends.push(copy(message)); return true; },
    netSync: () => { calls.syncs++; },
    friendChars: () => D.roster,
    B: null
  });
  const run = code => vm.runInContext(code, ctx);
  run(section('/* ---------- デイリー・回復アイテム ---------- */', '/* ---------- デイリー・回復アイテム 終わり ---------- */') +
    section('function employeeName(', 'function renameEmployee(') +
    section('let saveHold=0;', 'const selC=') +
    section('const byId=', '/* ロック：') +
    section('const RANKS=', 'const KABU=') +
    section('function spend(', 'function hist(') +
    section('const inhQ=', 'function trainingFocusHTML(') +
    section('function settle(', '/* ---------- 社員イベント'));
  return { ctx, run, D, doc, storage, writes, timers, calls };
}

function onlineFixture({ role = 'host', data = {}, storage = {} } = {}) {
  const f = appFixture(data, storage);
  f.ctx.window=f.ctx; f.run(fs.readFileSync(path.join(__dirname,"../shared/game-interaction.js"),"utf8"));
  f.run(section('let NET=null,S=null', 'function act2(') +
    section('function hostAct(', 'function netLine(') +
    section('function onlineEnd(', 'NET=createNet(') +
    section('function restoreOnlineState(', '{const hm='));
  f.run('NET={role:' + JSON.stringify(role) + ',me:' + JSON.stringify(role) + ',room:"ABCD",status:"ok",members:[{id:"host"},{id:"guest"}],send:netSend,sync:netSync};');
  f.state = (id = 'match-1', winner = 0) => ({
    matchId: id, room: 'ABCD', ids: ['host', 'guest'],
    bt: Object.assign(f.ctx.SF.newBattle([employee('local')], [employee('local')]), { t: 20, end: winner == null ? null : { w: winner } }),
    picked: [null, null], fids: ['friend-host', 'friend-guest'], supportsReady: [true, true], ready: {}
  });
  f.setState = state => { f.ctx.incoming = copy(state); f.run('S=incoming;'); };
  f.receive = state => { f.ctx.incoming = copy(state); f.run('receiveOnline({S:incoming,L:null});'); };
  return f;
}

test('equal HP ratios time out both fighters, including identical ratios with different maximum HP', () => {
  const { SF } = engine(), bt = SF.newBattle([employee('a')], [employee('b')]);
  Object.assign(bt.teams[0][0], { hp: 50, hpMax: 100 });
  Object.assign(bt.teams[1][0], { hp: 75, hpMax: 150 });
  bt.ex = 19;
  SF.resolve(bt, 'G', 'G');
  assert.equal(bt.end.w, -1);
  assert.equal(bt.teams[0][0].hp, 0);
  assert.equal(bt.teams[1][0].hp, 0);
  assert.equal(bt.cur.filter(e => e.k === 'ko').length, 2);
});

test('a tied timeout substitutes both benches and the final tied pair produces a draw', () => {
  const { SF } = engine(), bt = SF.newBattle(['a', 'b', 'c'].map(id => employee(id)), ['x', 'y', 'z'].map(id => employee(id)));
  for (let round = 0; round < 3; round++) {
    bt.ex = 19;
    SF.resolve(bt, 'G', 'G');
    assert.equal(bt.ex, 0);
    if (round < 2) {
      assert.equal(bt.end, null);
      assert.deepEqual(Array.from(bt.act), [round + 1, round + 1]);
    }
  }
  assert.equal(bt.end.w, -1);
  assert.ok(bt.teams.flat().every(c => c.hp === 0));
});

test('unequal timeout uses HP percentage rather than remaining raw HP', () => {
  const { SF } = engine(), bt = SF.newBattle([employee('a')], [employee('b')]);
  Object.assign(bt.teams[0][0], { hp: 60, hpMax: 100 });
  Object.assign(bt.teams[1][0], { hp: 70, hpMax: 200 });
  bt.ex = 19;
  SF.resolve(bt, 'G', 'G');
  assert.equal(bt.end.w, 0);
});

test('free rest cures sickness even when every employee is sick and training is exhausted', () => {
  const { SF } = engine(), team = ['a', 'b', 'c'].map(id => employee(id, { sick: 2, fat: 80, inj: 2, tr: 30 }));
  for (const c of team) {
    SF.train(c, 'rest');
    assert.deepEqual([c.sick, c.fat, c.inj, c.tr], [1, 25, 1, 30]);
    SF.train(c, 'rest');
    SF.train(c, 'rest');
    assert.deepEqual([c.sick, c.fat, c.inj, c.tr], [0, 0, 0, 30]);
  }
  assert.equal(SF.MENU.rest.cost, 0);
});

test('a draw records participation and recovery without losses, streak changes or promotion', () => {
  const local = employee('local', { w: 2, l: 4, sick: 2, fat: 30 });
  const reserve = employee('reserve', { sick: 2, fat: 10 });
  const f = appFixture({ roster: [local, reserve], tot: { games: 8, w: 6, l: 2, streak: 4, best: 5 } });
  f.run('settle(["local"],null);');
  assert.deepEqual([f.D.games, f.D.tot.games, f.D.tot.w, f.D.tot.l, f.D.tot.d, f.D.tot.streak, f.D.tot.best], [1, 9, 6, 2, 1, 4, 5]);
  const [a, b] = f.D.roster;
  assert.deepEqual([a.w, a.l, a.d, a.bt, a.fat, a.sick], [2, 4, 1, 1, 38, 1]);
  assert.deepEqual([b.fat, b.sick], [10, 1]);
  assert.equal(f.ctx.promoQ.length, 0);
});

test('CPU draws use defeat pay while preserving draw accounting and single settlement', () => {
  const f = appFixture();
  f.ctx.B = { cpu: 0, ids: ['local'], bt: { t: 20, end: { w: -1 }, log: [], teams: [[], []] } };
  f.run('finishCPU();finishCPU();');
  assert.equal(f.D.money, 205);
  assert.deepEqual([f.D.per.games, f.D.per.w, f.D.per.l, f.D.tot.d], [1, 0, 0, 1]);
  assert.equal(f.D.roster[0].l, 0);
  assert.equal(f.calls.missions, 1);
});

test('a CPU daily mission is saved with a settled loss and its reward cannot be claimed again after reload', () => {
  const f = appFixture({ co: { body: '日課検証' } });
  f.ctx.S = null;
  f.run(section('function careerReady()', 'function choosePolicy('));
  f.ctx.B = { cpu: 0, ids: ['local'], bt: { t: 20, end: { w: 1 }, log: [], teams: [[], []] } };
  f.run('finishCPU();');
  assert.equal(f.D.money, 205, 'Finishing a match records the mission but does not automatically pay its reward');
  assert.equal(f.D.daily.done.cpu, true); assert.equal(f.D.daily.claimed.cpu, false);
  const result = f.storage['salary-save'];
  assert.equal(result.daily.done.cpu, true); assert.equal(result.games, 1); assert.equal(result.money, 205);
  const writes = f.writes.length;
  f.run('finishCPU();');
  assert.equal(f.writes.length, writes); assert.equal(f.D.games, 1); assert.equal(f.D.money, 205);
  assert.equal(f.run('claimDaily("cpu")'), true);
  assert.equal(f.D.money, 215); assert.equal(f.D.per.bonus, 10);
  const paid = f.storage['salary-save'];
  assert.equal(paid.daily.claimed.cpu, true); assert.equal(paid.money, 215); assert.equal(paid.per.bonus, 10);
  assert.equal(f.writes.length, writes + 1, 'The claimed flag and reward share one save');
  const restored = appFixture(paid); restored.ctx.S = null;
  restored.run(section('function careerReady()', 'function choosePolicy('));
  assert.equal(restored.run('claimDaily("cpu")'), false);
  assert.equal(restored.D.money, 215); assert.equal(restored.D.games, 1); assert.equal(restored.writes.length, 0);
});

test('legacy retirement saves are restored without choosing, paying or duplicating modals', () => {
  const f = appFixture({ roster: [employee('old', { age0: 65 }), employee('heir')] });
  assert.equal(f.run('pendingBusiness()'), true);
  assert.deepEqual(Array.from(f.D.pendingRetire), ['old']);
  f.run('resumeBusiness();resumeBusiness();');
  assert.equal(f.doc.modals.length, 1);
  assert.equal(f.doc.modals[0].attrs['data-business'], 'retire');
  assert.equal(f.D.money, 200);
  assert.equal(f.D.roster.length, 2);
});

test('closing, retirement and inheritance each survive reload, and stale confirmations cannot run twice', () => {
  const report = { n: 1, games: 10, w: 5, l: 5, sales: 90, spend: 10, base: 20, bal: 80, bm: 1, total: 44, profit: 124, ret: ['old'], soon: [] };
  let f = appFixture({ lastKessan: report, roster: [employee('old', { age0: 65, w: 8, item: 'pen' }), employee('heir')], team: ['old', 'heir'] });
  f.run('resumeBusiness();resumeBusiness();');
  assert.equal(f.doc.modals.length, 1);
  assert.equal(f.doc.modals[0].attrs['data-business'], 'closing');
  const confirm = f.doc.querySelector('#kok').onclick;
  confirm(); confirm();
  assert.equal(f.D.lastKessan, null);
  assert.equal(f.doc.modals[0].attrs['data-business'], 'retire');
  f = appFixture(f.storage['salary-save']);
  f.run('resumeBusiness();');
  const retire = f.doc.querySelector('#rq').onclick;
  retire(); retire();
  assert.equal(f.D.roster.length, 1);
  assert.equal(f.D.ob.length, 1);
  assert.equal(f.D.items.pen, 1);
  assert.equal(f.D.pendingRetire.length, 0);
  assert.equal(f.D.pendingInheritance.length, 1);
  const retiredMoney = f.D.money;
  f = appFixture(f.storage['salary-save']);
  f.run('resumeBusiness();resumeBusiness();');
  assert.equal(f.doc.modals.length, 1);
  assert.equal(f.doc.modals[0].attrs['data-business'], 'inherit');
  const inherit = f.doc.modals[0].querySelector('[data-heir]').onclick;
  inherit();
  const once = JSON.stringify(f.D);
  inherit();
  assert.equal(JSON.stringify(f.D), once);
  assert.equal(f.D.roster[0].w, 4);
  assert.equal(f.D.roster[0].st.pow, 65);
  assert.equal(f.D.roster[0].cap.pow, 103);
  assert.equal(f.D.money, retiredMoney);
  assert.equal(f.D.pendingInheritance.length, 0);
  assert.equal(f.run('pendingBusiness()'), false);
  const reloaded = appFixture(f.storage['salary-save']);
  reloaded.run('resumeBusiness();');
  assert.equal(reloaded.doc.modals.length, 0);
});

test('rehiring is charged once, persists its retirement extension and leaves next-period policy available', () => {
  const f = appFixture({ roster: [employee('old', { age0: 65 })] });
  f.run('resumeBusiness();');
  const rehire = f.doc.querySelector('#rh').onclick;
  rehire(); rehire();
  assert.deepEqual([f.D.money, f.D.per.spend, f.D.per.hrSpend], [170, 30, 30]);
  assert.equal(f.calls.locks, 0);
  assert.equal(f.D.roster[0].rehire, 1);
  assert.equal(f.D.roster[0].retAge, 66);
  const reloaded = appFixture(f.storage['salary-save']);
  assert.equal(reloaded.run('pendingBusiness()'), false);
});

test('inheritance skips remain explicit and pending business waits for another modal to close', () => {
  const f = appFixture({ pendingInheritance: [{ from: employee('gone'), kind: 'manual', head: '退職' }] });
  const other = f.doc.createElement('div');
  other.className = 'modal'; f.doc.body.appendChild(other);
  f.run('resumeBusiness();');
  assert.equal(f.doc.modals.length, 1);
  assert.equal(f.D.pendingInheritance.length, 1);
  other.remove(); f.timers.at(-1).fn();
  assert.equal(f.doc.modals[0].attrs['data-business'], 'inherit');
  const skip = f.doc.querySelector('#noHeir').onclick;
  skip(); skip();
  assert.equal(f.D.pendingInheritance.length, 0);
  assert.equal(f.D.roster[0].cap.pow, 100);
  assert.equal(f.storage['salary-save'].pendingInheritance.length, 0);
});

test('online results pay each device once after reconnect and restore the existing reward summary', () => {
  for (const role of ['host', 'guest']) {
    let f = onlineFixture({ role });
    const state = f.state('first-match', 0);
    f.receive(state); f.receive(state);
    const expectedPay = role === 'host' ? 30 : 8;
    assert.equal(f.D.money, 200 + expectedPay);
    assert.equal(f.D.games, 1);
    assert.equal(f.run('onReward'), expectedPay);
    assert.equal(f.D.onlineSettlements.length, 1);
    assert.equal(f.calls.records.length, 1);
    assert.ok(f.writes.filter(w => w.key === 'salary-save' && w.value.games > 0).every(w => w.value.onlineSettlements.length === 1), 'Financial changes and settlement marker are saved together');
    if (role === 'host') f.run('saveHost();');
    const storage = copy(f.storage);
    f = onlineFixture({ role, data: storage['salary-save'], storage });
    f.run('restoreOnlineState();');
    assert.equal(f.D.money, 200 + expectedPay);
    assert.equal(f.D.games, 1);
    assert.equal(f.run('onReward'), expectedPay);
    assert.equal(f.calls.records.length, 0);
  }
});

test('same opponents and same turn count in distinct matches settle normally for both devices', () => {
  for (const role of ['host', 'guest']) {
    const f = onlineFixture({ role });
    f.receive(f.state('match-one', -1));
    f.receive(f.state('match-two', -1));
    assert.equal(f.D.money, 216);
    assert.deepEqual([f.D.games, f.D.tot.d, f.D.tot.w, f.D.tot.l], [2, 2, 0, 0]);
    assert.equal(f.D.onlineSettlements.length, 2);
    assert.equal(f.run('onReward'), 8);
    assert.deepEqual(f.calls.records.map(r => r[2]), ['d', 'd']);
  }
});

test('online draw closing is saved with its report, retirement queue and settlement ID in one save', () => {
  const f = onlineFixture({ data: { roster: [employee('local', { age0: 64 })], per: { n: 1, games: 9, sales: 90, spend: 0, w: 4, l: 5 } } });
  f.receive(f.state('closing-match', -1));
  const saved = f.storage['salary-save'];
  assert.equal(saved.lastKessan.games, 10);
  assert.deepEqual([saved.lastKessan.w, saved.lastKessan.l], [4, 5]);
  assert.deepEqual(saved.pendingRetire, ['local']);
  assert.equal(saved.onlineSettlements[0].key, 'closing-match');
  assert.equal(saved.per.games, 0);
  assert.equal(f.run('pendingBusiness()'), true);
});

test('online history is bounded while its most recent result remains idempotent', () => {
  const ledger = Array.from({ length: 50 }, (_, i) => ({ key: 'old-' + i, pay: 8, promo: [] }));
  const f = onlineFixture({ data: { onlineSettlements: ledger } });
  f.receive(f.state('latest', 0)); f.receive(f.state('latest', 0));
  assert.equal(f.D.onlineSettlements.length, 50);
  assert.equal(f.D.onlineSettlements[0].key, 'old-1');
  assert.equal(f.D.onlineSettlements.at(-1).key, 'latest');
  assert.equal(f.D.money, 230);
});

test('new match IDs remain unique even with a fixed clock and random source', () => {
  const f = onlineFixture();
  f.ctx.Date = { now: () => 123456 };
  const ids = f.run('Array.from({length:20},newMatchId);');
  assert.equal(new Set(ids).size, 20);
});

test('legacy finished host state is migrated without recrediting old rewards', () => {
  let f = onlineFixture();
  const state = f.state(); delete state.matchId;
  f.storage['salary-online'] = state;
  f.run('restoreOnlineState();');
  assert.equal(f.D.money, 200);
  assert.equal(f.D.games, 0);
  assert.match(f.run('onPromo[0]'), /再加算していません/);
  const storage = copy(f.storage);
  f = onlineFixture({ data: storage['salary-save'], storage });
  f.run('restoreOnlineState();');
  assert.equal(f.D.onlineSettlements.length, 1);
  assert.equal(f.D.money, 200);
});

test('active host and guest matches restore with their own pending choice and no premature settlement', () => {
  for (const role of ['host', 'guest']) {
    const f = onlineFixture({ role }), state = f.state('active', null);
    state.picked = role === 'host' ? ['A', 'T'] : ['?', 'T'];
    f.storage[role === 'host' ? 'salary-online' : 'salary-guest'] = role === 'host' ? state : { room: 'ABCD', state };
    f.run('restoreOnlineState();');
    assert.equal(f.run('S.matchId'), 'active');
    assert.equal(f.run('S.picked[myI()]'), role === 'host' ? 'A' : 'T');
    assert.equal(f.D.games, 0);
    assert.equal(f.D.money, 200);
    if (role === 'host') assert.ok(f.timers.some(t => t.delay === 500));
  }
  const f = onlineFixture({ role: 'guest' });
  f.storage['salary-guest'] = { room: 'WXYZ', state: f.state('wrong-room', null) };
  f.run('restoreOnlineState();');
  assert.equal(f.run('S'), null);
  const host = onlineFixture();
  host.storage['salary-online'] = Object.assign(host.state('wrong-room', null), { room: 'WXYZ' });
  host.run('restoreOnlineState();');
  assert.equal(host.run('S'), null);
});

test('legacy active matches gain a persistent ID and legacy replay fingerprints ignore private selections', () => {
  const f = onlineFixture(), state = f.state('unused', null); delete state.matchId;
  f.storage['salary-online'] = state;
  f.run('restoreOnlineState();');
  assert.equal(typeof f.storage['salary-online'].matchId, 'string');
  const ended = f.state('unused', 0); delete ended.matchId;
  f.setState(ended);
  const key = f.run('settlementKey(S)');
  f.run('S.picked=["A","T"];');
  assert.equal(f.run('settlementKey(S)'), key);
  f.run('S.bt.log.push({t:20,k:["G","X"],ev:[]});');
  assert.notEqual(f.run('settlementKey(S)'), key);
});

test('pending choices cannot leak through opponent views or affect a log-only battle review', () => {
  const f = onlineFixture(), state = f.state('active', null);
  state.picked = ['A', 'T']; state.dl = Date.now() + 5000;
  f.setState(state);
  const hostView = f.run('view(S,"host")'), guestView = f.run('view(S,"guest")');
  assert.deepEqual(Array.from(hostView.picked), ['A', '?']);
  assert.deepEqual(Array.from(guestView.picked), ['?', 'T']);
  assert.equal('dl' in guestView, false);
  assert.deepEqual(Array.from(f.run('S.picked')), ['A', 'T']);
  const review = JSON.stringify(f.ctx.SF.battleReview(hostView.bt, 0));
  f.run('S.picked[1]="G";');
  assert.equal(JSON.stringify(f.ctx.SF.battleReview(f.run('view(S,"host").bt'), 0)), review);
});

test('online starts wait for local and remote pending business without consuming a policy choice', () => {
  const f = onlineFixture();
  f.run('LT.guest=[snap(D.roster[0])];LP.guest=true;LR.guest=false;');
  f.run('startOnline();');
  assert.equal(f.run('S'), null);
  assert.equal(f.calls.locks, 0);
  f.D.pendingInheritance.push({ from: employee('gone'), kind: 'manual', head: '退職' });
  f.run('LR.guest=true;startOnline();');
  assert.equal(f.run('S'), null);
  assert.equal(f.calls.locks, 0);
  f.doc.querySelector('#noHeir').onclick();
  f.run('startOnline();');
  assert.equal(typeof f.run('S.matchId'), 'string');
  assert.equal(f.calls.locks, 1);
  assert.equal(f.run('S.supportsReady[1]'), true);
});

test('readiness synchronizes only on a meaningful change and permits rematch after explicit completion', () => {
  const host = onlineFixture(), guest = onlineFixture({ role: 'guest' });
  const state = host.state('finished', 0);
  host.setState(state); host.run('onlineEnd();');
  guest.receive(state);
  const ready = guest.calls.sends.at(-1);
  assert.deepEqual(ready, { a: 'ready', ready: true, protocol: 5 });
  guest.receive(state); guest.run('syncBusinessReady();');
  assert.equal(guest.calls.sends.length, 1, 'A state echo does not create a ready/sync loop');
  host.ctx.message = ready; host.run('hostAct("guest",message);');
  assert.equal(host.run('LR.guest'), true);
  assert.equal(host.run('S.ready.guest'), true);
  guest.D.pendingInheritance.push({ from: employee('old'), kind: 'manual', head: '退職' });
  guest.run('syncBusinessReady();');
  assert.equal(guest.calls.sends.at(-1).ready, false);
  guest.run('resumeBusiness();'); guest.doc.querySelector('#noHeir').onclick();
  assert.equal(guest.calls.sends.at(-1).ready, true);
});

test('online snapshots preserve supported tactics and focus while migrating unknown selections safely', () => {
  const f = onlineFixture();
  f.ctx.character = employee('local', { tactic: 'guard', focus: 'endurance' });
  let transferred = f.run('clean(snap(character))');
  assert.deepEqual([transferred.tactic, transferred.focus], ['guard', 'endurance']);
  f.ctx.character.tactic = 'unknown'; f.ctx.character.focus = 'unknown';
  transferred = f.run('clean(snap(character))');
  assert.deepEqual([transferred.tactic, transferred.focus], ['balanced', 'balanced']);
});

function report(extra = {}) {
  return Object.assign({ n: 1, games: 10, w: 5, l: 5, sales: 90, spend: 10, base: 20, bal: 80, bm: 1, total: 44, profit: 124, ret: [], soon: [] }, extra);
}

function key(modal, name, shiftKey = false) {
  const event = { type: 'keydown', key: name, shiftKey, prevented: false, stopped: false,
    preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; } };
  modal.dispatchEvent(event);
  return event;
}

test('postponing a closing keeps the report and retirement choices saved without changing the budget', () => {
  const f = appFixture({ lastKessan: report({ ret: ['old'] }), roster: [employee('old', { age0: 65 }), employee('heir')] });
  f.run('resumeBusiness();');
  const modal = f.doc.modals[0], confirm = modal.querySelector('#kok').onclick;
  const before = copy(f.D);
  assert.equal(f.doc.body.style.overflow, 'hidden');
  assert.equal(f.doc.activeElement, modal.querySelector('[data-business-later]'));
  modal.querySelector('[data-business-later]').onclick();
  assert.equal(f.doc.modals.length, 0);
  assert.equal(f.doc.body.style.overflow, '');
  assert.equal(f.ctx.tab, 'home');
  assert.equal(f.run('pendingBusiness()'), true);
  assert.equal(f.D.businessDeferred, true);
  const saved = copy(f.storage['salary-save']);
  delete saved.businessDeferred;
  assert.deepEqual(saved, before, 'Postponing changes only the saved defer flag');
  confirm();
  assert.ok(f.D.lastKessan, 'The detached confirmation cannot silently consume the report');
  assert.deepEqual(Array.from(f.D.pendingRetire), ['old']);
});

test('deferred business survives reload and automatic callbacks wait for explicit resumption', () => {
  let f = appFixture({ lastKessan: report(), roster: [employee('local')] });
  f.run('resumeBusiness();');
  f.doc.modals[0].querySelector('[data-business-later]').onclick();
  f.run('showKessan();resumeBusiness(false);retireFlow();showInherit();');
  assert.equal(f.doc.modals.length, 0, 'A delayed closing callback cannot reopen a postponed report');
  const saved = copy(f.storage['salary-save']);
  f = appFixture(saved);
  f.run('resumeBusiness(false);showKessan();');
  assert.equal(f.doc.modals.length, 0);
  f.run('resumeBusiness();resumeBusiness();');
  assert.equal(f.doc.modals.length, 1);
  assert.equal(f.D.businessDeferred, false);
  assert.equal(f.storage['salary-save'].businessDeferred, false);
  f.doc.querySelector('#kok').onclick();
  assert.equal(f.run('pendingBusiness()'), false);
  assert.equal(f.doc.modals.length, 0);
  assert.equal(f.D.money, saved.money, 'Reading the already paid report does not pay it again');
});

test('Escape postpones retirement without choosing or paying and detached choices cannot later apply', () => {
  let f = appFixture({ roster: [employee('old', { age0: 65 }), employee('heir')] });
  f.run('resumeBusiness();');
  const modal = f.doc.modals[0], rehire = modal.querySelector('#rh').onclick, retire = modal.querySelector('#rq').onclick;
  const event = key(modal, 'Escape');
  assert.equal(event.prevented, true);
  assert.equal(event.stopped, true);
  assert.equal(f.doc.modals.length, 0);
  assert.equal(f.D.money, 200);
  assert.equal(f.D.roster.length, 2);
  assert.equal(f.D.roster[0].rehire, undefined);
  rehire(); retire();
  assert.equal(f.D.money, 200);
  assert.equal(f.D.roster.length, 2);
  assert.deepEqual(Array.from(f.D.pendingRetire), ['old']);
  f = appFixture(f.storage['salary-save']);
  f.run('resumeBusiness(false);');
  assert.equal(f.doc.modals.length, 0);
  f.run('resumeBusiness();');
  const resumed = f.doc.querySelector('#rh').onclick;
  resumed(); resumed();
  assert.equal(f.D.money, 170);
  assert.equal(f.D.roster[0].rehire, 1);
  assert.equal(f.run('pendingBusiness()'), false);
});

test('postponed inheritance retains its donor and gains until an explicit selection after reload', () => {
  let f = appFixture({ pendingInheritance: [{ from: employee('gone', { w: 8 }), kind: 'retire', head: '定年退職' }] });
  f.run('resumeBusiness();');
  const modal = f.doc.modals[0], oldHeir = modal.querySelector('[data-heir]').onclick, oldSkip = modal.querySelector('#noHeir').onclick;
  const before = copy(f.D.roster[0]);
  key(modal, 'Escape');
  oldHeir(); oldSkip();
  assert.deepEqual(copy(f.D.roster[0]), before);
  assert.equal(f.D.pendingInheritance.length, 1);
  f = appFixture(f.storage['salary-save']);
  f.run('resumeBusiness(false);');
  assert.equal(f.doc.modals.length, 0);
  f.run('resumeBusiness();');
  f.doc.modals[0].querySelector('[data-heir]').onclick();
  assert.equal(f.D.pendingInheritance.length, 0);
  assert.equal(f.D.roster[0].w, 4);
  assert.equal(f.D.roster[0].st.pow, 65);
  assert.equal(f.D.roster[0].cap.pow, 103);
  assert.equal(f.D.money, 200);
});

test('business dialogs ignore backdrop clicks and keep keyboard focus on usable controls', () => {
  const f = appFixture({ money: 0, roster: [employee('old', { age0: 65 }), employee('heir')] });
  f.run('resumeBusiness();');
  const modal = f.doc.modals[0], first = modal.querySelector('[data-business-later]'), last = modal.querySelector('#rq');
  const before = JSON.stringify(f.D);
  modal.dispatchEvent({ type: 'click', target: modal });
  assert.equal(modal.isConnected, true);
  assert.equal(JSON.stringify(f.D), before);
  assert.equal(modal.querySelector('#rh').disabled, true);
  assert.equal(modal.querySelectorAll('button:not([disabled]),[tabindex="0"]').includes(modal.querySelector('#rh')), false);
  assert.ok(modal.querySelector('[tabindex="0"]'), 'The independently scrolling content is keyboard reachable');
  assert.equal(f.doc.activeElement, first);
  assert.equal(key(modal, 'Tab', true).prevented, true);
  assert.equal(f.doc.activeElement, last);
  assert.equal(key(modal, 'Tab').prevented, true);
  assert.equal(f.doc.activeElement, first);
  assert.equal(key(modal, 'Tab').prevented, false, 'Ordinary navigation into the content uses native focus order');
  assert.equal(JSON.stringify(f.D), before, 'Keyboard navigation never makes a financial choice');
});

test('consecutive business dialogs keep background scrolling locked and release it on completion', () => {
  const f = appFixture({ lastKessan: report({ ret: ['old'] }), roster: [employee('old', { age0: 65 }), employee('heir')] });
  f.doc.body.style.overflow = 'auto';
  f.run('resumeBusiness();');
  const oldLater = f.doc.modals[0].querySelector('[data-business-later]').onclick;
  f.doc.querySelector('#kok').onclick();
  assert.equal(f.doc.modals[0].attrs['data-business'], 'retire');
  assert.equal(f.doc.body.style.overflow, 'hidden');
  oldLater();
  assert.notEqual(f.D.businessDeferred, true, 'A detached later button cannot defer the new dialog');
  f.doc.querySelector('#rq').onclick();
  assert.equal(f.doc.modals[0].attrs['data-business'], 'inherit');
  assert.equal(f.doc.body.style.overflow, 'hidden');
  f.doc.querySelector('#noHeir').onclick();
  assert.equal(f.doc.modals.length, 0);
  assert.equal(f.doc.body.style.overflow, 'auto');
  assert.equal(f.run('pendingBusiness()'), false);
});
