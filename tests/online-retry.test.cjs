'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
const start = source.indexOf('function createNet(o){');
const end = source.indexOf('/* lobby panel shared', start);
assert.ok(start >= 0 && end > start);
const netSource = source.slice(start, end);
const copy = value => JSON.parse(JSON.stringify(value));
async function flush() { for (let i = 0; i < 16; i++) await Promise.resolve(); }

function clock() {
  let now = 100000, serial = 0;
  const jobs = new Map();
  return {
    now: () => now,
    timeout(fn, ms) { const id = ++serial; jobs.set(id, { fn, at: now + ms }); return id; },
    interval(fn, ms) { const id = ++serial; jobs.set(id, { fn, at: now + ms, ms }); return id; },
    clear(id) { jobs.delete(id); },
    async advance(ms) {
      const until = now + ms;
      for (let count = 0; count < 2000; count++) {
        const next = [...jobs].filter(([, job]) => job.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) { now = until; await flush(); return; }
        const [id, job] = next; now = job.at;
        if (job.ms) job.at += job.ms; else jobs.delete(id);
        job.fn(); await flush();
      }
      throw new Error('Timer loop did not settle');
    }
  };
}

// The real createNet runs unchanged. Only transport and time are controlled.
// Like PeerJS 1.5.4, closing a not-yet-open connection cancels negotiation;
// it does not emit "close" when it was never open.
function transport(timer, { signalDelay = 0, dataDelay = 0, dropState = false } = {}) {
  const peers = new Map(), created = [], attempts = [];
  let serial = 0;
  class Connection extends EventEmitter {
    constructor() { super(); this.open = false; this.closed = false; }
    send(message) {
      assert.equal(this.open, true, 'Application sends only after channel open');
      if (dropState && message.t === 'st') return;
      queueMicrotask(() => { if (!this.closed && this.other.open) this.other.emit('data', copy(message)); });
    }
    close() {
      if (this.closed) return;
      this.closed = true; const wasOpen = this.open; this.open = false;
      if (wasOpen) this.emit('close');
      if (this.other && !this.other.closed) this.other.close();
    }
  }
  class Peer extends EventEmitter {
    constructor(id) {
      super();
      const anonymous = typeof id !== 'string';
      this.id = anonymous ? 'guest-' + ++serial : id;
      Object.assign(this, { open: false, destroyed: false, disconnected: false, connections: [] });
      created.push(this);
      timer.timeout(() => {
        if (this.destroyed) return;
        peers.set(this.id, this); this.open = true; this.emit('open', this.id);
      }, anonymous ? signalDelay : 0);
    }
    connect(id) {
      const outgoing = new Connection(); this.connections.push(outgoing); attempts.push(outgoing);
      timer.timeout(() => {
        if (this.destroyed || outgoing.closed) return;
        const remote = peers.get(id);
        if (!remote) { this.emit('error', { type: 'peer-unavailable' }); return; }
        const incoming = new Connection(); remote.connections.push(incoming);
        outgoing.other = incoming; incoming.other = outgoing;
        remote.emit('connection', incoming);
        timer.timeout(() => {
          if (outgoing.closed || incoming.closed || this.destroyed || remote.destroyed) return;
          incoming.open = outgoing.open = true;
          incoming.emit('open'); outgoing.emit('open');
        }, dataDelay);
      }, 0);
      return outgoing;
    }
    destroy() {
      this.destroyed = true; this.open = false;
      if (peers.get(this.id) === this) peers.delete(this.id);
      for (const c of this.connections) c.close();
    }
    reconnect() { this.disconnected = false; this.open = true; this.emit('open', this.id); }
  }
  return { Peer, created, attempts };
}

function client(id, timer, network) {
  const saved = new Map([['net-id', JSON.stringify(id)]]), events = {}, statuses = [];
  class ClockDate extends Date { static now() { return timer.now(); } }
  const ctx = vm.createContext({ Date: ClockDate, Math, URLSearchParams, Peer: network.Peer,
    localStorage: { getItem: k => saved.get(k) || null, setItem: (k, v) => saved.set(k, v) },
    location: { search: '' },
    document: { visibilityState: 'visible', addEventListener: (event, fn) => { events[event] = fn; } },
    setTimeout: timer.timeout, clearTimeout: timer.clear, setInterval: timer.interval, clearInterval: timer.clear,
    changed: status => statuses.push(status) });
  ctx.window = ctx;
  vm.runInContext(netSource + '\nglobalThis.net=createNet({key:"salary",prefix:"salary-test-",max:2,started:()=>false,onChange:()=>changed(net.status),payload:()=>({members:net.members}),onState:m=>{net.members=m.members;},onFx:()=>{},onAction:()=>{},onKicked:()=>{}});', ctx);
  return { net: ctx.net, statuses, visible: () => events.visibilitychange() };
}

