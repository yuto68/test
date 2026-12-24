'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
const copy = value => value == null ? value : JSON.parse(JSON.stringify(value));
function section(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, 'Source section exists: ' + start);
  return source.slice(a, b);
}
async function flush() { for (let i = 0; i < 24; i++) await Promise.resolve(); }

function clock() {
  let now = 100000, serial = 0;
  const jobs = new Map();
  return {
    now: () => now,
    timeout(fn, delay) { const id = ++serial; jobs.set(id, { fn, at: now + delay }); return id; },
    interval(fn, delay) { const id = ++serial; jobs.set(id, { fn, at: now + delay, delay }); return id; },
    clear(id) { jobs.delete(id); },
    async advance(delay) {
      const end = now + delay;
      for (let guard = 0; guard < 1000; guard++) {
        const due = [...jobs].filter(([, job]) => job.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) { now = end; await flush(); return; }
        const [id, job] = due; now = job.at;
        if (job.delay) job.at += job.delay; else jobs.delete(id);
        job.fn(); await flush();
      }
      throw new Error('Timer loop did not settle');
    }
  };
}

// Only the byte transport and clock are simulated. Room, identity, handshake,
// lobby, readiness, restore and start behavior come from the shipped source.
function transport() {
  const peers = new Map(), created = [];
  let serial = 0;
  class Connection extends EventEmitter {
    constructor() {
      super(); this.open = false; this.sent = [];
      this.peerConnection = Object.assign(new EventEmitter(), { iceConnectionState: 'new', iceGatheringState: 'new', connectionState: 'new' });
      this.peerConnection.addEventListener = this.peerConnection.on.bind(this.peerConnection);
    }
    send(message) {
      if (!this.open) throw new Error('Connection is not open');
      this.sent.push(copy(message));
      queueMicrotask(() => { if (this.other.open) this.other.emit('data', copy(message)); });
    }
    close() {
      if (!this.open) return;
      this.open = false; this.emit('close');
      if (this.other && this.other.open) { this.other.open = false; this.other.emit('close'); }
    }
  }
  class Peer extends EventEmitter {
    constructor(id, options) {
      super();
      if (typeof id !== 'string') { options = id; id = 'anonymous-' + ++serial; }
      Object.assign(this, { id, options, open: false, destroyed: false, disconnected: false, connections: [] });
      created.push(this);
      queueMicrotask(() => {
        if (this.destroyed) return;
        if (peers.has(id)) { this.destroyed = true; this.emit('error', { type: 'unavailable-id' }); return; }
        peers.set(id, this); this.open = true; this.emit('open', id);
      });
    }
    connect(id) {
      const outgoing = new Connection(); this.connections.push(outgoing);
      queueMicrotask(() => {
        const remote = peers.get(id);
        if (!remote) { this.emit('error', { type: 'peer-unavailable' }); return; }
        const incoming = new Connection(); remote.connections.push(incoming);
        outgoing.other = incoming; incoming.other = outgoing;
        remote.emit('connection', incoming);
        incoming.open = outgoing.open = true;
        incoming.emit('open'); outgoing.emit('open');
      });
      return outgoing;
    }
    reconnect() { if (this.destroyed) throw new Error('Peer has been destroyed'); this.disconnected = false; this.open = true; this.emit('open', this.id); }
    destroy() {
      if (this.destroyed) return;
      // PeerJS 1.5.4 emits disconnected before it sets destroyed=true.
      this.disconnected = true; this.open = false; this.emit('disconnected');
      this.destroyed = true; this.open = false;
      if (peers.get(this.id) === this) peers.delete(this.id);
      this.connections.forEach(c => c.close());
      this.emit('close');
    }
  }
  return { Peer, peers, created };
}

