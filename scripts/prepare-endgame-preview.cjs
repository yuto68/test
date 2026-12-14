#!/usr/bin/env node
'use strict';
// Only the isolated docs/endgame-preview.html page reads this synthetic company.
const fs = require('node:fs');
const path = require('node:path');
const { createGame } = require('./simulate-economy.cjs');
const g = createGame(20261214, { noLogin: true, noAchievements: true, noMissions: true, noGoals: true });
const SF = g.ctx.SF;
const species = ['alien', 'fish', 'tanuki', 'robot', 'tsukumogami'];
g.D.roster = Array.from({ length: 9 }, (_, i) => {
  const c = SF.newChar('UR'), sp = species[i % species.length];
  Object.assign(c, { id: 'preview-employee-' + i, name: '検証社員' + (i + 1), sp,
    dept: SF.DEPT[i % SF.DEPT.length], w: 90, l: 0, age0: 28, yr: 0, fat: 0, inj: 0, sick: 0,
    item: 'sig_' + sp, weaponLv: 5, tactic: ['balanced', 'assault', 'guard'][i % 3],
    tr: 30, lock: true, traits: [SF.SPECIES[sp].tr].filter(Boolean) });
  for (const [key] of SF.STATS) { c.st[key] = 165; c.cap[key] = SF.capLimit(c); }
  return c;
});
Object.assign(g.D, {
  co: { body: '終盤テスト', kabu: 'pre', boss: 'テスト社長' },
  money: 100000, score: 50000, games: 300, tutDone: true, first: false, free10: false,
  team: g.D.roster.slice(0, 3).map(c => c.id), sel: g.D.roster[0].id,
  sound: false, bgm: false, vib: false, tab: 'home', autoPref: false,
  cleared: { 0: true, 1: true, 2: true, 3: true, 4: true },
  fac: { cafe: 3, nap: 3, gym: 3, ken: 3, pr: 3, hq: 3 }, mega: { ipo: 1, tower: 1, world: 1 },
  ended: 'world', tot: { games: 300, w: 250, l: 50, best: 20 },
  per: { n: 31, games: 0, sales: 0, spend: 0, inv: 0, w: 0, l: 0, ev: 'none', policy: 'sales', policyChosen: true },
  league: { version: 1, seq: 0, formations: [0, 1, 2].map(i => g.D.roster.slice(i * 3, i * 3 + 3).map(c => c.id)), registered: {}, cleared: {}, run: null },
  weaponLevels: Object.fromEntries(SF.ITEMS.filter(it => it.id !== 'fist').map(it => [it.id, 5])),
  items: Object.fromEntries(SF.ITEMS.filter(it => it.id !== 'fist').map(it => [it.id, 3]))
});
// The browser runs the real achievement check on first render. Record only the
// achievements this synthetic company has already earned, using the shipped
// predicates, so their historical rewards do not alter the advertised budget.
g.ctx.dexScan();
g.run('D.ach = Object.fromEntries(ACH.filter(([, , , , ok]) => ok()).map(([id]) => [id, D.per.n]));');
const dir = path.join(__dirname, '..', 'docs', 'fixtures'); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'endgame-company-20261214.json'), JSON.stringify(g.D, null, 2) + '\n');
console.log('Prepared isolated endgame preview fixture: 9 employees; no player data copied.');
