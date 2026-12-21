'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'salary.html'), 'utf8');
const from = source.indexOf('/* sound */');
const to = source.indexOf('const buzz=', from);
assert.ok(from >= 0 && to > from, 'The shipped audio implementation is present');
const audioSource = source.slice(from, to);
const embedded = JSON.parse(source.match(/const SE_DATA=(\{[^\n]+\});/)[1]);

// Run the shipped player against controllable media devices. Loading, decoding and
// user gestures are separate steps, so a successful load cannot hide mute races.
function audioHarness(options = {}) {
  const media = [], nodes = [], decodes = [], requests = [], starts = [];
  const timeouts = new Map(), intervals = new Map();
  let clock = 0, nextTimer = 0;
  let playbackAllowed = !options.blockedUntilGesture;

  class Events {
    constructor() { this.listeners = new Map(); }
    addEventListener(type, callback, opts = {}) {
      const listeners = this.listeners.get(type) || [];
      listeners.push({ callback, once: !!opts.once });
      this.listeners.set(type, listeners);
    }
    removeEventListener(type, callback) {
      this.listeners.set(type, (this.listeners.get(type) || []).filter(x => x.callback !== callback));
    }
    dispatch(type, details = {}) {
      const event = { type, target: this, isTrusted: true, preventDefault() {}, ...details };
      for (const entry of [...(this.listeners.get(type) || [])]) {
        if (entry.once) this.removeEventListener(type, entry.callback);
        entry.callback(event);
      }
      if (typeof this['on' + type] === 'function') this['on' + type](event);
    }
  }
  class Param {
    constructor(value = 1) { this.value = value; this.events = []; }
    change(kind, value, time) { this.value = value; this.events.push({ kind, value, time }); }
    setValueAtTime(v, t) { this.change('set', v, t); }
    linearRampToValueAtTime(v, t) { this.change('linear', v, t); }
    exponentialRampToValueAtTime(v, t) { this.change('exponential', v, t); }
    setTargetAtTime(v, t) { this.change('target', v, t); }
    cancelScheduledValues() {}
    cancelAndHoldAtTime() {}
  }
  class Node {
    constructor(kind) {
      this.kind = kind; this.connections = []; this.frequency = new Param(440);
      this.gain = new Param(); this.Q = new Param(); this.started = false;
      nodes.push(this);
    }
    connect(other) { this.connections.push(other); return other; }
    disconnect() { this.connections = []; }
    start(time = 0) { this.started = true; this.startedAt = time; starts.push(this); }
    stop(time = 0) { this.stoppedAt = time; }
  }
  class AudioContext {
    constructor() {
      this.state = 'running'; this.sampleRate = 22050;
      this.destination = new Node('destination'); this.resumeCalls = 0;
    }
    get currentTime() { return clock / 1000; }
    resume() { this.resumeCalls++; this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    createGain() { return new Node('gain'); }
    createOscillator() { return new Node('oscillator'); }
    createBufferSource() { return new Node('buffer'); }
    createBiquadFilter() { return new Node('filter'); }
    createBuffer(channels, length, rate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { duration: length / rate, length, numberOfChannels: channels, sampleRate: rate, getChannelData: i => data[i] };
    }
    decodeAudioData(bytes, success, failure) {
      return new Promise((resolve, reject) => {
        const entry = {
          bytes, done: false,
          complete: () => {
            if (entry.done) return;
            entry.done = true;
            const buffer = this.createBuffer(1, 2205, 22050);
            if (success) success(buffer);
            resolve(buffer);
          },
          fail: () => {
            if (entry.done) return;
            entry.done = true;
            const error = new Error('Synthetic decoding failure');
            // decodeAudioData can notify the error callback and reject its
            // returned Promise; handling only one route leaves a rejection.
            if (failure) failure(error);
            reject(error);
          }
        };
        decodes.push(entry);
      });
    }
  }
  class Audio extends Events {
    constructor(url = '') {
      super(); this.src = url; this.paused = true; this.loop = false;
      this.volume = 1; this._time = 0; this.seeks = []; this.playCalls = 0;
      this.pauseCalls = 0; this.readyState = 4;
      media.push(this);
    }
    get currentTime() { return this._time; }
    set currentTime(time) { this._time = time; this.seeks.push(time); }
    get currentSrc() { return this.src; }
    play() {
      this.playCalls++;
      if (!playbackAllowed) return Promise.reject(Object.assign(new Error('User activation required'), { name: 'NotAllowedError' }));
      this.paused = false; return Promise.resolve();
    }
    pause() { this.pauseCalls++; this.paused = true; }
    load() {}
    canPlayType() { return 'probably'; }
  }
  const document = new Events();
  document.hidden = false; document.visibilityState = 'visible';
  document.querySelector = () => null;
  const navigator = { userActivation: { hasBeenActive: true, isActive: true } };
  class ClockDate extends Date { static now() { return clock; } }
  const ctx = vm.createContext({
    console, document, navigator, Audio, AudioContext, AbortController, Date: ClockDate,
    window: Object.assign(new Events(), { AudioContext, webkitAudioContext: AudioContext }),
    D: { co: { n: '音声検証会社' }, sound: true, vol: 0.8, bgm: options.bgm !== false, bgmVol: 0.5 },
    B: null, S: null, tab: 'home', hireReveal: null, ON: () => false,
    SE_DATA: embedded,
    atob: value => Buffer.from(value, 'base64').toString('binary'),
    fetch: async url => {
      requests.push(String(url));
      return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(32) };
    },
    setTimeout: (fn, delay = 0) => {
      const id = ++nextTimer; timeouts.set(id, { fn, at: clock + delay }); return id;
    },
    clearTimeout: id => timeouts.delete(id),
    setInterval: (fn, delay) => {
      const id = ++nextTimer; intervals.set(id, { fn, delay }); return id;
    },
    clearInterval: id => intervals.delete(id)
  });
  vm.runInContext(audioSource + '\nglobalThis.player = { BGM, sfx, seLoad, sePlay, stopSfx, bgmScene };', ctx);

  async function flush() {
    // Fetch and decode Promise chains finish independently of browser event timers.
    for (let n = 0; n < 24; n++) await Promise.resolve();
    let runs = 0;
    while (timeouts.size) {
      assert.ok(runs++ < 100, 'Audio event handlers must not create a zero-delay loop');
      const [id, task] = [...timeouts].sort((a, b) => a[1].at - b[1].at)[0];
      timeouts.delete(id); clock = Math.max(clock, task.at); task.fn();
      for (let n = 0; n < 24; n++) await Promise.resolve();
    }
  }
  async function gesture(type = 'pointerdown') { playbackAllowed = true; document.dispatch(type); await flush(); }
  async function visibility(hidden) {
    document.hidden = hidden; document.visibilityState = hidden ? 'hidden' : 'visible';
    document.dispatch('visibilitychange'); await flush();
  }
  async function decodeAll() {
    await flush();
    for (const entry of decodes) entry.complete();
    await flush();
  }
  return {
    ctx, player: ctx.player, document, media, nodes, decodes, requests, starts,
    flush, gesture, visibility, decodeAll,
    advance: milliseconds => { clock += milliseconds; },
    playing: () => media.filter(x => !x.paused),
    playCount: () => media.reduce((count, x) => count + x.playCalls, 0)
  };
}

