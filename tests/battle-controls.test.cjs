'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');

function controls() {
  const nodes = new Map(), timers = [], cleared = [], classes = new Set();
  const calls = {created: 0, saved: 0, finished: 0, stoppedSounds: 0, results: [], soundOrder: []};
  function node() {
    return {hidden: false, textContent: '', attributes: {},
      setAttribute(k, v) {this.attributes[k] = v;},
      set innerHTML(value) {
        this.html = value;
        for (const match of value.matchAll(/id="([^"]+)"/g)) nodes.set(match[1], node());
      }};
  }
  const body = {classList: {toggle(k, on) {on ? classes.add(k) : classes.delete(k);}},
    appendChild(el) {nodes.set(el.id, el); calls.created++;}};
  const context = vm.createContext({
    D: {autoPref: true}, B: {bt: {end: null}, auto: true}, tab: 'battle',
    window: {__autoT: 73}, document: {body, createElement: node}, $: id => nodes.get(id),
    clearTimeout: id => cleared.push(id), setTimeout: cb => timers.push(cb),
    saveD() {calls.saved++;}, sfx() {}, finishCPU() {calls.finished++;},
    stopSfx() {calls.stoppedSounds++; calls.soundOrder.push('stop');},
    battleResultSfx(bt, me) {calls.results.push({bt, me}); calls.soundOrder.push('result');},
    fightState: () => ({online: false}),
    vFight: () => context.syncBattleControls({online: false})
  });
  const start = html.indexOf('function syncBattleControls('), end = html.indexOf('function vFight()', start);
  assert.ok(start >= 0 && end > start);
  vm.runInContext(html.slice(start, end), context);
  const sync = st => context.syncBattleControls(st);
  return {context, nodes, calls, classes, cleared, timers, sync};
}

test('auto stop is the same DOM button across turns and cancels the scheduled turn', () => {
  const g = controls();
  g.sync({online: false});
  const button = g.nodes.get('autoB');
  for (let turn = 1; turn <= 20; turn++) {
    g.context.B.bt.t = turn;
    g.sync({online: false});
    assert.equal(g.nodes.get('autoB'), button, 'Turn rendering never replaces the stop target');
  }
  assert.equal(g.calls.created, 1);
  assert.equal(button.textContent, 'オート停止');
  button.onclick();
  assert.equal(g.context.B.auto, false);
  assert.equal(g.context.D.autoPref, false);
  assert.ok(g.cleared.includes(73));
  assert.equal(button.textContent, 'オート開始');
  assert.equal(button.attributes['aria-pressed'], 'false');
});

test('the fixed controls hide after battle, online, or leaving the battle screen', () => {
  const g = controls();
  g.sync({online: false});
  const bar = g.nodes.get('battleControls');
  assert.equal(bar.hidden, false);
  for (const state of [null, {online: true}]) {
    g.sync(state);
    assert.equal(bar.hidden, true);
    assert.equal(g.classes.has('has-battle-controls'), false);
  }
  g.context.B.bt.end = {w: 0};
  g.sync({online: false});
  assert.equal(bar.hidden, true);
  g.nodes.get('autoB').onclick();
  assert.equal(g.calls.saved, 0, 'A stale control cannot restart a finished battle');
});

test('tutorial keeps automatic actions unavailable until the guided four turns finish', () => {
  const g = controls();
  g.context.B.tut = 2;
  g.context.B.auto = false;
  g.sync({online: false});
  assert.equal(g.nodes.get('autoB').hidden, true);
  assert.equal(g.nodes.get('skipB').hidden, true);
  g.nodes.get('autoB').onclick();
  assert.equal(g.context.B.auto, false);
  g.context.B.tut = 4;
  g.sync({online: false});
  assert.equal(g.nodes.get('autoB').hidden, false);
});

test('skipping cancels old effects and sends a draw through the shared result sound exactly once', () => {
  const g = controls();
  g.context.B.bt.t = 0;
  g.context.SF = {
    cpuPick: () => 'T',
    resolve: bt => { bt.t++; bt.end = {w: -1}; }
  };
  g.sync({online: false});
  g.nodes.get('skipB').onclick();
  assert.equal(g.calls.finished, 0, 'First tap asks for confirmation');
  g.nodes.get('skipB').onclick();
  assert.equal(g.calls.finished, 1);
  assert.equal(g.calls.stoppedSounds, 1);
  assert.deepEqual(g.calls.soundOrder, ['stop', 'result']);
  assert.equal(g.calls.results.length, 1);
  assert.equal(g.calls.results[0].bt, g.context.B.bt);
  assert.equal(g.calls.results[0].bt.end.w, -1, 'The shared helper receives the actual draw result');
  assert.equal(g.calls.results[0].me, 0);
  g.nodes.get('skipB').onclick();
  assert.equal(g.calls.results.length, 1, 'A stale skip button cannot announce the completed game again');
});

