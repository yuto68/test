'use strict';

// Loads the actual shipped league, engine and accounting. Browser presentation
// is substituted; combat and persistence calls remain the game's functions.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createGame } = require('../simulate-economy.cjs');
const source = fs.readFileSync(path.join(__dirname, '../..', 'salary.html'), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));
function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, 'Shipped source exists: ' + start);
  return source.slice(from, to);
}
function fixture(saved, seed = 20261214) {
  const g = createGame(seed, { neutralEvents: true, noAchievements: true, noMissions: true, noGoals: true, noLogin: true });
  if (saved) {
    for (const key of Object.keys(g.D)) delete g.D[key];
    Object.assign(g.D, copy(saved));
  } else {
    g.D.money = 10000; g.D.cleared[4] = true;
    g.D.roster = Array.from({ length: 9 }, (_, i) => Object.assign(g.ctx.SF.newChar('UR'), {
      id: 'employee-' + i, name: '社員' + (i + 1), fat: 0, inj: 0, sick: 0
    }));
    g.D.team = g.D.roster.slice(0, 3).map(c => c.id);
  }
  const storage = {}, writes = [], calls = { resumed: 0, renders: 0, messages: [] };
  Object.assign(g.ctx, {
    sv(key, data) { storage[key] = copy(data); writes.push(copy(data)); },
    vFight() {}, render() { calls.renders++; }, tab: 'battle', shownT: -1,
    resumeBusiness() { calls.resumed++; },
    toast(text) { calls.messages.push(text); },
    itTxt: id => id, conditionHTML: () => '',
    window: { scrollTo() {}, __autoT: 0 }
  });
  g.run(section('let saveHold=0;', 'const selC=') + '\n' +
    section('function teamBlockReason(', '/* フレンド対戦用チーム') + '\n' +
    section('function activeBattle()', '\n') + '\n' +
    section('const PRACTICE={', 'function startTutorial()') + '\n' +
    section('const TUT=[', 'const promoQ=[];'));
  return { ...g, storage, writes, calls };
}
function endRound(g, result = 0) {
  g.ctx.B.bt.end = { w: result };
  g.ctx.finishCPU();
}
function playRound(g) {
  let n = 0;
  while (!g.ctx.B.bt.end && n++ < 400) g.ctx.choose(g.ctx.SF.cpuPick(g.ctx.B.bt, 0, 4));
  assert.ok(g.ctx.B.bt.end, 'Shipped league round reaches a real result');
  return g.ctx.B.bt.end.w;
}
module.exports = { fixture, endRound, playRound, section, source, copy };