test('a missing league BGM falls back without disabling the working home track', async () => {
  const g = audioHarness();
  await g.gesture();
  g.player.BGM.play('league'); await g.flush();
  const league = g.playing()[0];
  assert.ok(league, 'League uses its supplied audio file before an error');
  league.dispatch('error'); await g.flush();
  assert.equal(league.paused, true, 'The failed player is stopped');
  assert.ok(g.starts.length > 0, 'A failed added track has a functioning synthesized fallback');
  g.player.BGM.play('home'); await g.flush();
  assert.equal(g.playing().length, 1);
  assert.notEqual(g.playing()[0], league, 'A failed track does not disable all file playback');
  assert.match(g.playing()[0].src, /audio\/original\/salary\.mp3(?:\?.*)?$/);
});

test('a late error from an old track cannot interrupt the newly selected track', async () => {
  const g = audioHarness();
  await g.gesture();
  g.player.BGM.play('league'); await g.flush();
  const league = g.playing()[0];
  assert.ok(league);
  g.player.BGM.play('home'); await g.flush();
  const home = g.playing()[0];
  assert.ok(home); assert.notEqual(home, league);
  home.currentTime = 17;
  league.dispatch('error'); await g.flush();
  assert.deepEqual(g.playing(), [home]);
  assert.equal(home.currentTime, 17, 'The old request cannot reset the current playback position');
});

