#!/usr/bin/env node
'use strict';

// Execute the shipped growth and combat engine. Fixtures at full development
// isolate the proposed ceilings; they do not model the cost of reaching them.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {seeded, seedFor, trainTo, runScenario} = require('./simulate-battle-balance.cjs');
const ROOT = path.resolve(__dirname, '..');
const BASE = '76623b20a8050ff8730464cce54f47d1839b895f';
const KEYS = ['pow', 'spd', 'sta', 'tec', 'ref', 'tgh'];
const clone = value => JSON.parse(JSON.stringify(value));
const round = value => Math.round(value * 1e6) / 1e6;
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
function describe(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  return {min: sorted[0], median: sorted[Math.floor((sorted.length - 1) * .5)],
    p90: sorted[Math.floor((sorted.length - 1) * .9)], max: sorted.at(-1), mean: round(mean(values))};
}

function loadSource(source) {
  const from = source.indexOf('const SF=(()=>{'), to = source.indexOf('if(typeof module!==', from);
  assert.ok(from >= 0 && to > from, 'Actual SF engine boundaries exist');
  const engine = source.slice(from, to), math = Object.create(Math);
  math.random = () => { throw new Error('Unseeded Math.random call'); };
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [1797206400000])); }
    static now() { return 1797206400000; }
  }
  const context = vm.createContext({Math: math, Date: FixedDate});
  vm.runInContext(engine + '\nglobalThis.SF=SF;', context, {timeout: 2000});
  return {SF: context.SF, setRandom: random => {context.SF.setRng(random); math.random = random;},
    hashes: {source: hash(source), engine: hash(engine)}};
}

function fixture(id, {rar = 'N', stat = 50, cap = 100, traits = [], item = 'fist', w = 0} = {}) {
  return {id, name: id, rar, sp: 'human', gen: 'm', seed: 1, age0: 28,
    yr: 0, tr: 0, bt: 0, fat: 0, inj: 0, sick: 0, w, l: 0,
    item, traits: traits.slice(), dept: '営業部',
    st: Object.fromEntries(KEYS.map(k => [k, stat])),
    cap: Object.fromEntries(KEYS.map(k => [k, cap]))};
}

function earlyParity(baseline, current, options) {
  let recruits = 0, trainings = 0, cpus = 0;
  const rows = [];
  const canonical = c => {const copy = clone(c); delete copy.nomiCount; return copy;};
  for (const rar of ['N', 'R', 'SR', 'SSR', 'UR']) {
    const totals = [], costs = [], caps = [];
    for (let i = 0; i < options.samples; i++) {
      const key = seedFor(options.seed, 'parity-recruit', rar, i);
      baseline.setRandom(seeded(key)); current.setRandom(seeded(key));
      const a = baseline.SF.newChar(rar), b = current.SF.newChar(rar);
      assert.deepEqual(canonical(a), canonical(b), 'Fresh recruitment distribution cannot change'); recruits++;
      const training = seedFor(options.seed, 'parity-training', rar, i);
      baseline.setRandom(seeded(training)); current.setRandom(seeded(training));
      const ta = trainTo(baseline.SF, a, 30), tb = trainTo(current.SF, b, 30);
      assert.deepEqual(canonical(a), canonical(b), 'Ordinary 30-session development stays unchanged');
      assert.deepEqual(ta, tb); trainings += tb.trainings;
      totals.push(KEYS.reduce((sum, k) => sum + b.st[k], 0));
      costs.push(tb.cost); caps.push(KEYS.reduce((sum, k) => sum + b.cap[k], 0) / KEYS.length);
    }
    rows.push({rarity: rar, employees: options.samples, trainedStatTotal: describe(totals),
      trainingCost: describe(costs), initialMeanStatCap: describe(caps)});
  }
  for (const level of [0, 1, 2, 3, 4]) for (const era of [0, 30]) for (let i = 0; i < options.samples; i++) {
    const key = seedFor(options.seed, 'parity-cpu', level, era, i);
    baseline.setRandom(seeded(key)); current.setRandom(seeded(key));
    assert.deepEqual(Array.from(baseline.SF.cpuTeam(level, era), canonical), Array.from(current.SF.cpuTeam(level, era), canonical),
      'CPU generation is unchanged');
    cpus++;
  }
  return {recruitsCompared: recruits, paidTrainingsCompared: trainings, cpuTeamsCompared: cpus, equal: true, byRarity: rows};
}