function employee(id) {
  const keys = ['pow', 'spd', 'sta', 'tec', 'ref', 'tgh'];
  return { id, name: id, rar: 'N', sp: 'human', gen: 'm', seed: 1, age0: 25,
    yr: 0, bt: 0, tr: 0, w: 0, l: 0, fat: 0, inj: 0, sick: 0, traits: [],
    item: 'fist', dept: '営業部', st: Object.fromEntries(keys.map(k => [k, 40])),
    cap: Object.fromEntries(keys.map(k => [k, 100])) };
}
function client(id, network, timer, { saved = {}, hash = '' } = {}) {
  const values = new Map(Object.entries({ 'net-id': id, ...copy(saved) }).map(([k, v]) => [k, JSON.stringify(v)]));
  const calls = { toasts: [], locks: 0, endings: 0, resumed: 0 }, events = {};
  const doc = { visibilityState: 'visible', addEventListener() {}, querySelector: () => null,
    createElement: () => ({ setAttribute() {}, remove() {} }), body: { appendChild() {} }, head: { appendChild() {} }, documentElement: { classList: { add() {}, remove() {} } } };
  const localStorage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  const math = Object.create(Math); let seed = id.length + id.charCodeAt(0);
  math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  class DateWithClock extends Date { static now() { return timer.now(); } }
  const ctx = vm.createContext({ Math: math, Date: DateWithClock, Peer: network.Peer, RTCPeerConnection: function () {},
    URLSearchParams, localStorage, document: doc, navigator: {},
    location: { origin: 'https://example.test', pathname: '/salary.html', protocol: 'https:', search: '', hash },
    history: { replaceState() {} }, addEventListener: (type, fn) => { events[type] = fn; }, setTimeout: timer.timeout, clearTimeout: timer.clear,
    setInterval: timer.interval, clearInterval: timer.clear });
  ctx.window = ctx;
  const run = code => vm.runInContext(code, ctx);
  run(fs.readFileSync(path.join(__dirname,"../shared/game-interaction.js"),"utf8"));
  run(section('function createNet(o){', '/* lobby panel shared') + section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;');
  const D = { roster: [employee(id + '-1'), employee(id + '-2'), employee(id + '-3')], per: { n: 1 }, onlineSettlements: [], score: 0, myName: id };
  Object.assign(ctx, { D, calls, pending: false, tab: 'battle', shownT: -1, B: null,
    FR: { id: id.toUpperCase().padEnd(6, 'A').slice(0, 6), name: () => id, close() {}, waitFor: async fn => fn() },
    sv: (key, value) => values.set(key, JSON.stringify(value)),
    ld: (key, fallback) => values.has(key) ? JSON.parse(values.get(key)) : fallback,
    pendingBusiness: () => ctx.pending, resumeBusiness: () => calls.resumed++,
    friendChars: () => D.roster, lockPolicy: () => calls.locks++, saveD() {},
    render() {}, renderLobby() {}, vFight() {}, netUI: { render() {} }, $: () => null,
    toast: text => calls.toasts.push(text), sfx() {}, coName: () => id,
    rankOf: () => '会社', RANKS: [[0, '会社']],
    go: tab => { ctx.tab = tab; }, onlineEnd: () => calls.endings++ });
  run(section('function employeeName(', 'function renameEmployee(') +
      section('let NET=null,S=null', 'function act2(') +
      section('function hostAct(', 'function netLine(') +
      section('function receiveOnline(m)', 'NET=createNet(') +
      section('NET=createNet({', 'const netUI=') +
      section('function frJoin(', 'createFriends({game:') +
      section('function restoreOnlineState(', '{const hm=') +
      section('let lastSent="";', '\nsaveD();\nif(!D.co') +
      '\nglobalThis.getNet=()=>NET;globalThis.getMatch=()=>S;globalThis.getPendingCode=()=>pendingCode;');
  return { ctx, run, D, calls, values, events, net: ctx.getNet(), get state() { return ctx.getMatch(); },
    entry: () => run(section('{const hm=', 'setInterval(()=>{const el=$("tmr")')),
    makeState(ended = true, room = 'OLD1') {
      return { room, matchId: 'old-match', ids: [id, 'previous'],
        bt: Object.assign(ctx.SF.newBattle(D.roster, [employee('previous')]), { end: ended ? { w: 0 } : null }),
        picked: [null, null], fids: [], supportsReady: [true, true], ready: {} };
    } };
}
async function pair() {
  const network = transport(), timer = clock();
  const host = client('host', network, timer), guest = client('guest', network, timer);
  host.net.host('Host'); await flush();
  guest.net.join(host.net.room, 'Guest'); await flush();
  await timer.advance(2000);
  return { network, timer, host, guest };
}

test('two independent clients exchange the actual lobby/team handshake and start the same match', async () => {
  const { host, guest } = await pair();
  assert.equal(host.net.members.length, 2); assert.equal(guest.net.status, 'ok');
  host.run('startOnline();'); await flush();
  assert.ok(host.state && guest.state);
  assert.equal(host.state.matchId, guest.state.matchId);
  assert.deepEqual(Array.from(host.state.ids), ['host', 'guest']);
  assert.equal(guest.state.bt.teams[1].length, 3);
});

test('a disconnected member cannot be used to start a new match from cached team data', async () => {
  const { host, guest } = await pair();
  guest.net.peer.destroy(); await flush();
  assert.equal(host.net.members[1].on, false);
  host.run('startOnline();');
  assert.equal(host.state, null);
  assert.equal(host.calls.locks, 0);
  assert.ok(host.calls.toasts.some(text => /接続|通信/.test(text)));
});

test('a completed result permits the departing guest to leave and a new guest to join the lobby', async () => {
  const { host, guest, timer, network } = await pair();
  host.ctx.old = host.makeState(); host.ctx.old.room = host.net.room;
  host.ctx.old.ids = ['host', 'guest']; host.run('S=old;');
  guest.net.leave(); await flush();
  assert.equal(host.net.members.length, 1);
  const next = client('next', network, timer);
  next.net.join(host.net.room, 'Next'); await flush(); await timer.advance(2000);
  assert.equal(next.net.status, 'ok');
  assert.deepEqual(Array.from(host.net.members, m => m.id), ['host', 'next']);
  assert.equal(host.state, null, 'The old result is not sent to a player absent from its ids');
  host.run('startOnline();'); await flush();
  assert.equal(next.state.matchId, host.state.matchId);
});

test('a new room link supersedes a saved idle room instead of restoring the wrong room', async () => {
  const network = transport(), timer = clock();
  const c = client('owner', network, timer, { hash: '#r-NEW1', saved: { 'salary-net': { role: 'host', room: 'OLD1', name: 'Owner', members: [{ id: 'owner', n: 'Owner' }] } } });
  c.entry(); await flush();
  assert.equal(c.net.role, null);
  assert.equal(c.ctx.getPendingCode(), 'NEW1');
  assert.equal(network.peers.size, 0, 'The obsolete room is not registered again');
});

test('switching from a saved finished match handles its result before opening the requested room', async () => {
  const network = transport(), timer = clock();
  const c = client('owner', network, timer, { hash: '#r-NEW1', saved: { 'salary-net': { role: 'host', room: 'OLD1', name: 'Owner', members: [{ id: 'owner' }] } } });
  c.values.set('salary-online', JSON.stringify(c.makeState(true)));
  c.entry(); await flush();
  assert.equal(c.calls.endings, 1, 'Existing settlement restoration still runs');
  assert.equal(c.net.role, null); assert.equal(c.state, null);
  assert.equal(c.ctx.getPendingCode(), 'NEW1');
});

test('an unfinished saved match is preserved and explains why another invitation cannot replace it', async () => {
  const network = transport(), timer = clock();
  const c = client('owner', network, timer, { hash: '#r-NEW1', saved: { 'salary-net': { role: 'host', room: 'OLD1', name: 'Owner', members: [{ id: 'owner' }] } } });
  c.values.set('salary-online', JSON.stringify(c.makeState(false)));
  c.entry(); await flush();
  assert.equal(c.net.room, 'OLD1'); assert.ok(c.state && !c.state.bt.end);
  assert.equal(c.ctx.getPendingCode(), 'NEW1');
  assert.ok(c.calls.toasts.some(text => /対戦|試合/.test(text)));
});

test('a direct invitation can join a new host after a saved guest lobby', async () => {
  const network = transport(), timer = clock();
  const host = client('host', network, timer); host.net.host('Host'); await flush();
  const guest = client('guest', network, timer, { hash: '#j-' + host.net.room,
    saved: { 'salary-net': { role: 'guest', room: 'OLD1', name: 'Guest' } } });
  guest.entry(); await flush(); await timer.advance(2000);
  assert.equal(guest.net.room, host.net.room); assert.equal(guest.net.status, 'ok');
  assert.equal(host.net.members.length, 2);
});

test('an open app with no existing friends registers its code so another person can add it', async () => {
  const network = transport(), timer = clock(), c = client('first', network, timer);
  c.values.set('fr-id', JSON.stringify('ABCDEF'));
  c.run(section('function createFriends(o){', '/* サラリーファイト engine') + '\nglobalThis.friends=createFriends({game:"salary",room:()=>{},join:()=>{}});friends.boot();');
  await flush();
  assert.ok(network.peers.has('yuto68-u-ABCDEF'));
});

test('a room link received without a page reload replaces an idle room and exposes its code', async () => {
  const network = transport(), timer = clock(), c = client('owner', network, timer);
  c.entry(); c.net.host('Owner'); await flush();
  c.ctx.location.hash = '#r-NEW1'; c.events.hashchange(); await flush();
  assert.equal(c.net.role, null); assert.equal(c.ctx.getPendingCode(), 'NEW1');
  assert.equal(c.ctx.tab, 'battle');
});

test('accepting an invitation leaves an idle hosted room and joins the requested host', async () => {
  const network = transport(), timer = clock();
  const host = client('host', network, timer), guest = client('owner', network, timer);
  host.net.host('Host'); guest.net.host('Owner'); await flush();
  guest.ctx.code = host.net.room;
  assert.equal(guest.run('frJoin(code)'), true); await flush(); await timer.advance(2000);
  assert.equal(guest.net.role, 'guest'); assert.equal(guest.net.room, host.net.room);
  assert.equal(guest.net.status, 'ok'); assert.equal(host.net.members.length, 2);
});

test('an invitation cannot abandon a live CPU or online battle', async () => {
  const { host, guest } = await pair();
  guest.ctx.B = { bt: { end: null } };
  assert.equal(guest.run('frJoin("NEW1")'), false);
  assert.equal(guest.net.room, host.net.room); assert.ok(guest.ctx.B);
  guest.ctx.B = null; host.run('startOnline();'); await flush();
  const id = guest.state.matchId;
  assert.equal(guest.run('frJoin("NEW1")'), false);
  assert.equal(guest.state.matchId, id); assert.equal(guest.net.room, host.net.room);
});

test('a duplicate browser identity is rejected with an explanation instead of replacing the host', async () => {
  const network = transport(), timer = clock();
  const host = client('same', network, timer), duplicate = client('same', network, timer);
  host.net.host('Original'); await flush();
  duplicate.net.join(host.net.room, 'Duplicate'); await flush();
  assert.equal(duplicate.net.role, null);
  assert.equal(host.net.members.length, 1); assert.equal(host.net.members[0].n, 'Original');
  assert.ok(duplicate.calls.toasts.some(text => /別の端末|別のブラウザ/.test(text)));
});

test('a friend code temporarily occupied during reload is reclaimed after the previous page closes', async () => {
  const network = transport(), timer = clock();
  const before = client('before', network, timer), after = client('after', network, timer);
  for (const c of [before, after]) c.values.set('fr-id', JSON.stringify('ABCDEF'));
  const boot = section('function createFriends(o){', '/* サラリーファイト engine') + '\nglobalThis.friends=createFriends({game:"salary",room:()=>{},join:()=>{}});friends.boot();';
  before.run(boot); await flush(); const previous = network.peers.get('yuto68-u-ABCDEF');
  after.run(boot); await flush();
  previous.destroy(); await timer.advance(3000);
  const restored = network.peers.get('yuto68-u-ABCDEF');
  assert.ok(restored && restored !== previous, 'The new page becomes reachable by the same advertised friend code');
  assert.ok(restored.open);
});

test('a current host rejects a guest without the current protocol before adding it to the lobby', async () => {
  const network = transport(), timer = clock(), host = client('host', network, timer);
  host.net.host('Host'); await flush();
  const legacy = new network.Peer('old-client'); await flush();
  const channel = legacy.connect('yuto68-salary-' + host.net.room); let response;
  channel.on('data', message => { response = message; });
  channel.on('open', () => channel.send({ t: 'hi', id: 'legacy-player', n: 'Old Version' }));
  await flush();
  assert.equal(response.t, 'no'); assert.match(response.why, /バージョン.*両方.*更新/);
  assert.equal(host.net.members.length, 1); assert.equal(host.state, null);
});

test('a current guest rejects a state from an old host instead of loading unknown rules', async () => {
  const network = transport(), timer = clock(), guest = client('guest', network, timer);
  const oldHost = new network.Peer('yuto68-salary-OLD1');
  oldHost.on('connection', channel => channel.on('data', message => {
    if (message.t === 'hi') channel.send({ t: 'st', S: null, L: { members: [] } });
  }));
  await flush(); guest.net.join('OLD1', 'Guest'); await flush();
  assert.equal(guest.net.role, null); assert.equal(guest.state, null);
  assert.ok(guest.calls.toasts.some(text => /バージョン.*更新/.test(text)));
});

test('manual reconnect preserves the room and membership and cannot interrupt an active match', async () => {
  const { host, guest, timer } = await pair(); const room = host.net.room;
  assert.equal(guest.net.reconnect(), true); await flush(); await timer.advance(2000);
  assert.equal(guest.net.room, room); assert.equal(guest.net.status, 'ok');
  assert.deepEqual(Array.from(host.net.members, m => m.id), ['host', 'guest']);
  host.run('startOnline();'); await flush(); const matchId = guest.state.matchId;
  assert.equal(host.net.reconnect(), false); assert.equal(guest.net.reconnect(), false);
  assert.equal(guest.state.matchId, matchId); assert.equal(guest.net.status, 'ok');
});

test('connection reports show transport progress without identities, room codes or IP addresses', async () => {
  const { guest } = await pair(); const channel = guest.net.peer.connections.at(-1), pc = channel.peerConnection;
  pc.emit('icecandidate', { candidate: { type: 'host', address: '203.0.113.15' } });
  pc.iceConnectionState = 'connected'; pc.iceGatheringState = 'complete'; pc.connectionState = 'connected';
  pc.emit('iceconnectionstatechange'); const report = guest.net.connectionReport();
  assert.equal(report.version, 5); assert.equal(report.channelOpen, true); assert.equal(report.candidates, 1); assert.equal(report.ice, 'connected');
  assert.deepEqual(Object.keys(report).sort(), ['version', 'role', 'stage', 'serverOpen', 'channelOpen', 'ice', 'gathering', 'candidates', 'connection', 'elapsedMs', 'diagnosis', 'previousAttempt'].sort());
  assert.ok(!JSON.stringify(report).includes('203.0.113.15'));
  guest.net.leave(); pc.emit('icecandidate', { candidate: { type: 'relay' } });
  assert.equal(guest.net.connectionReport().candidates, 0); assert.equal(guest.net.connectionReport().ice, 'none');
});

test('a superseded host preparation does not create a second Peer for the same room', async () => {
  const network = transport(), timer = clock(), host = client('host', network, timer);
  host.net.host('Host'); const room = host.net.room;
  assert.equal(host.net.reconnect(), true); await flush();
  assert.equal(network.created.filter(p => p.id === 'yuto68-salary-' + room).length, 1);
  assert.equal(host.net.status, 'ok');
});

test('an abandoned host library failure cannot change the new guest connection', async () => {
  const network = transport(), timer = clock(), owner = client('owner', network, timer);
  let rejectLibrary; delete owner.ctx.Peer;
  owner.ctx.loadPeerLibrary = () => new Promise((_, reject) => { rejectLibrary = reject; });
  owner.net.host('Host'); owner.net.leave(true);
  owner.ctx.Peer = network.Peer; owner.net.join('NONE', 'Guest'); await flush();
  const before = owner.net.status; rejectLibrary(new Error('request timed out')); await flush();
  assert.equal(owner.net.role, 'guest'); assert.equal(owner.net.status, before);
});

test('host reconnect does not let the destroyed Peer repeatedly destroy its replacement', async () => {
  const { network, timer, host, guest } = await pair(), room = host.net.room;
  const before = host.net.peer;
  assert.equal(host.net.reconnect(), true); await flush(); await timer.advance(10000);
  assert.notEqual(host.net.peer, before); assert.equal(before.destroyed, true);
  assert.equal(host.net.peer.destroyed, false); assert.equal(host.net.status, 'ok');
  assert.equal(network.created.filter(p => p.id === 'yuto68-salary-' + room).length, 2);
  assert.equal(guest.net.status, 'ok'); assert.equal(host.net.members.length, 2);
});