test('BGM OFF remains silent through gestures and visibility changes', async () => {
  const g = audioHarness();
  await g.gesture();
  g.player.BGM.play('home'); await g.flush();
  assert.equal(g.playing().length, 1);
  g.ctx.D.bgm = false; g.player.BGM.setVol(); await g.flush();
  const played = g.playCount();
  await g.gesture(); await g.gesture('keydown');
  await g.visibility(true); await g.visibility(false);
  assert.equal(g.playing().length, 0);
  assert.equal(g.playCount(), played, 'Autoplay retry must honor the saved OFF preference');
});

test('an autoplay denial is retried after a user gesture without marking the track as broken', async () => {
  const g = audioHarness({ blockedUntilGesture: true });
  g.player.BGM.play('home'); await g.flush();
  assert.equal(g.playing().length, 0);
  assert.equal(g.media.length, 1);
  const home = g.media[0];
  await g.gesture();
  assert.deepEqual(g.playing(), [home], 'The original file is retried after interaction');
  assert.equal(g.starts.length, 0, 'Permission failure does not replace valid music with synthesized fallback');
});

for (const change of ['mute', 'company', 'hidden']) {
  test('a delayed effect cannot play after ' + change, async () => {
    const g = audioHarness({ bgm: false });
    await g.gesture();
    g.player.sfx('hit'); await g.flush();
    assert.ok(g.decodes.some(x => !x.done), 'Playback is waiting on real decoding');
    const before = g.starts.length;
    if (change === 'mute') g.ctx.D.sound = false;
    if (change === 'company') g.ctx.D = { ...g.ctx.D, co: { n: '別の会社' } };
    if (change === 'hidden') await g.visibility(true);
    await g.decodeAll();
    assert.equal(g.starts.length, before, 'Completing the old load must not schedule sound');
  });
}

test('a delayed effect is discarded after a screen or battle identity change', async () => {
  for (const change of ['screen', 'battle']) {
    const g = audioHarness({ bgm: false });
    g.ctx.tab = 'battle'; g.ctx.B = { bt: { t: 1, end: null } };
    g.player.sfx('hit'); await g.flush();
    assert.ok(g.decodes.some(x => !x.done));
    const before = g.starts.length;
    assert.ok(before > 0, 'Cold cue provides immediate feedback');
    if (change === 'screen') g.ctx.tab = 'home';
    else g.ctx.B = { bt: { t: 1, end: null } };
    await g.decodeAll();
    assert.equal(g.starts.length, before, 'The old ' + change + ' request cannot play again after loading');
    g.player.sfx('hit'); await g.flush();
    assert.equal(g.starts.length, before + 1, 'A fresh action in the new state can still use the decoded sample');
  }
});

test('decode callback and promise failures are both handled, with fallback and later sounds usable', async () => {
  const g = audioHarness({ bgm: false });
  g.player.sfx('hit'); await g.flush();
  const pending = g.decodes.find(x => !x.done);
  assert.ok(pending);
  pending.fail(); await g.flush();
  // Give Node an event-loop turn to surface an unhandled returned rejection.
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(g.starts.length > 0, 'A failed recording falls back to immediate synthesized feedback');
  const before = g.starts.length;
  g.player.sfx('hit'); await g.flush();
  assert.ok(g.starts.length > before, 'Repeating the action after a decode failure still gives feedback');
  const other = g.starts.length;
  g.player.sfx('coin'); await g.flush(); const cold = g.starts.length; await g.decodeAll();
  assert.ok(cold > other); assert.equal(g.starts.length, cold, 'No late duplicate for another sample');
  g.player.sfx('coin'); await g.flush(); assert.equal(g.starts.length, cold + 1, 'One failed sample does not disable another valid sample');
  assert.equal(g.starts.at(-1).kind, 'buffer');
});

test('an enabled decoded effect still plays, while the saved OFF preference prevents later effects', async () => {
  const g = audioHarness({ bgm: false });
  await g.gesture(); await g.decodeAll();
  const before = g.starts.length;
  g.player.sfx('hit'); await g.flush();
  assert.ok(g.starts.length > before, 'The adapter does not make every sound a no-op');
  g.ctx.D.sound = false;
  const muted = g.starts.length;
  g.player.sfx('hit'); await g.gesture(); await g.visibility(true); await g.visibility(false);
  assert.equal(g.starts.length, muted);
});

