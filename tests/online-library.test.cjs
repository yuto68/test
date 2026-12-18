'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
const start = source.indexOf('function loadPeerLibrary(){'), end = source.indexOf('/* NETKIT:', start);
assert.ok(start >= 0 && end > start);
function setup() {
  const scripts = [], timers = new Map(); let serial = 0;
  const ctx = vm.createContext({ Promise, Error, document: { createElement: () => ({ removed: false, remove() { this.removed = true; } }), head: { appendChild: s => scripts.push(s) } },
    setTimeout: (fn, ms) => { const id = ++serial; timers.set(id, { fn, ms }); return id; }, clearTimeout: id => timers.delete(id) });
  ctx.window = ctx; vm.runInContext(source.slice(start, end), ctx);
  return { ctx, scripts, timers, load: () => vm.runInContext('loadPeerLibrary()', ctx) };
}
test('room and friend discovery share one pending library request', async () => {
  const h = setup(), first = h.load(), second = h.load();
  assert.equal(first, second); assert.equal(h.scripts.length, 1);
  h.ctx.Peer = function Peer() {}; h.scripts[0].onload(); await Promise.all([first, second]);
  assert.equal(h.timers.size, 0); await h.load(); assert.equal(h.scripts.length, 1);
});
test('a library request that never completes expires and can be retried', async () => {
  const h = setup(), stalled = h.load(), error = stalled.catch(e => e.message);
  const job = [...h.timers.values()][0]; assert.equal(job.ms, 6000); job.fn();
  assert.match(h.scripts[1].src,/jsdelivr/); [...h.timers.values()][0].fn();
  assert.equal(await error, 'peer-library-load'); assert.equal(h.scripts[0].removed, true);
  const retry = h.load(); assert.notEqual(stalled, retry); assert.equal(h.scripts.length, 3);
  h.ctx.Peer = function Peer() {}; h.scripts[2].onload(); await retry;
});
test('a loaded script without Peer and a network error both release the retry lock', async () => {
  const h = setup(), missing = h.load(), firstError = missing.catch(e => e.message);
  h.scripts[0].onload(); h.scripts[1].onload(); assert.equal(await firstError, 'peer-library-load');
  const failed = h.load(), nextError = failed.catch(e => e.message);
  h.scripts[2].onerror(); h.scripts[3].onerror(); assert.equal(await nextError, 'peer-library-load');
  const retry = h.load(); h.ctx.Peer = function Peer() {}; h.scripts[4].onload(); await retry;
});