function drinkingSample(bundle, options, employeeId) {
  const {SF} = bundle, random = seeded(seedFor(options.seed, 'drinking', employeeId));
  bundle.setRandom(random);
  const c = fixture('social:' + employeeId), before = clone(c);
  let accepted = 0, grossMoney = 0, gain = 0, spent = 0;
  for (let i = 0; i < options.attempts; i++) {
    const result = SF.train(c, 'nomi');
    if (result.err) continue;
    accepted++; grossMoney += result.money || 0; spent += SF.MENU.nomi.cost;
    gain += Object.values(result.gain || {}).reduce((sum, value) => sum + value, 0);
  }
  return {attempts: options.attempts, accepted, rejected: options.attempts - accepted,
    trainingSlotsUsed: c.tr - before.tr, grossMoney, spent, netMoney: grossMoney - spent,
    statGain: round(gain), traitsAdded: c.traits.length - before.traits.length,
    appItemRollOpportunities: accepted, expectedAppItemDrops: round(accepted * .015)};
}

function drinking(baseline, current, options) {
  const summarize = rows => Object.fromEntries(Object.keys(rows[0]).map(k => [k, describe(rows.map(row => row[k]))]));
  const a = [], b = [];
  for (let i = 0; i < options.samples; i++) {
    a.push(drinkingSample(baseline, options, i)); b.push(drinkingSample(current, options, i));
  }
  for (const r of b) {
    assert.equal(r.accepted, 3); assert.equal(r.trainingSlotsUsed, 3);
    assert.ok(r.statGain <= 9 && r.grossMoney <= 45 && r.traitsAdded <= 3);
  }
  return {employeesPerVersion: options.samples, attemptsPerEmployee: options.attempts,
    conditions: 'Start with 50/100 in all stats, no traits, full health, no facilities or policy. No spending gate, to isolate the SF.train exploit.',
    caveat: 'Application item drops are not executed; only successful-action opportunities and their 1.5% expected count are recorded. Currency affordability is not a campaign forecast.',
    baseline: summarize(a), current: summarize(b)};
}

function fullyDeveloped(bundle, prefix, rarity, size = 3, capOverride) {
  const ceiling = capOverride || bundle.SF.capLimit(rarity);
  const donors = fixture('donor', {stat: 80, cap: 100});
  return Array.from({length: size}, (_, i) => {
    const c = fixture(prefix + ':' + i, {rar: rarity, stat: 100, cap: 120,
      traits: ['怪力', '根性', '強運'], item: 'pc', w: 60});
    if (capOverride) {
      for (const k of KEYS) c.st[k] = c.cap[k] = ceiling;
    } else {
      for (let n = 0; n < 30; n++) bundle.SF.inherit(donors, c);
      for (const k of KEYS) assert.equal(c.st[k], ceiling, 'Fixture really reaches the shipped rarity cap');
    }
    return c;
  });
}

function scenarios() {
  const results = [];
  const add = (group, id, params, build, policyB = 'auto4') => results.push({group, id, params, build, policyA: 'auto4', policyB});
  for (const size of [1, 3]) for (const [a, b] of [['SR', 'N'], ['SSR', 'SR'], ['UR', 'SSR'], ['UR', 'N'], ['SSR', 'N']]) {
    add('ceiling', `ceiling.${a}-${b}.size${size}`, {rarityA: a, rarityB: b, size, item: 'pc', wins: 60,
      species: 'Human for both (isolates stat caps); three identical human traits'}, bundle => ({
      a: fullyDeveloped(bundle, 'a', a, size), b: fullyDeveloped(bundle, 'b', b, size)}));
  }
  // A narrower and wider cap step are explicit counterfactuals for comparison.
  for (const [a, b] of [[150, 140], [160, 150], [180, 160]]) {
    add('candidate', `candidate.${a}-${b}.size3`, {capA: a, capB: b, size: 3, item: 'pc', wins: 60,
      counterfactual: true}, bundle => ({
      a: fullyDeveloped(bundle, 'a', 'UR', 3, a), b: fullyDeveloped(bundle, 'b', 'SSR', 3, b)}));
  }
  for (const rar of ['N', 'SR', 'SSR', 'UR']) for (const era of [0, 30]) {
    add('cpu', `cpu.max-${rar}.lv5.era${era}`, {playerRarity: rar, size: 3, item: 'pc', wins: 60,
      playerSpecies: 'Human; three identical human traits', level: 5, era}, (bundle, seed, pair) => {
      const a = fullyDeveloped(bundle, 'a', rar);
      bundle.setRandom(seeded(seedFor(seed, 'rival', era, pair)));
      const b = bundle.SF.cpuTeam(4, era); b.forEach((c, i) => c.id = 'b:' + i);
      return {a, b};
    });
  }
  return results;
}

