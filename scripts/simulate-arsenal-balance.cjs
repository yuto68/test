#!/usr/bin/env node
'use strict';

// Use the shipped SF engine and production auto player. Each experiment reuses
// the same employees on both sides and runs both seat orders with paired seeds.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {loadEngine, seedFor, play, rateInterval} = require('./simulate-battle-balance.cjs');
const ROOT = path.resolve(__dirname, '..');
const MASTER = 20261214;
const round = n => Math.round(n * 1000000) / 1000000;

function character(SF, side, index, sp, stat, item, level) {
  return {id: side + index, name: '比較社員' + index, seed: 1 + index, rar: sp === 'human' ? 'SSR' : 'UR',
    sp, gen: 'm', age0: 30, yr: 0, bt: 0, tr: 0, w: 0, l: 0, fat: 0, inj: 0, sick: 0,
    dept: ['営業部', '総務部', '開発部'][index % 3], item, weaponLv: level, tactic: 'balanced', culture: 'balanced',
    traits: SF.SPECIES[sp].tr ? [SF.SPECIES[sp].tr] : [],
    st: Object.fromEntries(SF.STATS.map(([k]) => [k, stat])),
    cap: Object.fromEntries(SF.STATS.map(([k]) => [k, 140]))};
}

function experiments(SF) {
  const cases = [];
  for (const item of SF.ITEMS.filter(it => it.id !== 'fist')) {
    cases.push({id: 'level.' + item.id, kind: 'upgrade', label: item.n + ' Lv5対Lv0',
      a: [{sp: item.exclusive || 'human', item: item.id, level: 5}],
      b: [{sp: item.exclusive || 'human', item: item.id, level: 0}]});
  }
  const benchmarks = {alien: 'fpen', fish: 'gumb', tanuki: 'fpen', robot: 'timer', tsukumogami: 'gumb'};
  for (const [sp, base] of Object.entries(benchmarks)) {
    cases.push({id: 'exclusive.' + sp, kind: 'exclusive', label: SF.IT('sig_' + sp).n + ' 対 ' + SF.IT(base).n,
      a: [{sp, item: 'sig_' + sp, level: 0}], b: [{sp, item: base, level: 0}]});
  }
  cases.push({id: 'exclusive.robot-vs-gumb', kind: 'exclusive', label: '同期バッテリー 対 高級傘',
    a: [{sp: 'robot', item: 'sig_robot', level: 0}], b: [{sp: 'robot', item: 'gumb', level: 0}]});
  const shared = [{sp: 'human', item: 'pen'}, {sp: 'human', item: 'umb'}, {sp: 'human', item: 'bag'}];
  const signature = [{sp: 'alien', item: 'sig_alien'}, {sp: 'fish', item: 'sig_fish'}, {sp: 'robot', item: 'sig_robot'}];
  for (const [key, loadout] of [['common', shared], ['signature', signature]]) {
    cases.push({id: 'team.' + key, kind: 'team-upgrade', label: key + ' 3人チーム Lv5対Lv0',
      a: loadout.map(x => ({...x, level: 5})), b: loadout.map(x => ({...x, level: 0}))});
  }
  return cases;
}

function run(bundle, condition, pairs) {
  let wins = 0, draws = 0, turns = 0, timeouts = 0, maxTurns = 0;
  const seats = [0, 0], profiles = [];
  for (const stat of [60, 90, 120]) {
    let profileWins = 0, profileDraws = 0;
    const a = condition.a.map((x, i) => character(bundle.SF, 'a', i, x.sp, stat, x.item, x.level));
    const b = condition.b.map((x, i) => character(bundle.SF, 'b', i, x.sp, stat, x.item, x.level));
    for (let pair = 0; pair < pairs; pair++) {
      const seeds = Object.fromEntries(['actionA', 'actionB', 'combat'].map(k => [k, seedFor(MASTER, condition.id, stat, pair, k)]));
      for (const seat of [0, 1]) {
        const out = play(bundle, a, b, 'auto4', 'auto4', seeds, seat);
        wins += out.win; profileWins += out.win; draws += out.draw; profileDraws += out.draw;
        turns += out.turns; timeouts += out.timeout; maxTurns = Math.max(maxTurns, out.turns); seats[seat] += out.win;
      }
    }
    profiles.push({stat, games: pairs * 2, winRate: round(profileWins / (pairs * 2)), drawRate: round(profileDraws / (pairs * 2))});
  }
  const games = pairs * 3 * 2, independentPairs = pairs * 3;
  return {...condition, games, independentPairs, wins, draws, losses: games - wins - draws,
    winRate: round(wins / games), drawRate: round(draws / games),
    scoreRate: round((wins + draws / 2) / games),
    winRate95Conservative: rateInterval(wins / games, independentPairs),
    seatWinRates: seats.map(n => round(n / (games / 2))),
    meanTurns: round(turns / games), maxTurns, timeouts, profiles};
}

function main() {
  const pairs = Number(process.argv.find(x => x.startsWith('--pairs='))?.split('=')[1] || 300);
  assert.ok(Number.isInteger(pairs) && pairs >= 1 && pairs <= 5000, 'Use --pairs=1..5000');
  const out = process.argv.find(x => x.startsWith('--out='))?.slice(6) || 'docs/arsenal-balance-20261214.json';
  const bundle = loadEngine();
  const rows = experiments(bundle.SF).map(condition => run(bundle, condition, pairs));
  const result = {schema: 1, date: '2026-12-14', masterSeed: MASTER, engineHash: bundle.hashes.engine,
    method: {pairsPerProfile: pairs, profiles: [60, 90, 120], seats: [0, 1], player: 'actual cpuPick Lv5 for both sides',
      control: 'Same basic employees, species traits, departments and tactics; only the listed weapon or level differs.',
      confidence: '95% conservative Hoeffding intervals over independent two-seat pairs, not independent games.',
      limitations: 'Controlled equal-stat auto battles, not observed players. No department advantage, promotion, extra traits or human prediction. Robot timer comparisons also change the weapon price (90 vs 20).'},
    totalGames: rows.reduce((n, x) => n + x.games, 0), rows};
  fs.mkdirSync(path.dirname(path.resolve(ROOT, out)), {recursive: true});
  fs.writeFileSync(path.resolve(ROOT, out), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({out, engineHash: result.engineHash, games: result.totalGames,
    rows: rows.map(x => ({id: x.id, winRate: x.winRate, drawRate: x.drawRate, seatWinRates: x.seatWinRates, profiles: x.profiles.map(p => p.winRate)}))}, null, 2));
}
if (require.main === module) main();
module.exports = {character, experiments, run};
