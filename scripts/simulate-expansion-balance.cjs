#!/usr/bin/env node
'use strict';

// Experimental fixtures/controllers only. Damage, skills, traits, recruitment,
// training, shops, settlement and salaries all execute the shipped functions.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { loadEngine, seeded, seedFor, trainTo, starter, rateInterval } = require('./simulate-battle-balance.cjs');
const { createGame } = require('./simulate-economy.cjs');
const ROOT = path.resolve(__dirname, '..');
const clone = value => JSON.parse(JSON.stringify(value));
const round = value => Math.round(value * 1e6) / 1e6;
const mean = values => values.reduce((a, b) => a + b, 0) / values.length;
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const REASONS = ['file', 'pinch', 'last-focus', 'battery', 'item-care', 'timer-ready', 'timer-hit', 'timer-swap'];
const CULTURES = ['balanced', 'bureaucracy', 'deadline', 'research'];
function describe(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  return { min: sorted[0], p10: sorted[Math.floor((sorted.length - 1) * .1)], median: sorted[Math.floor((sorted.length - 1) * .5)],
    p90: sorted[Math.floor((sorted.length - 1) * .9)], max: sorted.at(-1), mean: round(mean(sorted)) };
}
function fixed(id, {stat = 60, item = 'fist', sp = 'human', traits = [], culture = 'balanced', dept = '営業部'} = {}) {
  return {id, name: id, rar: 'UR', sp, traits: traits.slice(), item, culture, dept, gen: 'm', seed: 1, age0: 28,
    yr: 0, tr: 0, bt: 0, w: 0, l: 0, fat: 0, inj: 0, sick: 0,
    st: Object.fromEntries(['pow', 'spd', 'sta', 'tec', 'ref', 'tgh'].map(k => [k, stat])),
    cap: Object.fromEntries(['pow', 'spd', 'sta', 'tec', 'ref', 'tgh'].map(k => [k, 130]))};
}
const team = (prefix, size, options) => Array.from({length: size}, (_, i) => fixed(prefix + ':' + i, options));
function policy(SF, bt, side, key, random) {
  const me = SF.cur(bt, side), op = SF.cur(bt, 1 - side), valid = SF.valid(me), skill = SF.skillOf(me);
  if (key === 'one') return me.ch ? 'A' : 'T';
  if (key === 'jab') return valid.includes('X') ? 'X' : 'T';
  if (key === 'random') return valid[Math.floor(random() * valid.length)];
  if (key === 'skill') return valid.includes('X') ? 'X' : valid.includes('T') ? 'T' : 'A';
  if (key === 'relay') {
    if (bt.t === 0) return 'T';
    if (bt.t === 1 && SF.swaps(bt, side).includes('S1')) return 'S1';
  }
  if (key === 'prepare') {
    if (me.timerDue) return SF.skillOf(op).brk && op.ch > 0 && me.ch > 0 ? 'A' : 'G';
    if (me.ch >= 2) return 'A';
    if (me.ch && op.ch) return 'A';
    if (skill.charge && valid.includes('X')) return 'X';
    return 'T';
  }
  return SF.cpuPick(bt, side, key.startsWith('cpu') ? Number(key.slice(3)) : 4);
}
function play(bundle, fixture, scenario, seeds, seat) {
  const {SF} = bundle, aRandom = seeded(seeds.a), bRandom = seeded(seeds.b), combat = seeded(seeds.combat);
  const bt = seat === 0 ? SF.newBattle(fixture.a, fixture.b) : SF.newBattle(fixture.b, fixture.a);
  if (scenario.setup) scenario.setup(bt, seat);
  const actions = {T: 0, A: 0, G: 0, X: 0, S: 0};
  while (!bt.end && bt.t < 400) {
    bundle.setRandom(aRandom); const a = policy(SF, bt, seat, scenario.policyA, aRandom);
    bundle.setRandom(bRandom); const b = policy(SF, bt, 1 - seat, scenario.policyB, bRandom);
    actions[a[0]]++;
    bundle.setRandom(combat); SF.resolve(bt, seat === 0 ? a : b, seat === 0 ? b : a);
    for (const row of bt.teams) for (const F of row) {
      assert.ok(Number.isFinite(F.ch) && F.ch >= 0 && F.ch <= F.cmax, 'Charge must remain bounded');
      assert.ok(Number.isFinite(F.hp) && F.hp >= 0 && F.hp <= F.hpMax, 'Health must remain bounded');
    }
  }
  assert.ok(bt.end && [-1, 0, 1].includes(bt.end.w), 'Battle must terminate');
  const ev = bt.log.flatMap(row => row.ev), own = ev.filter(e => e.side === seat);
  const counts = Object.fromEntries(REASONS.map(reason => [reason, own.filter(e => e.reason === reason).length]));
  assert.ok(counts.file <= 1 && counts.pinch <= 1, 'First-swap effects must not repeat');
  for (const reason of ['last-focus', 'battery', 'item-care']) assert.ok(counts[reason] <= fixture.a.length);
  return {win: Number(bt.end.w === seat), draw: Number(bt.end.w === -1), turns: bt.t, actions, counts,
    timeout: Number(ev.some(e => String(e.txt || '').includes('時間切れ')))};
}
function forcedSpecies(bundle, random, sp, id, trainings, item) {
  const {SF} = bundle; let first = true;
  bundle.setRandom(() => first ? (first = false, (SF.UR_SPECIES.indexOf(sp) + .5) / SF.UR_SPECIES.length) : random());
  const c = SF.newChar('UR'); assert.equal(c.sp, sp); c.id = id; c.item = item;
  bundle.setRandom(random); const training = trainTo(SF, c, trainings);
  return {c, cost: training.cost};
}
function scenarios() {
  const out = [];
  const add = (group, id, conditions, build, policyA = 'auto', policyB = 'auto', setup) => out.push({group, id, conditions, build, policyA, policyB, setup});
  for (const stat of [30, 60, 100]) for (const item of ['file', 'timer']) for (const other of ['umb', 'pc']) {
    add('items', `items.${item}-${other}.stat${stat}.auto`, {stat, itemA: item, itemB: other, teamSize: 1}, () => ({a: team('a', 1, {stat, item}), b: team('b', 1, {stat, item: other})}));
  }
  for (const policyB of ['auto', 'one', 'skill', 'jab']) for (const item of ['timer', 'pc']) {
    add('items', `items.${item}.prepare-vs-${policyB}`, {stat: 60, itemA: item, itemB: policyB === 'jab' ? 'pen' : 'pc', teamSize: 1},
      () => ({a: team('a', 1, {item}), b: team('b', 1, {item: policyB === 'jab' ? 'pen' : 'pc'})}), 'prepare', policyB);
  }
  add('items', 'items.file.relay-vs-umb', {stat: 60, itemA: 'file', itemB: 'umb', teamSize: 3, firstSwap: 'Both T then S1'},
    () => ({a: team('a', 3, {item: 'file'}), b: team('b', 3, {item: 'umb'})}), 'relay', 'relay');
  add('items', 'items.file.effect-only', {stat: 60, itemA: 'file', itemB: 'file', teamSize: 3, control: 'B first-swap effect already used'},
    () => ({a: team('a', 3, {item: 'file'}), b: team('b', 3, {item: 'file'})}), 'relay', 'relay', (bt, seat) => {bt.swapCount[1 - seat] = 1;});
  for (const item of ['pen', 'umb', 'pc']) for (const action of ['auto', 'relay']) {
    add('traits', `traits.pinch.${item}.${action}`, {stat: 60, item, teamSize: 3, trait: '代打の切り札', traitSide: 'A'},
      () => ({a: team('a', 3, {item, traits: ['代打の切り札']}), b: team('b', 3, {item})}), action, action);
  }
  for (const action of ['auto', 'skill']) for (const lastOnly of [false, true]) for (const guts of [false, true]) {
    add('traits', `traits.last-focus.${action}.${lastOnly ? 'last-only' : 'full'}.${guts ? 'guts' : 'plain'}`,
      {stat: 60, item: 'umb', teamSize: 3, lastOnly, sharedGuts: guts, traitSide: 'A'},
      () => ({a: team('a', 3, {item: 'umb', traits: ['土壇場の集中', ...(guts ? ['根性'] : [])]}),
        b: team('b', 3, {item: 'umb', traits: guts ? ['根性'] : []})}), action, action,
      lastOnly ? bt => {for (const [side, row] of bt.teams.entries()) {row[0].hp = row[1].hp = 0; bt.act[side] = 2; row[2].lastSolo = true; row[2].ch = 1;}} : null);
  }
  for (const sp of ['robot', 'tsukumogami']) for (const old of ['alien', 'fish', 'tanuki']) for (const item of ['umb', 'pc', 'timer']) {
    add('species', `species.controlled.${sp}-${old}.${item}`, {stat: 60, item, speciesA: sp, speciesB: old, inheritedTraits: false, teamSize: 1}, bundle => ({
      a: team('a', 1, {sp, item, traits: [bundle.SF.SPECIES[sp].tr]}), b: team('b', 1, {sp: old, item, traits: [bundle.SF.SPECIES[old].tr]})}));
  }
  for (const sp of ['robot', 'tsukumogami']) for (const trains of [0, 30]) {
    add('species', `species.generated.${sp}-oldmix.train${trains}`, {speciesA: sp, speciesB: 'Uniform old three', item: 'pc', paidTrainings: trains, generation: 'Same non-species random stream', teamSize: 1}, (bundle, seed, pair) => {
      const key = seedFor(seed, 'species-generation', pair), other = ['alien', 'fish', 'tanuki'][pair % 3];
      const a = forcedSpecies(bundle, seeded(key), sp, 'a', trains, 'pc'), b = forcedSpecies(bundle, seeded(key), other, 'b', trains, 'pc');
      return {a: [a.c], b: [b.c], trainingA: a.cost, trainingB: b.cost};
    });
  }
  for (const lv of [0, 2, 4]) for (const style of CULTURES.slice(1)) {
    add('cultures', `cultures.${style}.lv${lv + 1}.same-team`, {cultureA: style, cultureB: 'balanced', cpuLevel: lv + 1, era: 0, abilities: 'Same exact generated team'}, (bundle, seed, pair) => {
      bundle.setRandom(seeded(seedFor(seed, 'culture-team', lv, pair)));
      const a = bundle.SF.cpuTeam(lv, 0, style), b = clone(a);
      a.forEach((c, i) => c.id = 'a:' + i); b.forEach((c, i) => {c.id = 'b:' + i; c.culture = 'balanced';});
      return {a, b};
    }, 'cpu' + lv, 'cpu' + lv);
  }
  for (const level of [0, 1, 2]) for (const style of CULTURES) {
    add('intro', `intro.starter10.lv${level + 1}.${style}`, {starter: 'Actual free10, top3 SF.power, each10 paid trainings', cpuLevel: level + 1, era: 0, culture: style}, (bundle, seed, pair) => {
      const a = starter(bundle, seed, pair, 10);
      bundle.setRandom(seeded(seedFor(seed, 'intro-rival', level, pair)));
      return {a: a.team, b: bundle.SF.cpuTeam(level, 0, style), trainingA: a.training.cost};
    }, 'auto', 'cpu' + level);
  }
  return out;
}
function runCell(bundle, scenario, options) {
  let wins = 0, draws = 0, turns = 0, timeout = 0;
  const counts = Object.fromEntries(REASONS.map(key => [key, 0])), actions = {T: 0, A: 0, G: 0, X: 0, S: 0}, trainingA = [], trainingB = [];
  for (let pair = 0; pair < options.pairs; pair++) {
    const fixture = scenario.build(bundle, options.seed, pair);
    trainingA.push(fixture.trainingA || 0); trainingB.push(fixture.trainingB || 0);
    const seeds = {a: seedFor(options.seed, 'action-a', pair), b: seedFor(options.seed, 'action-b', pair), combat: seedFor(options.seed, 'combat', pair)};
    for (const seat of [0, 1]) {
      const r = play(bundle, fixture, scenario, seeds, seat); wins += r.win; draws += r.draw; turns += r.turns; timeout += r.timeout;
      for (const key of REASONS) counts[key] += r.counts[key];
      for (const key of Object.keys(actions)) actions[key] += r.actions[key];
    }
  }
  const games = options.pairs * 2, score = (wins + draws * .5) / games;
  return {id: scenario.id, group: scenario.group, conditions: scenario.conditions, policyA: scenario.policyA, policyB: scenario.policyB,
    pairs: options.pairs, games, wins, draws, losses: games - wins - draws, winRate: round(wins / games), winRate95: rateInterval(wins / games, options.pairs),
    score: round(score), score95: rateInterval(score, options.pairs), meanTurns: round(turns / games), timeoutRate: round(timeout / games),
    meanActivationsA: Object.fromEntries(REASONS.map(key => [key, round(counts[key] / games)])),
    actionFractionsA: Object.fromEntries(Object.entries(actions).map(([key, value]) => [key, round(value / turns)])),
    trainingCostA: describe(trainingA), trainingCostB: describe(trainingB)};
}
function economy(samples, seed) {
  const results = [];
  for (const item of ['pen', 'file', 'timer', 'pc']) for (const actual of [false, true]) {
    const rows = [];
    for (let i = 0; i < samples; i++) {
      const g = createGame(seed + i, {neutralEvents: true}); g.open(); g.ctx.choosePolicy('balanced');
      const before = g.D.money, ledgerBefore = g.D.per.spend; g.kit(item); const spent = g.D.per.spend - ledgerBefore, netSpent = before - g.D.money;
      g.train(10); const opening = g.D.money; let wins = 0, totalTurns = 0;
      for (let period = 0; period < 3; period++) {
        if (period) {g.ctx.choosePolicy('balanced'); g.train(3);}
        for (let game = 0; game < 10; game++) {const r = g.battle(false, 0, false, actual); wins += Number(r.won); totalTurns += r.turns;}
        assert.equal(g.D.per.games, 0); assert.equal(g.D.pendingRetire.length, 0); g.D.lastKessan = null;
      }
      rows.push({seed: seed + i, startingKitCost: spent, netKitSpendingAfterRewards: netSpent, cashAfterKitAndTraining: opening, minCash: g.metrics.minCash, endingCash: g.D.money,
        trainings: g.metrics.trainingSessions, wins, meanTurns: actual ? totalTurns / 30 : null, debt: g.D.red || 0, paidHires: g.metrics.paidHires});
      assert.ok(g.metrics.minCash >= 0 && g.D.team.length > 0);
    }
    results.push({item, outcomeModel: actual ? 'Actual auto vs period-fixed CPU Lv1, 30 matches' : 'Exactly zero wins in 30 matches; sensitivity floor, not a forecast',
      independentCampaigns: samples, periods: 3, meanKitCost: round(mean(rows.map(r => r.startingKitCost))), meanNetKitSpendingAfterRewards: round(mean(rows.map(r => r.netKitSpendingAfterRewards))),
      cashAfterKitAndTraining: describe(rows.map(r => r.cashAfterKitAndTraining)), minCash: describe(rows.map(r => r.minCash)), endingCash: describe(rows.map(r => r.endingCash)),
      paidTrainingSessions: describe(rows.map(r => r.trainings)), winFraction: actual ? describe(rows.map(r => r.wins / 30)) : null,
      repeatedRedFraction: rows.filter(r => r.debt >= 2).length / samples, raw: rows});
  }
  return results;
}
function parseArgs(args) {
  const options = {seed: 20261214, pairs: 1000, economySamples: 32, filter: null, out: 'docs/expansion-balance-20261214.json'};
  for (let i = 0; i < args.length; i++) {
    const name = args[i]; if (name === '--help') return {help: true};
    if (!['--seed', '--pairs', '--economy-samples', '--filter', '--out'].includes(name)) throw new Error('Unknown argument ' + name);
    const value = args[++i]; if (!value || value.startsWith('--')) throw new Error('Missing value for ' + name);
    if (['--seed', '--pairs', '--economy-samples'].includes(name)) {
      if (!/^\d+$/.test(value)) throw new Error(name + ' must be an integer');
      options[name === '--economy-samples' ? 'economySamples' : name.slice(2)] = Number(value);
    } else options[name.slice(2)] = value;
  }
  if (!Number.isSafeInteger(options.seed) || options.seed > 0xffffffff) throw new Error('Seed must be 0..4294967295');
  if (!Number.isInteger(options.pairs) || options.pairs < 1 || options.pairs > 10000) throw new Error('Pairs must be 1..10000');
  if (!Number.isInteger(options.economySamples) || options.economySamples < 0 || options.economySamples > 256) throw new Error('Economy samples must be 0..256');
  if (options.filter) new RegExp(options.filter);
  if (options.out === '-') throw new Error('Output must be a file path');
  return options;
}
function main(args) {
  const options = parseArgs(args);
  if (options.help) {process.stdout.write('node scripts/simulate-expansion-balance.cjs [--pairs 1000] [--economy-samples 32] [--seed 20261214] [--filter REGEX] [--out FILE]\n'); return;}
  const bundle = loadEngine(), list = scenarios().filter(s => !options.filter || new RegExp(options.filter).test(s.id));
  assert.ok(list.length, 'Filter must select at least one scenario');
  const result = {schema: 1, complete: false, generatedAt: new Date().toISOString(), runtime: {node: process.version}, source: {file: 'salary.html', hashes: bundle.hashes, script: hash(fs.readFileSync(__filename))},
    experiment: {seed: options.seed, pairsPerCell: options.pairs, expectedCells: list.length, expectedGames: list.length * options.pairs * 2,
      prng: 'Mulberry32, FNV-1a-derived role-specific streams; seat reversal holds teams and stream seeds fixed',
      intervals: 'Pointwise 95% Hoeffding bounds on independent pair means; margin sqrt(log(40)/(2*pairs)). Seats within a pair are correlated, not two independent samples. Bounds are not simultaneous across cells.',
      outcome: 'Win rate counts wins only. Score gives draws 0.5. Neither excludes draws.',
      limits: ['Simulated controllers are not measured human strategies.', 'No claim of optimal play or universal item ranking.', 'Campaign reports include actual recruitment/training/shop/settlement/salaries; no extra hires, no OJT, no random drops, no repeated daily login, neutral period events, no retirement within three periods.', 'Controlled species cells equalize ability values; generated cells retain actual species ability modifiers and initial human traits.', 'The same seeds across cells create correlated comparisons. Differences between cells do not have a separate independent-sample confidence interval.']}, results: []};
  const filename = path.resolve(ROOT, options.out), checkpoint = () => {fs.mkdirSync(path.dirname(filename), {recursive: true}); fs.writeFileSync(filename + '.tmp', JSON.stringify(result) + '\n'); fs.renameSync(filename + '.tmp', filename);};
  const started = Date.now();
  for (const scenario of list) {const row = runCell(bundle, scenario, options); result.results.push(row); checkpoint(); process.stderr.write(`[${result.results.length}/${list.length}] ${row.id}: W${(row.winRate * 100).toFixed(2)} D${(row.draws / row.games * 100).toFixed(2)} ${(row.meanTurns).toFixed(1)} turns\n`);}
  if (options.economySamples) {process.stderr.write('Running actual economic campaigns and zero-win sensitivity cases...\n'); result.economy = economy(options.economySamples, options.seed);}
  result.complete = true; result.elapsedSeconds = round((Date.now() - started) / 1000); result.resultsSha256 = hash(JSON.stringify(result.results)); checkpoint();
  process.stdout.write(JSON.stringify({file: filename, cells: result.results.length, battles: result.results.reduce((n, r) => n + r.games, 0), campaigns: (result.economy || []).reduce((n, r) => n + r.independentCampaigns, 0), seconds: result.elapsedSeconds}) + '\n');
}
module.exports = {parseArgs, scenarios, runCell, economy};
if (require.main === module) {try {main(process.argv.slice(2));} catch (error) {process.stderr.write(error.stack + '\n'); process.exitCode = 1;}}