test('an uncached downloaded cue uses one immediate fallback and never plays a late second jingle', async () => {
  const g = audioHarness({ bgm: false });
  g.player.sfx('hireUR'); await g.flush();
  assert.ok(g.starts.length > 0, 'The first reveal receives immediate feedback');
  assert.ok(g.requests.length > 0, 'The downloadable cue is loaded for future use');
  const first = g.starts.length;
  await g.decodeAll();
  assert.equal(g.starts.length, first, 'Finishing the download is not a second reveal');
  g.player.sfx('hireUR'); await g.flush();
  assert.equal(g.starts.length, first + 1, 'The next intentional reveal uses one decoded source');
  assert.equal(g.starts.at(-1).kind, 'buffer');
});

test('stopping effects cancels pending work and active sources, but allows a new intentional sound', async () => {
  const g = audioHarness({ bgm: false });
  g.player.sfx('hit'); await g.flush();
  assert.ok(g.decodes.some(x => !x.done));
  const before = g.starts.length; g.player.stopSfx(); await g.decodeAll();
  assert.equal(g.starts.length, before, 'The cancelled request does not survive decoding');
  g.player.sfx('hit'); await g.flush();
  assert.equal(g.starts.length, before + 1);
  const playing = g.starts.at(-1);
  assert.equal(playing.stoppedAt, undefined);
  g.player.stopSfx();
  assert.ok(Number.isFinite(playing.stoppedAt), 'The currently playing source is stopped');
  assert.equal(playing.connections.length, 0);
  g.player.sfx('hit'); await g.flush();
  assert.equal(g.starts.length, before + 2, 'Cancelling old work does not permanently disable effects');
});

test('a stale decode cannot play an effect long after its original action', async () => {
  const g = audioHarness({ bgm: false });
  g.player.sfx('hit'); await g.flush();
  const before = g.starts.length; g.advance(1000); await g.decodeAll();
  assert.equal(g.starts.length, before);
  g.player.sfx('hit'); await g.flush();
  assert.equal(g.starts.length, before + 1, 'The cached sample remains usable by a fresh action');
});

test('paused battles stay silent through gestures and tab return, then resume the correct scene', async () => {
  const g = audioHarness();
  await g.gesture();
  g.ctx.B = { leagueId: 'league-test', bt: { end: null }, paused: false };
  assert.equal(g.player.bgmScene(), 'league');
  g.player.BGM.play(g.player.bgmScene()); await g.flush();
  assert.equal(g.playing().length, 1);
  g.ctx.B.paused = true;
  assert.equal(g.player.bgmScene(), null);
  g.player.BGM.play(g.player.bgmScene()); await g.flush();
  const pausedCount = g.playCount();
  await g.gesture(); await g.visibility(true); await g.visibility(false);
  assert.equal(g.playing().length, 0);
  assert.equal(g.playCount(), pausedCount, 'A retry cannot undo an intentional pause');
  g.ctx.B.paused = false;
  g.player.BGM.play(g.player.bgmScene()); await g.flush();
  assert.equal(g.playing().length, 1);
  assert.equal(g.player.BGM.cur, 'league');
  g.ctx.B = { chairmanRematchId: 'chairman-test', bt: { end: null } };
  assert.equal(g.player.bgmScene(), 'chairman');
  g.ctx.B = { bt: { end: null } };
  assert.equal(g.player.bgmScene(), 'battle');
});

test('a retained online result does not override home music or a settings preview', () => {
  const g = audioHarness();
  g.ctx.S = { bt: { end: { w: 0 } } }; g.ctx.ON = () => true;
  g.ctx.tab = 'battle';
  assert.equal(g.player.bgmScene(), 'battle');
  g.ctx.tab = 'home';
  assert.equal(g.player.bgmScene(), 'home');
  g.ctx.tab = 'set';
  assert.equal(g.player.bgmScene(), 'home');
  vm.runInContext('audioPreview="league";', g.ctx);
  assert.equal(g.player.bgmScene(), 'league', 'The old match cannot suppress the chosen preview');
});

test('re-rendering or changing volume does not restart the same BGM or create overlapping players', async () => {
  const g = audioHarness();
  await g.gesture();
  g.player.BGM.play('home'); await g.flush();
  const home = g.playing()[0];
  assert.ok(home);
  home.currentTime = 23;
  const seeks = home.seeks.length;
  for (let n = 0; n < 5; n++) g.player.BGM.play('home');
  g.ctx.D.bgmVol = 0.25; g.player.BGM.setVol(); await g.flush();
  assert.equal(home.currentTime, 23);
  assert.equal(home.seeks.length, seeks);
  assert.deepEqual(g.playing(), [home]);
  g.player.BGM.play('battle'); await g.flush();
  assert.equal(home.paused, true);
  assert.equal(g.playing().length, 1, 'Switching tracks leaves only the new player running');
});