async function pair(options = {}) {
  const timer = clock(), network = transport(timer, options);
  const host = client('host', timer, network), guest = client('guest', timer, network);
  host.net.host('Host'); await flush(); await timer.advance(0);
  guest.net.join(host.net.room, 'Guest'); await flush(); await timer.advance(0);
  return { timer, network, host, guest };
}

test('a first signalling connection taking four seconds is not destroyed by the heartbeat', async () => {
  const { timer, network, host, guest } = await pair({ signalDelay: 4000 });
  await timer.advance(10000);
  assert.equal(guest.net.status, 'ok'); assert.equal(host.net.members.length, 2);
  assert.equal(network.created.length, 2, 'One host and one guest Peer are sufficient');
});

test('an eighteen-second data channel negotiation reaches the actual hello/state handshake', async () => {
  const { timer, network, host, guest } = await pair({ dataDelay: 18000 });
  await timer.advance(24000);
  assert.equal(guest.net.status, 'ok'); assert.equal(host.net.members.length, 2);
  assert.equal(network.attempts.length, 1, 'An in-progress channel is not restarted at twelve seconds');
});

test('returning to a tab preserves its pending signalling connection and data channel', async () => {
  const { timer, network, guest } = await pair({ signalDelay: 4000, dataDelay: 8000 });
  for (const delay of [1000, 1000, 3000, 2000]) { await timer.advance(delay); guest.visible(); await flush(); }
  await timer.advance(6000);
  assert.equal(guest.net.status, 'ok');
  assert.equal(network.created.length, 2); assert.equal(network.attempts.length, 1);
});

test('a permanently stalled channel is retried within a bounded time and explains the delay', async () => {
  const { timer, network, guest } = await pair({ dataDelay: Infinity });
  await timer.advance(100000);
  assert.ok(network.attempts.length >= 2 && network.attempts.length <= 4, 'Retry eventually occurs without restarting every heartbeat');
  assert.ok(guest.statuses.some(s => /相手.*時間|相手.*つなが/.test(s)), 'The retry explains which connection stage stalled');
});

test('a permanently stalled signalling connection is retried without creating a Peer every three seconds', async () => {
  const { timer, network, guest } = await pair({ signalDelay: Infinity });
  await timer.advance(100000);
  assert.ok(network.created.length >= 3 && network.created.length <= 5);
  assert.ok(guest.statuses.some(s => /通信サーバー.*時間|通信サーバー.*つなが/.test(s)));
});

test('an open channel without the initial state has a deadline even if heartbeats still arrive', async () => {
  const { timer, network, host, guest } = await pair({ dropState: true });
  await timer.advance(100000);
  assert.equal(host.net.members.length, 2, 'The hello reached the actual host');
  assert.notEqual(guest.net.status, 'ok');
  assert.ok(network.attempts.length >= 2 && network.attempts.length <= 4);
});

test('a missing room keeps its specific explanation and retries without rebuilding a healthy Peer', async () => {
  const timer = clock(), network = transport(timer), guest = client('guest', timer, network);
  guest.net.join('NONE', 'Guest'); await flush(); await timer.advance(9000);
  assert.match(guest.net.status, /部屋が見つかりません/);
  assert.ok(network.attempts.length >= 2); assert.equal(network.created.length, 1);
});

test('a recovered signalling event preserves the live channel and restores the connected display', async () => {
  const { timer, network, guest } = await pair();
  guest.net.peer.emit('error', { type: 'network' });
  guest.net.peer.emit('open', guest.net.peer.id);
  await timer.advance(5000); guest.visible(); await flush();
  assert.equal(guest.net.status, 'ok'); assert.equal(network.attempts.length, 1);
});

test('leaving during negotiation prevents a delayed connection or wake-up from joining', async () => {
  const { timer, network, host, guest } = await pair({ signalDelay: 4000, dataDelay: 8000 });
  await timer.advance(1000); guest.net.leave(); guest.visible(); await flush();
  await timer.advance(20000);
  assert.equal(guest.net.role, null); assert.equal(guest.net.status, '');
  assert.equal(host.net.members.length, 1); assert.equal(network.attempts.length, 0);
});
