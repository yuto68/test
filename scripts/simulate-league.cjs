#!/usr/bin/env node
'use strict';

// Actual SF.newBattle / cpuPick / resolve, with fixed synthetic player rosters.
// This isolates battle difficulty; it is not a simulation of earning or training
// these employees. Both sides use the shipped highest CPU decision level.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { fixture, source, copy } = require('./lib/league-fixture.cjs');

function rng(seed) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}
const PROFILES = [
  { id: 'developing', name: '育成途中の混成9人', stats: 100, rarity: ['SR', 'SSR', 'SR'], wins: 25, weapon: 2, counters: false },
  { id: 'mature_ssr', name: 'SSR中心・能力145の9人', stats: 145, rarity: ['SSR', 'SSR', 'SSR'], wins: 85, weapon: 5, counters: false },
  { id: 'max_ur', name: 'UR全能力170・共通編成', stats: 170, rarity: ['UR', 'UR', 'UR'], wins: 150, weapon: 5, counters: false },
  { id: 'max_ur_counter', name: 'UR全能力170・相手別編成', stats: 170, rarity: ['UR', 'UR', 'UR'], wins: 150, weapon: 5, counters: true }
];
function playerTeams(SF, profile, opponents) {
  return opponents.map((opponent, round) => opponent.team.map((enemy, slot) => {
    const rar = profile.rarity[slot], sp = rar === 'UR' ? ['alien', 'fish', 'robot'][slot] : 'human';
    const dept = profile.counters ? SF.DEPT.find(d => SF.aff(d, enemy.dept) > 1) : ['営業部', '総務部', '開発部'][slot];
    const item = profile.counters ? (round === 1 ? 'gumb' : ['fpen', 'gumb', 'pc'][slot]) : rar === 'UR' ? 'sig_' + sp : ['fpen', 'gumb', 'pc'][slot];
    const stats = Math.min(profile.stats, SF.capLimit(rar));
    return { id: 'player-' + round + '-' + slot, name: '検証社員' + (round * 3 + slot + 1),
      seed: 55000 + round * 10 + slot, rar, sp, gen: slot % 2 ? 'f' : 'm', dept,
      st: Object.fromEntries(SF.STATS.map(([k]) => [k, stats])), cap: Object.fromEntries(SF.STATS.map(([k]) => [k, SF.capLimit(rar)])),
      age0: 35, yr: 0, w: profile.wins, l: 0, tr: 30, fat: 0, inj: 0, sick: 0,
      traits: [...(SF.SPECIES[sp].tr ? [SF.SPECIES[sp].tr] : []), '根性', '動体視力'],
      item, weaponLv: profile.weapon, tactic: profile.counters && round === 0 ? 'guard' : 'balanced'
    };
  }));
}
function simulate(attempts = 200) {
  const g = fixture(), SF = g.ctx.SF, rows = [];
  for (const profile of PROFILES) for (const kind of ['regional', 'deepsea', 'orbital']) {
    const opponents = g.ctx.leagueOpponents(kind), teams = playerTeams(SF, profile, opponents);
    const rounds = [0, 1, 2].map(() => ({ wins: 0, losses: 0, draws: 0, turns: 0 }));
    let cleared = 0;
    for (let attempt = 0; attempt < attempts; attempt++) {
      let wins = 0;
      for (let round = 0; round < 3; round++) {
        SF.setRng(rng(20261214 + attempt * 71 + round * 131));
        const battle = SF.newBattle(teams[round], opponents[round].team);
        let count = 0;
        while (!battle.end && count++ < 400) SF.resolve(battle, SF.cpuPick(battle, 0, 4), SF.cpuPick(battle, 1, 4));
        assert.ok(battle.end && battle.t > 0 && battle.t <= 400, 'A full battle must terminate');
        if (battle.end.w === 0) { wins++; rounds[round].wins++; }
        else if (battle.end.w === 1) rounds[round].losses++;
        else rounds[round].draws++;
        rounds[round].turns += battle.t;
      }
      if (wins >= 2) cleared++;
    }
    rows.push({ profile: profile.id, name: profile.name, tier: kind, attempts, cleared,
      clearRate: Number((cleared / attempts).toFixed(4)),
      rounds: rounds.map(r => ({ ...r, winRate: Number((r.wins / attempts).toFixed(4)), averageTurns: Number((r.turns / attempts).toFixed(2)) })),
      playerAveragePower: Math.round(teams.flat().reduce((sum, c) => sum + SF.power(c), 0) / 9),
      opponentAveragePower: Math.round(opponents.flatMap(o => o.team).reduce((sum, c) => sum + SF.power(c), 0) / 9) });
  }
  return {
    sourceSHA256: crypto.createHash('sha256').update(source).digest('hex'),
    seed: 20261214, attemptsPerCondition: attempts, conditions: rows.length,
    totalBattles: rows.length * attempts * 3,
    method: '実装のSF.newBattle / cpuPick(level4) / resolveを使用。全3試合の2勝で制覇。固定の合成編成を同一シード群で比較。獲得・育成・収支のシミュレーションではない。',
    profiles: copy(PROFILES), rows
  };
}
if (require.main === module) {
  const report = simulate();
  for (const row of report.rows) console.log(`${row.name} / ${row.tier}: ${row.cleared}/${row.attempts} (${(row.clearRate * 100).toFixed(1)}%) · rounds ${row.rounds.map(r => (r.winRate * 100).toFixed(1) + '%').join(' / ')}`);
  console.log(`${report.totalBattles} actual battles, seed ${report.seed}`);
  if (process.argv.includes('--write')) {
    const output = path.join(__dirname, '..', 'docs', 'league-balance-20261214.json');
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    console.log(output);
  }
}
module.exports = { simulate, playerTeams, PROFILES };