test('surrender pauses auto before confirmation and does not carry confirmation into another match', () => {
  const g = controls();
  g.sync({online: false});
  const surrender = g.nodes.get('giveup');
  surrender.onclick();
  assert.equal(g.context.B.auto, false);
  assert.equal(g.context.B.bt.end, null);
  assert.equal(g.calls.results.length, 0, 'Asking for confirmation does not announce a loss');
  g.sync({online: false});
  assert.equal(surrender.textContent, '本当に降参する？');
  g.context.B = {bt: {end: null}, auto: false};
  g.sync({online: false});
  assert.equal(surrender.textContent, '降参する', 'A new match resets the visible confirmation as well');
  surrender.onclick();
  assert.equal(g.context.B.bt.end, null, 'A previous match’s confirmation cannot concede a new match');
  surrender.onclick();
  assert.equal(g.context.B.bt.end.w, 1);
  assert.equal(g.calls.finished, 1);
  assert.equal(g.calls.stoppedSounds, 1);
  assert.deepEqual(g.calls.soundOrder, ['stop', 'result']);
  assert.equal(g.calls.results.length, 1, 'Surrender announces its result even without a new turn');
  assert.equal(g.calls.results[0].bt, g.context.B.bt);
  assert.equal(g.calls.results[0].bt.end.w, 1);
  assert.equal(g.calls.results[0].me, 0);
  assert.equal(surrender.textContent, '降参する', 'Ending a match clears the confirmation label');
  surrender.onclick();
  assert.equal(g.calls.finished, 1);
  assert.equal(g.calls.results.length, 1);
});

test('tournament turns retain the fixed auto control and checkpoint a user stopping it', () => {
  const g = controls(); let checkpoints = 0;
  g.context.B.tournamentId = 'cup-1';
  g.context.checkpointTournament = () => { checkpoints++; };
  g.sync({online: false}); const button = g.nodes.get('autoB');
  for (let turn = 1; turn <= 12; turn++) {
    g.context.B.bt.t = turn; g.sync({online: false});
    assert.equal(g.nodes.get('autoB'), button);
  }
  button.onclick();
  assert.equal(g.context.B.auto, false);
  assert.equal(checkpoints, 1);
  assert.equal(g.calls.created, 1);
});

test('practice and paused event matches hide controls and reject stale automatic or surrender callbacks', () => {
  for (const state of [{practice: 'pc'}, {tournamentId: 'cup-1', paused: true}, {leagueId: 'league-1', paused: true}, {chairmanRematchId: 'rematch-1', paused: true}]) {
    const g = controls(); g.sync({online: false});
    const buttons = ['autoB', 'skipB', 'giveup'].map(id => g.nodes.get(id));
    Object.assign(g.context.B, state, {auto: false});
    g.sync({online: false});
    assert.equal(g.nodes.get('battleControls').hidden, true);
    for (const button of buttons) { button.onclick(); button.onclick(); }
    assert.equal(g.context.B.auto, false);
    assert.equal(g.context.B.bt.end, null);
    assert.equal(g.calls.saved, 0);
    assert.equal(g.calls.finished, 0, 'No practice action can fall through to normal settlement');
  }
});

test('stopping league auto and confirming surrender checkpoint only the league and keep the stop button stable', () => {
  const g = controls(); let checkpoints = 0;
  g.context.B.leagueId = 'league-1'; g.context.checkpointLeague = () => { checkpoints++; };
  g.sync({online: false}); const stop = g.nodes.get('autoB');
  for (let turn = 1; turn <= 12; turn++) { g.context.B.bt.t = turn; g.sync({online: false}); assert.equal(g.nodes.get('autoB'), stop); }
  stop.onclick(); assert.equal(g.context.B.auto, false); assert.equal(checkpoints, 1);
  const surrender = g.nodes.get('giveup'); surrender.onclick(); assert.equal(checkpoints, 2);
  assert.equal(g.context.B.bt.end, null); surrender.onclick(); assert.equal(g.calls.finished, 1);
  assert.equal(g.calls.saved, 0, 'The league checkpoint owns persistence during an active league match');
});

test('the chairman rematch retains the fixed stop button and checkpoints before surrender or stopping auto', () => {
  const g = controls(); let checkpoints = 0;
  g.context.B.chairmanRematchId = 'rematch-1'; g.context.checkpointChairmanRematch = () => { checkpoints++; };
  g.sync({online: false}); const stop = g.nodes.get('autoB');
  for (let turn = 1; turn <= 12; turn++) { g.context.B.bt.t = turn; g.sync({online: false}); assert.equal(g.nodes.get('autoB'), stop); }
  stop.onclick(); assert.equal(g.context.B.auto, false); assert.equal(checkpoints, 1);
  const surrender = g.nodes.get('giveup'); surrender.onclick(); assert.equal(checkpoints, 2);
  assert.equal(g.context.B.bt.end, null); surrender.onclick(); assert.equal(g.calls.finished, 1);
  assert.equal(g.calls.saved, 0);
});