test('every downloaded cue requested by the player matches a licensed on-disk asset and its recorded hash', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'audio', 'assets.json'), 'utf8'));
  assert.equal(manifest.version, 1);
  assert.ok(Array.isArray(manifest.assets));
  const records = new Map(manifest.assets.map(row => [row.path, row]));
  assert.equal(records.size, manifest.assets.length, 'Manifest paths are unique');
  for (const row of manifest.assets) {
    assert.equal(typeof row.path, 'string');
    const full = path.resolve(root, row.path);
    assert.ok(full.startsWith(root + path.sep), 'Asset paths stay inside the repository');
    const bytes = fs.readFileSync(full);
    assert.ok(bytes.length > 0, row.path);
    assert.equal(bytes.length, row.bytes, row.path + ' byte count');
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), row.sha256, row.path + ' SHA-256');
    assert.equal(row.license, 'CC0-1.0', row.path + ' license');
    assert.equal(new URL(row.source).protocol, 'https:', row.path + ' source');
    assert.equal(new URL(row.licenseUrl).protocol, 'https:', row.path + ' license URL');
    assert.ok(row.title && row.author && row.originalFile, row.path + ' provenance');
    assert.ok(Number.isFinite(row.durationSeconds) && row.durationSeconds > 0, row.path + ' duration');
  }
  const g = audioHarness();
  const cues = ['hireSR', 'hireSSR', 'hireUR', 'leagueStart', 'leagueClear', 'branchOpen', 'chairmanWin', 'weaponUp'];
  for (const cue of cues) {
    const before = g.requests.length;
    g.player.seLoad(cue); await g.flush();
    assert.equal(g.requests.length, before + 1, cue + ' has a downloadable sample');
    const url = g.requests.at(-1), record = records.get(url);
    assert.ok(record, cue + ': the URL used by the game is present in the manifest');
    assert.equal(record.kind, 'se'); assert.equal(record.cue, cue);
  }
  for (const cue of ['home', 'battle', 'league', 'chairman']) {
    g.player.BGM.play(cue); await g.flush();
    const playing = g.playing();
    assert.equal(playing.length, 1, cue + ' has one active file player');
    assert.ok(fs.statSync(path.resolve(root, playing[0].src)).isFile(), cue + ' file is shipped');
    // home/battle are the previously shipped licensed tracks; the added CC0
    // collection documents the two newly acquired scene tracks.
    if (cue === 'league' || cue === 'chairman') {
      const record = records.get(playing[0].src);
      assert.ok(record, cue + ': the URL used by the game is present in the manifest');
      assert.equal(record.kind, 'bgm'); assert.equal(record.cue, cue);
    }
  }
});

function battleAudioHarness() {
  const queued = [], sounds = [], vibrations = [];
  const bt = { t: 1, end: null, teams: [[{ id: 'me' }], [{ id: 'opponent' }]] };
  const ctx = vm.createContext({
    D: { sound: true }, B: { bt, paused: false }, S: null, tab: 'battle',
    document: { hidden: false }, SE_EPOCH: 0, run: null,
    sfx: cue => sounds.push(cue), buzz: value => vibrations.push(value),
    setTimeout: (fn, delay = 0) => queued.push({ fn, delay }),
    leagueState: () => ({ run: ctx.run })
  });
  const start = source.indexOf('let shownT=-1;');
  const end = source.indexOf('function readHint(', start);
  assert.ok(start >= 0 && end > start, 'Battle sound scheduling uses the shipped helpers');
  vm.runInContext(source.slice(start, end), ctx);
  return {
    ctx, bt, queued, sounds, vibrations,
    flush: () => {
      const pending = queued.splice(0).sort((a, b) => a.delay - b.delay);
      for (const task of pending) task.fn();
    }
  };
}

const sampleTurn = () => ({
  k: ['S1', 'A'],
  ev: [{ k: 'hit', to: 'opponent', d: 35, crit: false, ef: 1, txt: '' }, { k: 'ko' }]
});

