#!/usr/bin/env node
'use strict';

// Same synthetic three-person teams and seeds against two ordinary Lv5
// snapshots and the shipped fixed chairman rematch. No battle result is forced.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { fixture, source, copy } = require('./lib/league-fixture.cjs');
const { playerTeams } = require('./simulate-league.cjs');
const PROFILES = [
  { id: 'developing', name: 'SR/SSR・能力100・装備Lv2の3人', stats: 100, rarity: ['SR', 'SSR', 'SR'], wins: 25, weapon: 2, counters: false },
  { id: 'mature_ssr', name: 'SSR・能力145・装備Lv5の3人', stats: 145, rarity: ['SSR', 'SSR', 'SSR'], wins: 85, weapon: 5, counters: false },
  { id: 'max_ur', name: '最大UR170・専用装備Lv5・共通編成', stats: 170, rarity: ['UR', 'UR', 'UR'], wins: 150, weapon: 5, counters: false },
  { id: 'max_ur_counter', name: '最大UR170・部署/装備/作戦を相手に合わせた編成', stats: 170, rarity: ['UR', 'UR', 'UR'], wins: 150, weapon: 5, counters: true }
];
function rng(seed) { let state = seed >>> 0; return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; }; }
function simulate(attempts = 400) {
  const g = fixture(), SF = g.ctx.SF, rows = [];
  SF.setRng(rng(91837)); const early = SF.cpuTeam(4, 0, 'research');
  SF.setRng(rng(91837)); const mature = SF.cpuTeam(4, 30, 'research');
  const opponents = [
    { id: 'normal_era0', name: '通常Lv5・期成長なしの固定例', team: early },
    { id: 'normal_era30', name: '通常Lv5・期成長最大の固定例', team: mature },
    { id: 'chairman_rematch', name: '会長室・再戦', team: g.ctx.chairmanRematchTeam() }
  ];
  for (const profile of PROFILES) for (const opponent of opponents) {
    const team = playerTeams(SF, profile, [opponent])[0];
    let wins = 0, draws = 0, turns = 0;
    for (let attempt = 0; attempt < attempts; attempt++) {
      SF.setRng(rng(20261214 + attempt * 71));
      const battle = SF.newBattle(team, opponent.team);
      let steps = 0;
      while (!battle.end && steps++ < 400) SF.resolve(battle, SF.cpuPick(battle, 0, 4), SF.cpuPick(battle, 1, 4));
      assert.ok(battle.end && battle.t > 0 && battle.t <= 400, 'A real match must terminate');
      wins += battle.end.w === 0; draws += battle.end.w === -1; turns += battle.t;
    }
    rows.push({ profile: profile.id, name: profile.name, opponent: opponent.id, attempts, wins,
      losses: attempts - wins - draws, draws, winRate: Number((wins / attempts).toFixed(4)), averageTurns: Number((turns / attempts).toFixed(2)),
      playerAveragePower: Math.round(team.reduce((s, c) => s + SF.power(c), 0) / 3),
      opponentAveragePower: Math.round(opponent.team.reduce((s, c) => s + SF.power(c), 0) / 3) });
  }
  return { sourceSHA256: crypto.createHash('sha256').update(source).digest('hex'), seed: 20261214, normalOpponentSeed: 91837,
    attemptsPerCondition: attempts, totalBattles: attempts * rows.length,
    method: '実装のSF.newBattle / cpuPick(level4) / resolveで双方オートの単戦比較。通常Lv5は同一採用乱数から期成長0と30の固定例。再戦は実装の固定敵。自社は合成編成で、取得/育成期間やあらゆる通常Lv5の組み合わせ、手動操作を評価しない。',
    profiles: copy(PROFILES), opponents: copy(opponents), rows };
}
if (require.main === module) {
  const report = simulate();
  for (const row of report.rows) console.log(`${row.name} / ${row.opponent}: ${row.wins}/${row.attempts} (${(row.winRate * 100).toFixed(1)}%) · ${row.averageTurns}手`);
  console.log(`${report.totalBattles} actual battles, seed ${report.seed}`);
  if (process.argv.includes('--write')) {
    const output = path.join(__dirname, '..', 'docs', 'chairman-rematch-balance-20261214.json');
    fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n'); console.log(output);
  }
}
module.exports = { simulate, PROFILES };