function parseArgs(args) {
  const options = {seed: 20261214, pairs: 1000, samples: 256, attempts: 10000,
    baseline: BASE, out: 'docs/growth-balance-20261214.json'};
  for (let i = 0; i < args.length; i++) {
    const key = args[i]; if (key === '--help') return {help: true};
    if (!['--seed', '--pairs', '--samples', '--attempts', '--baseline', '--out'].includes(key)) throw new Error('Unknown argument ' + key);
    const value = args[++i]; if (!value || value.startsWith('--')) throw new Error('Missing value for ' + key);
    if (['--seed', '--pairs', '--samples', '--attempts'].includes(key)) {
      if (!/^\d+$/.test(value)) throw new Error(key + ' must be an integer');
      options[key.slice(2)] = Number(value);
    } else options[key.slice(2)] = value;
  }
  assert.ok(Number.isSafeInteger(options.seed) && options.seed <= 0xffffffff);
  for (const key of ['pairs', 'samples', 'attempts']) assert.ok(Number.isSafeInteger(options[key]) && options[key] > 0 && options[key] <= 100000);
  assert.ok(options.attempts >= 3);
  assert.match(options.baseline, /^[a-f0-9]{7,40}$/);
  return options;
}

function main(args) {
  const options = parseArgs(args);
  if (options.help) {process.stdout.write('node scripts/simulate-growth-balance.cjs [--seed N] [--pairs N] [--samples N] [--attempts N] [--baseline SHA] [--out PATH]\n'); return;}
  const source = fs.readFileSync(path.join(ROOT, 'salary.html'), 'utf8');
  const baselineSource = execFileSync('git', ['show', options.baseline + ':salary.html'], {cwd: ROOT, encoding: 'utf8', maxBuffer: 4e6});
  const baseline = loadSource(baselineSource), current = loadSource(source), out = path.resolve(ROOT, options.out);
  const output = {complete: false, date: '2026-12-14', options, baselineCommit: options.baseline,
    hashes: {baseline: baseline.hashes, current: current.hashes, script: hash(fs.readFileSync(__filename))},
    rarityCeilings: clone(current.SF.RAR_CAP), assumptions: [
      'Each combat pair reuses its teams and role-specific RNG streams with seats reversed.',
      '95% intervals use independent pairs, not twice as many independent games.',
      'Full-cap fixtures isolate ability ceilings, with equal human species, PC equipment, traits, and titles.',
      'Full-cap fixtures do not estimate recruitment spending, donor availability, career duration, or player win rates.',
      'Candidate rows are synthetic stat ceilings, not released growth rules.'
    ], results: []};
  const checkpoint = () => {fs.mkdirSync(path.dirname(out), {recursive: true}); fs.writeFileSync(out, JSON.stringify(output, null, 2) + '\n');};
  output.earlyParity = earlyParity(baseline, current, options);
  process.stderr.write('Verified unchanged initial recruitment, regular 30-session growth and all CPU levels.\n');
  output.drinking = drinking(baseline, current, options);
  checkpoint();
  process.stderr.write('Verified drinking limits across repeated fixed-seed actions.\n');
  const cells = scenarios();
  for (const scenario of cells) {
    const row = runScenario(current, scenario, options); output.results.push(row); checkpoint();
    process.stderr.write(`[${output.results.length}/${cells.length}] ${row.id}: W ${(100 * row.winRate).toFixed(2)}%, D ${(100 * row.drawRate).toFixed(2)}%\n`);
  }
  output.complete = true;
  output.games = output.results.reduce((sum, row) => sum + row.games, 0);
  output.resultsSha256 = hash(JSON.stringify({parity: output.earlyParity, drinking: output.drinking, results: output.results}));
  checkpoint();
  process.stdout.write(JSON.stringify({file: path.relative(ROOT, out), cells: cells.length, games: output.games,
    resultsSha256: output.resultsSha256}) + '\n');
}

module.exports = {loadSource, fixture, earlyParity, drinking, scenarios, parseArgs};
if (require.main === module) {
  try {main(process.argv.slice(2));}
  catch (error) {process.stderr.write(error.stack + '\n'); process.exitCode = 1;}
}