test('the current battle schedules its turn sounds in order and exposes their completion time', () => {
  const g = battleAudioHarness();
  const duration = g.ctx.battleSfx(sampleTurn(), g.bt, 0);
  assert.ok(duration > Math.max(...g.queued.map(x => x.delay)), 'The result cue can wait until turn audio finishes');
  g.flush();
  assert.deepEqual(g.sounds, ['swap', 'hit', 'ko']);
});

for (const change of ['turn', 'battle', 'company', 'pause', 'mute epoch', 'hidden', 'screen']) {
  test('queued battle sounds are discarded after changing ' + change, () => {
    const g = battleAudioHarness();
    g.ctx.battleSfx(sampleTurn(), g.bt, 0);
    if (change === 'turn') g.bt.t++;
    if (change === 'battle') g.ctx.B = { bt: { ...g.bt } };
    if (change === 'company') g.ctx.D = { sound: true };
    if (change === 'pause') g.ctx.B.paused = true;
    if (change === 'mute epoch') g.ctx.SE_EPOCH++;
    if (change === 'hidden') g.ctx.document.hidden = true;
    if (change === 'screen') g.ctx.tab = 'home';
    g.flush();
    assert.deepEqual(g.sounds, [], 'The old schedule cannot leak into a new game state');
  });
}

test('a new turn sound schedule supersedes the old schedule, and online battles keep valid feedback', () => {
  const g = battleAudioHarness();
  g.ctx.battleSfx(sampleTurn(), g.bt, 0);
  g.ctx.battleSfx({ k: [], ev: [] }, g.bt, 0);
  g.flush(); assert.deepEqual(g.sounds, ['tap']);
  g.sounds.length = 0; g.ctx.B = null; g.ctx.S = { bt: g.bt };
  g.ctx.battleSfx(sampleTurn(), g.bt, 0);
  g.flush(); assert.deepEqual(g.sounds, ['swap', 'hit', 'ko']);
});

test('result cues distinguish league completion, chairman victories, losses and draws', () => {
  const cases = [
    { name: 'regular win', winner: 0, expected: 'win' },
    { name: 'regular loss', winner: 1, expected: 'lose' },
    { name: 'draw', winner: -1, expected: 'pull' },
    { name: 'online second-side win', winner: 1, me: 1, online: true, expected: 'win' },
    { name: 'chairman win', winner: 0, chairman: true, expected: 'chairmanWin' },
    { name: 'chairman loss', winner: 1, chairman: true, expected: 'lose' },
    { name: 'chairman draw', winner: -1, chairman: true, expected: 'pull' },
    { name: 'league won despite losing final match', winner: 1, league: 'league-1', run: { id: 'league-1', status: 'won' }, expected: 'leagueClear' },
    { name: 'league match win before completion', winner: 0, league: 'league-1', run: { id: 'league-1', status: 'ready' }, expected: 'win' },
    { name: 'unrelated old league win', winner: 1, league: 'league-1', run: { id: 'league-old', status: 'won' }, expected: 'lose' }
  ];
  for (const scenario of cases) {
    const g = battleAudioHarness();
    g.bt.end = { w: scenario.winner };
    if (scenario.chairman) g.ctx.B.chairmanRematchId = 'rematch-1';
    if (scenario.league) g.ctx.B.leagueId = scenario.league;
    if (scenario.online) { g.ctx.B = null; g.ctx.S = { bt: g.bt }; }
    g.ctx.run = scenario.run || null;
    assert.equal(g.ctx.battleResultCue(g.bt, scenario.me || 0), scenario.expected, scenario.name);
    g.ctx.battleResultSfx(g.bt, scenario.me || 0);
    assert.deepEqual(g.sounds, [scenario.expected], scenario.name);
  }
});

test('a result is sounded at most once per battle and an unfinished battle is not consumed', () => {
  const g = battleAudioHarness();
  assert.equal(g.ctx.battleResultCue(g.bt, 0), null);
  g.ctx.battleResultSfx(g.bt, 0); assert.deepEqual(g.sounds, []);
  g.bt.end = { w: 0 };
  g.ctx.battleResultSfx(g.bt, 0);
  g.ctx.battleResultSfx(g.bt, 0);
  assert.deepEqual(g.sounds, ['win'], 'Normal rendering and skip cannot duplicate the result');
  const next = { ...g.bt };
  g.ctx.B = { bt: next };
  g.ctx.battleResultSfx(next, 0);
  assert.deepEqual(g.sounds, ['win', 'win'], 'A different battle can announce its own result');
});
