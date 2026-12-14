#!/usr/bin/env node
'use strict';

// Run the shipped SF engine; this file contains experimental conditions and
// agents, not a second implementation of the game's damage or training rules.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_OUT = 'docs/battle-balance-20261214.json';
const GROUPS = ['cpu', 'tactics', 'rarity', 'extremes', 'progression', 'counterplay', 'bench'];
const BASE_GROUPS = ['cpu', 'tactics', 'rarity', 'extremes'];
const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
const clone = value => JSON.parse(JSON.stringify(value));
const round = value => Math.round(value * 1e6) / 1e6;

// Mulberry32. Each independent pair has separately derived generation, action,
// and combat streams. The two seat orders reuse the same streams by team role.
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
function seedFor(master, ...parts) {
  let value = (2166136261 ^ master) >>> 0;
  for (const char of parts.join('\u001f')) {
    value ^= char.codePointAt(0);
    value = Math.imul(value, 16777619) >>> 0;
  }
  return value;
}

function loadEngine(filename = path.join(ROOT, 'salary.html')) {
  const source = fs.readFileSync(filename, 'utf8');
  const start = source.indexOf('const SF=(()=>{');
  const end = source.indexOf('if(typeof module!==', start);
  assert.ok(start >= 0 && end > start, 'SF engine boundaries were not found');
  const engineSource = source.slice(start, end);
  const math = Object.create(Math);
  math.random = () => { throw new Error('Unseeded Math.random call'); };
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [1797206400000])); }
    static now() { return 1797206400000; }
  }
  const context = vm.createContext({ Math: math, Date: FixedDate });
  new vm.Script(engineSource + '\nglobalThis.SF=SF;', { filename: 'salary.html:SF' })
    .runInContext(context, { timeout: 2000 });
  const SF = context.SF;
  for (const name of ['newChar', 'fighter', 'newBattle', 'resolve', 'cpuPick', 'cpuTeam', 'train', 'recommend', 'setRng']) {
    assert.equal(typeof SF[name], 'function', 'Missing actual engine export: ' + name);
  }

  // The actual ten-hire function includes its actual SR-or-better guarantee.
  // Presentation/persistence hooks are inert; roster creation is not restated.
  const pullStart = source.indexOf('function pull(n){');
  const pullEnd = source.indexOf('\n/* ---------- ショップ', pullStart);
  const stamp = source.match(/^const stamp=c=>.*$/m);
  const autoLock = source.match(/^const autoLock=c=>.*$/m);
  assert.ok(pullStart >= 0 && pullEnd > pullStart && stamp && autoLock, 'Recruitment boundaries were not found');
  const pullSource = source.slice(pullStart, pullEnd);
  new vm.Script(`
    let D, lastPull, newFlags, hireBusy=false, hireReveal=null;
    const PULL1=20;
    const hist=()=>{},misAdd=()=>{},saveD=()=>{},sfx=()=>{},buzz=()=>{},render=()=>{},achCheck=()=>{};
    const markNew=()=>({}),T_=()=>D.tot;
    const careerReady=()=>true,showHirePresentation=()=>{};
    const spend=()=>{throw new Error('Free recruitment unexpectedly spent money');};
    const pull10Cost=()=>{throw new Error('Free recruitment unexpectedly required a price');};
    ${stamp[0]}
    ${autoLock[0]}
    ${pullSource}
    globalThis.recruitTen=()=>{
      D={roster:[],team:[],money:150,cap:30,free10:true,first:true,per:{n:1},tot:{}};
      lastPull=null;newFlags={};pull(10);
      return D.roster;
    };
  `, { filename: 'salary.html:pull' }).runInContext(context, { timeout: 2000 });
  function setRandom(random) {
    SF.setRng(random);
    math.random = random;
  }
  return {
    SF, setRandom,
    recruitTen(random) { setRandom(random); return context.recruitTen(); },
    hashes: { source: sha256(source), engine: sha256(engineSource), recruitment: sha256(pullSource) }
  };
}

function trainTo(SF, employee, target) {
  assert.ok(Number.isInteger(target) && target >= 0 && target <= SF.trLimit(employee));
  let cost = 0, rests = 0, actions = 0;
  const before = employee.tr || 0;
  while ((employee.tr || 0) < target) {
    assert.ok(actions++ < 300, 'Training did not converge');
    const recommendation = SF.recommend(employee);
    if (!recommendation) break;
    const result = SF.train(employee, recommendation.k);
    assert.ok(!result.err, result.err);
    cost += SF.MENU[recommendation.k].cost || 0;
    if (recommendation.k === 'rest') rests++;
  }
  // Free recovery is available in the actual UI. Enter each isolated match at
  // full health; fatigue/injury carryover and affordability belong to economy.
  while (employee.fat > 0 || employee.inj > 0 || employee.sick > 0) {
    assert.ok(actions++ < 320, 'Recovery did not converge');
    const result = SF.train(employee, 'rest');
    assert.ok(!result.err, result.err);
    rests++;
  }
  return { cost, rests, trainings: (employee.tr || 0) - before };
}

function namedTeam(team, prefix) {
  team.forEach((employee, i) => { employee.id = `${prefix}:${i}`; });
  return team;
}
function freshTeam(bundle, master, pair, key, rarity, size = 3) {
  bundle.setRandom(seeded(seedFor(master, 'employees', pair, key)));
  return namedTeam(Array.from({ length: size }, () => bundle.SF.newChar(rarity)), key);
}
function trainTeam(bundle, master, pair, key, team, count) {
  bundle.setRandom(seeded(seedFor(master, 'training', pair, key)));
  const totals = { cost: 0, rests: 0, trainings: 0 };
  for (const employee of team) {
    const result = trainTo(bundle.SF, employee, count);
    for (const field of Object.keys(totals)) totals[field] += result[field];
  }
  return totals;
}

const POLICIES = {
  auto4: { name: '実オート（cpuPick Lv5）', choose: (SF, bt, side) => SF.cpuPick(bt, side, 4) },
  random: { name: '合法手から一様ランダム（交代なし）', choose: (SF, bt, side, random) => {
    const valid = SF.valid(SF.cur(bt, side));
    return valid[Math.floor(random() * valid.length)];
  } },
  one: { name: 'ため1で毎回こうげき', choose: (SF, bt, side) => SF.cur(bt, side).ch >= 1 ? 'A' : 'T' },
  four: { name: 'ため4まで待ってこうげき', choose: (SF, bt, side) => SF.cur(bt, side).ch >= 4 ? 'A' : 'T' },
  guard: { name: 'ぼうぎょだけ', choose: () => 'G' },
  skill: { name: '専用技を優先、不可ならため（満タン時こうげき）', choose: (SF, bt, side) => {
    const valid = SF.valid(SF.cur(bt, side));
    return valid.includes('X') ? 'X' : valid.includes('T') ? 'T' : 'A';
  } }
};
for (let level = 0; level < 5; level++) {
  POLICIES['cpu' + level] = { name: 'cpuPick Lv' + (level + 1), choose: (SF, bt, side) => SF.cpuPick(bt, side, level) };
}

function play(bundle, teamA, teamB, policyA, policyB, seeds, seat = 0) {
  const { SF } = bundle;
  const actionA = seeded(seeds.actionA), actionB = seeded(seeds.actionB), combat = seeded(seeds.combat);
  const bt = seat === 0 ? SF.newBattle(teamA, teamB) : SF.newBattle(teamB, teamA);
  while (!bt.end && bt.t < 400) {
    bundle.setRandom(actionA);
    const a = POLICIES[policyA].choose(SF, bt, seat, actionA);
    bundle.setRandom(actionB);
    const b = POLICIES[policyB].choose(SF, bt, 1 - seat, actionB);
    bundle.setRandom(combat);
    SF.resolve(bt, seat === 0 ? a : b, seat === 0 ? b : a);
  }
  assert.ok(bt.end, 'Battle failed to terminate in 400 turns');
  assert.ok([-1, 0, 1].includes(bt.end.w), 'Unexpected battle result');
  return {
    win: bt.end.w === seat ? 1 : 0,
    draw: bt.end.w === -1 ? 1 : 0,
    turns: bt.t,
    timeout: bt.log.some(row => row.ev.some(event => /時間切れ/.test(event.txt || ''))) ? 1 : 0
  };
}

function starter(bundle, master, pair, count) {
  const roster = bundle.recruitTen(seeded(seedFor(master, 'starter', pair)));
  const team = namedTeam(roster.slice().sort((a, b) => bundle.SF.power(b) - bundle.SF.power(a)).slice(0, 3), 'starter');
  const training = trainTeam(bundle, master, pair, 'starter', team, count);
  return { team, training };
}
function cpuProfile(bundle, master, pair, profile) {
  if (profile.startsWith('starter')) return starter(bundle, master, pair, Number(profile.slice(7)));
  const definitions = {
    relief: ['N', 1, 0], n3: ['N', 3, 0], sr30: ['SR', 3, 30],
    ssr30: ['SSR', 3, 30], ur30: ['UR', 3, 30]
  };
  const [rarity, size, trainingCount] = definitions[profile];
  const team = freshTeam(bundle, master, pair, profile, rarity, size);
  team.forEach(c => { c.join = 1; });
  const training = trainTeam(bundle, master, pair, profile, team, trainingCount);
  return { team, training };
}

function developStarter(bundle, master, pair, profile) {
  const player = starter(bundle, master, pair, 30);
  const loadouts = {
    bare: ['fist', 'fist', 'fist'], kit: ['pen', 'umb', 'bag'],
    computers: ['pc', 'pc', 'pc'], elite: ['gumb', 'pc', 'fpen']
  };
  const items = loadouts[profile.loadout];
  bundle.setRandom(seeded(seedFor(master, 'promotion', pair)));
  for (const [index, employee] of player.team.entries()) {
    employee.item = items[index];
    for (const milestone of [15, 25, 40, 60]) if (milestone <= profile.wins) {
      employee.w = milestone;
      bundle.SF.promoGift(employee);
    }
    employee.w = profile.wins;
  }
  let donorTrainingCost = 0;
  for (let generation = 0; generation < profile.inheritances; generation++) {
    const key = 'donor-' + generation;
    const donors = profile.benchDonors
      ? namedTeam(bundle.recruitTen(seeded(seedFor(master, 'starter', pair))).slice().sort((a, b) => bundle.SF.power(b) - bundle.SF.power(a)).slice(3, 6), 'bench')
      : freshTeam(bundle, master, pair, key, 'SR', 3);
    const training = trainTeam(bundle, master, pair, key, donors, 30);
    donorTrainingCost += training.cost;
    bundle.setRandom(seeded(seedFor(master, 'inherit', pair, generation)));
    player.team.forEach((employee, index) => bundle.SF.inherit(donors[index], employee));
  }
  return { ...player, gearCost: items.reduce((sum, item) => sum + bundle.SF.IT(item).price, 0), donorTrainingCost };
}

function makeScenarios() {
  const scenarios = [];
  const add = (group, id, params, build, policyA = 'auto4', policyB = 'auto4') => {
    scenarios.push({ group, id, params, build, policyA, policyB });
  };
  // CPU first, so economy work can use introduction results immediately.
  const profiles = ['starter0', 'starter10', 'starter30', 'relief', 'n3', 'sr30', 'ssr30', 'ur30'];
  for (const profile of profiles) for (let level = 0; level < 5; level++) {
    const build = (bundle, master, pair, era = 0) => {
      const player = cpuProfile(bundle, master, pair, profile);
      bundle.setRandom(seeded(seedFor(master, 'rival', pair, level, era)));
      const opponent = namedTeam(bundle.SF.cpuTeam(level, era), 'rival');
      return { a: player.team, b: opponent, trainingA: player.training };
    };
    add('cpu', `cpu.${profile}.lv${level + 1}.auto.era0`, { profile, level: level + 1, era: 0 }, build, 'auto4', 'cpu' + level);
    if (profile === 'starter0' || profile === 'starter10') {
      add('cpu', `cpu.${profile}.lv${level + 1}.random.era0`, { profile, level: level + 1, era: 0 }, build, 'random', 'cpu' + level);
    }
  }
  // Deliberately frozen roster: isolates automatic rival growth, not a full
  // campaign forecast. A real player can promote, train and inherit meanwhile.
  for (const era of [4, 9, 19, 30]) for (const level of [0, 1, 2]) {
    add('cpu', `cpu.starter30.lv${level + 1}.auto.era${era}`, { profile: 'starter30', level: level + 1, era, frozenRoster: true }, (bundle, master, pair) => {
      const player = starter(bundle, master, pair, 30);
      bundle.setRandom(seeded(seedFor(master, 'rival', pair, level, era)));
      return { a: player.team, b: namedTeam(bundle.SF.cpuTeam(level, era), 'rival'), trainingA: player.training };
    }, 'auto4', 'cpu' + level);
  }
  const items = ['fist', 'pen', 'umb', 'pc'];
  const tacticPairs = [['balanced', 'balanced'], ['assault', 'balanced'], ['guard', 'balanced'], ['assault', 'guard']];
  for (const stat of [25, 60, 100]) for (const item of items) for (const [a, b] of tacticPairs) {
    const build = (bundle, master, pair) => {
      const base = freshTeam(bundle, master, pair, 'tactic', 'N', 1)[0];
      Object.assign(base, { sp: 'human', dept: '営業部', traits: [], item, w: 0 });
      for (const [key] of bundle.SF.STATS) { base.st[key] = stat; base.cap[key] = bundle.SF.STAT_CAP; }
      return { a: [Object.assign(clone(base), { id: 'a', tactic: a })], b: [Object.assign(clone(base), { id: 'b', tactic: b })] };
    };
    add('tactics', `tactics.${stat}.${item}.${a}-${b}.auto`, { stat, item, tacticA: a, tacticB: b }, build);
    if (stat === 60) add('tactics', `tactics.${stat}.${item}.${a}-${b}.random`, { stat, item, tacticA: a, tacticB: b }, build, 'random', 'random');
  }
  const rarities = ['N', 'R', 'SR', 'SSR', 'UR'];
  function rarityScenario(rarityA, rarityB, trainingA, trainingB) {
    add('rarity', `rarity.${rarityA}${trainingA}-${rarityB}${trainingB}`, { rarityA, rarityB, trainingA, trainingB, teamSize: 1 }, (bundle, master, pair) => {
      const a = freshTeam(bundle, master, pair, 'rare-a-' + rarityA, rarityA, 1);
      const b = freshTeam(bundle, master, pair, 'rare-b-' + rarityB, rarityB, 1);
      const ta = trainTeam(bundle, master, pair, 'rare-a-' + rarityA, a, trainingA);
      const tb = trainTeam(bundle, master, pair, 'rare-b-' + rarityB, b, trainingB);
      return { a, b, trainingA: ta, trainingB: tb };
    });
  }
  for (const training of [0, 30]) for (let a = 0; a < rarities.length; a++) {
    for (let b = a + 1; b < rarities.length; b++) rarityScenario(rarities[a], rarities[b], training, training);
  }
  for (const rarity of rarities.slice(1)) rarityScenario('N', rarity, 30, 0);
  for (const rarity of rarities.slice(2)) rarityScenario('R', rarity, 30, 0);
  for (const item of items) for (const policy of ['random', 'one', 'four', 'guard', 'skill']) {
    for (const opponent of ['auto4', 'cpu0']) {
      add('extremes', `extremes.${item}.${policy}-${opponent}`, { stat: 60, item }, (bundle, master, pair) => {
        const base = freshTeam(bundle, master, pair, 'extreme', 'N', 1)[0];
        Object.assign(base, { sp: 'human', dept: '営業部', traits: [], item, w: 0, tactic: 'balanced' });
        for (const [key] of bundle.SF.STATS) { base.st[key] = 60; base.cap[key] = bundle.SF.STAT_CAP; }
        return { a: [Object.assign(clone(base), { id: 'a' })], b: [Object.assign(clone(base), { id: 'b' })] };
      }, policy, opponent);
    }
  }
  // Actual progression operations, evaluated both against fixed era-0 rivals
  // and (for promotions) the earliest period in which those wins can occur.
  const developments = [
    { key: 'bare', loadout: 'bare', wins: 0, inheritances: 0 },
    { key: 'kit30', loadout: 'kit', wins: 0, inheritances: 0 },
    { key: 'pc75', loadout: 'computers', wins: 0, inheritances: 0 },
    { key: 'elite195', loadout: 'elite', wins: 0, inheritances: 0 },
    { key: 'kit_w15', loadout: 'kit', wins: 15, inheritances: 0 },
    { key: 'kit_w25', loadout: 'kit', wins: 25, inheritances: 0 },
    { key: 'kit_w25_inherit1', loadout: 'kit', wins: 25, inheritances: 1 },
    { key: 'kit_w25_bench1', loadout: 'kit', wins: 25, inheritances: 1, benchDonors: true },
    { key: 'elite_w60_inherit3', loadout: 'elite', wins: 60, inheritances: 3 }
  ];
  for (const profile of developments) for (const level of [2, 3, 4]) {
    const eras = profile.wins ? [0, Math.floor(profile.wins / 10)] : [0];
    for (const era of eras) {
      add(profile.benchDonors ? 'bench' : 'progression', `progression.${profile.key}.lv${level + 1}.era${era}`, { ...profile, level: level + 1, era, isolatedProgression: true }, (bundle, master, pair) => {
        const player = developStarter(bundle, master, pair, profile);
        bundle.setRandom(seeded(seedFor(master, 'rival', pair, level, era)));
        return { a: player.team, b: namedTeam(bundle.SF.cpuTeam(level, era), 'rival'), trainingA: player.training,
          gearCostA: player.gearCost, donorTrainingCostA: player.donorTrainingCost };
      }, 'auto4', 'cpu' + level);
    }
  }
  for (const ablation of ['full', 'no_items', 'no_titles', 'no_traits', 'lv3_stats', 'no_items_titles', 'ai0', 'ai2', 'ai4']) {
    add('progression', `progression.ablate.${ablation}`, { level: 4, era: 0, ablation, counterfactual: true }, (bundle, master, pair) => {
      const player = starter(bundle, master, pair, 30);
      bundle.setRandom(seeded(seedFor(master, 'rival', pair, 3, 0)));
      const rival = namedTeam(bundle.SF.cpuTeam(3, 0), 'rival');
      if (ablation === 'no_items' || ablation === 'no_items_titles') rival.forEach(c => { c.item = 'fist'; });
      if (ablation === 'no_titles' || ablation === 'no_items_titles') rival.forEach(c => { c.w = 0; });
      if (ablation === 'no_traits') rival.forEach(c => { c.traits = []; });
      if (ablation === 'lv3_stats') {
        bundle.setRandom(seeded(seedFor(master, 'rival', pair, 2, 0)));
        const lower = bundle.SF.cpuTeam(2, 0);
        rival.forEach((c, index) => { c.st = clone(lower[index].st); });
      }
      return { a: player.team, b: rival, trainingA: player.training };
    }, 'auto4', ablation.startsWith('ai') ? 'cpu' + ablation.slice(2) : 'cpu3');
  }
  for (const policy of ['one', 'four', 'guard']) {
    const reference = scenarios.find(s => s.id === `extremes.pc.${policy}-auto4`);
    add('counterplay', `counterplay.pc.${policy}-skill`, { stat: 60, item: 'pc', followupTo: 'extremes.pc.skill-auto4' }, reference.build, policy, 'skill');
  }
  return scenarios;
}

function mean(values) { return values.reduce((sum, value) => sum + value, 0) / values.length; }
function describe(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  return { mean: round(mean(values)), min: sorted[0], p10: sorted[Math.floor((sorted.length - 1) * .1)], p50: sorted[Math.floor((sorted.length - 1) * .5)], p90: sorted[Math.floor((sorted.length - 1) * .9)], max: sorted.at(-1) };
}
function rateInterval(rate, independentPairs) {
  // Each pair contributes a bounded [0,1] average. Hoeffding is valid even
  // when its two seats are dependent; treating all games as iid is avoided.
  const margin = Math.sqrt(Math.log(40) / (2 * independentPairs));
  return [round(Math.max(0, rate - margin)), round(Math.min(1, rate + margin))];
}

function runScenario(bundle, scenario, options) {
  const pairs = options.pairs;
  let wins = 0, draws = 0, turns = 0, timeouts = 0, maxTurns = 0;
  const seatWins = [0, 0], seatDraws = [0, 0];
  const powerA = [], powerB = [], costA = [], costB = [], trainingA = [], trainingB = [];
  const gearCostA = [], donorTrainingCostA = [];
  for (let pair = 0; pair < pairs; pair++) {
    bundle.SF.setMods({ grow: 1, inj: 1, relax: 0 });
    const fixture = scenario.build(bundle, options.seed, pair);
    assert.ok(fixture.a.length && fixture.b.length, 'Empty team');
    powerA.push(round(fixture.a.reduce((sum, c) => sum + bundle.SF.power(c), 0)));
    powerB.push(round(fixture.b.reduce((sum, c) => sum + bundle.SF.power(c), 0)));
    costA.push(fixture.trainingA ? fixture.trainingA.cost : 0);
    costB.push(fixture.trainingB ? fixture.trainingB.cost : 0);
    trainingA.push(fixture.trainingA ? fixture.trainingA.trainings : 0);
    trainingB.push(fixture.trainingB ? fixture.trainingB.trainings : 0);
    if (fixture.gearCostA != null) gearCostA.push(fixture.gearCostA);
    if (fixture.donorTrainingCostA != null) donorTrainingCostA.push(fixture.donorTrainingCostA);
    const seeds = {
      actionA: seedFor(options.seed, 'action-a', pair),
      actionB: seedFor(options.seed, 'action-b', pair),
      combat: seedFor(options.seed, 'combat', pair)
    };
    for (const seat of [0, 1]) {
      const result = play(bundle, fixture.a, fixture.b, scenario.policyA, scenario.policyB, seeds, seat);
      wins += result.win; draws += result.draw; turns += result.turns; timeouts += result.timeout;
      maxTurns = Math.max(maxTurns, result.turns);
      seatWins[seat] += result.win; seatDraws[seat] += result.draw;
    }
  }
  const games = 2 * pairs, winRate = wins / games, drawRate = draws / games, score = (wins + .5 * draws) / games;
  return {
    id: scenario.id, group: scenario.group, conditions: scenario.params,
    policyA: scenario.policyA, policyB: scenario.policyB, independentPairs: pairs, games,
    wins, losses: games - wins - draws, draws,
    winRate: round(winRate), winRate95: rateInterval(winRate, pairs),
    drawRate: round(drawRate), score: round(score), score95: rateInterval(score, pairs),
    meanTurns: round(turns / games), maxTurns, timeoutRate: round(timeouts / games),
    seat0WinRate: round(seatWins[0] / pairs), seat1WinRate: round(seatWins[1] / pairs),
    seat0Score: round((seatWins[0] + .5 * seatDraws[0]) / pairs),
    seat1Score: round((seatWins[1] + .5 * seatDraws[1]) / pairs),
    teamPowerA: describe(powerA), teamPowerB: describe(powerB),
    trainingCostA: describe(costA), trainingCostB: describe(costB),
    trainingsA: describe(trainingA), trainingsB: describe(trainingB),
    ...(gearCostA.length ? { gearCostA: describe(gearCostA) } : {}),
    ...(donorTrainingCostA.length ? { donorTrainingCostA: describe(donorTrainingCostA) } : {})
  };
}

function summarizeCpuGeneration(bundle, options) {
  return Array.from({ length: 5 }, (_, level) => {
    const employees = [], teamPower = [];
    for (let pair = 0; pair < options.pairs; pair++) {
      bundle.setRandom(seeded(seedFor(options.seed, 'rival', pair, level, 0)));
      const team = bundle.SF.cpuTeam(level, 0);
      employees.push(...team);
      teamPower.push(team.reduce((sum, c) => sum + bundle.SF.power(c), 0));
    }
    const fighters = employees.map(c => bundle.SF.fighter(c));
    return { level: level + 1, independentTeams: options.pairs, employeeCount: employees.length,
      rarities: Object.fromEntries(['N', 'R', 'SR', 'SSR', 'UR'].map(r => [r, employees.filter(c => c.rar === r).length])),
      items: employees.slice(0, 3).map(c => c.item), teamPower: describe(teamPower),
      meanStats: Object.fromEntries(bundle.SF.STATS.map(([key]) => [key, round(mean(employees.map(c => c.st[key])))])),
      meanFighter: Object.fromEntries(['atk', 'spd', 'ref', 'tgh', 'hpMax'].map(key => [key, round(mean(fighters.map(c => c[key])))])),
      meanTitleIndex: round(mean(employees.map(c => bundle.SF.titleIdx(c)))),
      meanPaidTrainings: round(mean(employees.map(c => c.tr))),
      meanTraitCount: round(mean(employees.map(c => c.traits.length))) };
  });
}

function parseArgs(args) {
  const options = { seed: 20261214, pairs: 1000, groups: BASE_GROUPS, filter: null, out: DEFAULT_OUT };
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (key === '--help') return { help: true };
    if (!['--seed', '--pairs', '--groups', '--filter', '--out'].includes(key)) throw new Error('Unknown option: ' + key);
    const value = args[++i];
    if (value === undefined || value.startsWith('--')) throw new Error('Missing value for ' + key);
    if (key === '--seed' || key === '--pairs') {
      if (!/^\d+$/.test(value)) throw new Error(key + ' must be an integer');
      options[key.slice(2)] = Number(value);
    } else if (key === '--groups') options.groups = value.split(',');
    else options[key.slice(2)] = value;
  }
  if (!Number.isInteger(options.seed) || options.seed < 0 || options.seed > 0xffffffff) throw new Error('--seed must be between 0 and 4294967295');
  if (!Number.isInteger(options.pairs) || options.pairs < 1 || options.pairs > 20000) throw new Error('--pairs must be between 1 and 20000');
  if (!options.groups.length || options.groups.some(group => !GROUPS.includes(group))) throw new Error('--groups must use ' + GROUPS.join(','));
  if (!options.out || options.out === '-') throw new Error('--out must be a file path');
  if (options.filter) new RegExp(options.filter);
  return options;
}

function main(args) {
  const options = parseArgs(args);
  if (options.help) {
    process.stdout.write('Usage: node scripts/simulate-battle-balance.cjs [--seed UINT32] [--pairs 1..20000] [--groups ' + GROUPS.join(',') + '] [--filter REGEXP] [--out FILE]\nEach pair plays the same teams in both seats. Default: seed 20261214; 1000 pairs per cell; first four groups.\n');
    return;
  }
  const bundle = loadEngine();
  const regex = options.filter ? new RegExp(options.filter) : null;
  const scenarios = makeScenarios().filter(s => options.groups.includes(s.group) && (!regex || regex.test(s.id)));
  if (!scenarios.length) throw new Error('No scenarios matched the requested groups/filter');
  let commit = null;
  try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* optional provenance */ }
  const output = {
    schema: 1, complete: false, generatedAt: new Date().toISOString(),
    source: { file: 'salary.html', commit, sha256: bundle.hashes, scriptSha256: sha256(fs.readFileSync(__filename)) },
    runtime: { node: process.version },
    experiment: {
      seed: options.seed, pairsPerCell: options.pairs, groups: options.groups, filter: options.filter,
      expectedCells: scenarios.length, expectedGames: scenarios.length * options.pairs * 2,
      prng: 'Mulberry32, FNV-1a-derived role-specific streams; deterministic clock',
      intervals: 'Pointwise 95% Hoeffding interval for the average of independent paired outcomes; margin sqrt(log(40)/(2*nPairs)); not simultaneous across cells',
      outcome: 'winRate counts only wins; score counts a draw as 0.5; neither excludes draws',
      teamGeneration: 'Each independent pair draws new employees/opponents; seat reversal keeps the exact employees and stream seeds',
      actionOrder: 'Both policies choose before resolve; independent role-specific RNG; only public state and committed history are available to policies',
      training: 'Actual SF.recommend/train; neutral facilities/policy; exact paid-training count; free recovery; no promotions/equipment unless a condition says otherwise',
      starter: 'Actual pull(10), actual guarantee, SF.power top three, join=1; no tutorial money or other rewards used in isolated battles',
      limitations: ['Policies are simulated agents, not measured human behavior', 'No persistent campaign economy, retirement, injury carryover or adaptation across matches', 'Independent rival draws estimate the population; a live player faces a cached team within a period', 'Cross-cell shared random numbers improve comparison; cells are not independent evidence', 'Pseudo-random sampling and confidence intervals do not cover model/strategy uncertainty']
    },
    policies: Object.fromEntries(Object.entries(POLICIES).map(([key, value]) => [key, value.name])),
    results: []
  };
  const out = path.resolve(ROOT, options.out);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const checkpoint = () => { fs.writeFileSync(out + '.tmp', JSON.stringify(output, null, 2) + '\n'); fs.renameSync(out + '.tmp', out); };
  const start = Date.now();
  process.stderr.write(`Running ${scenarios.length} cells × ${options.pairs} paired seeds × 2 seats.\n`);
  for (const scenario of scenarios) {
    const result = runScenario(bundle, scenario, options);
    output.results.push(result);
    checkpoint();
    process.stderr.write(`[${output.results.length}/${scenarios.length}] ${scenario.id}: W ${(100 * result.winRate).toFixed(1)}%, D ${(100 * result.drawRate).toFixed(1)}%, ${result.meanTurns.toFixed(1)} turns (${((Date.now() - start) / 1000).toFixed(1)}s)\n`);
  }
  output.complete = true;
  if (options.groups.includes('progression')) output.cpuGeneration = summarizeCpuGeneration(bundle, options);
  output.elapsedSeconds = round((Date.now() - start) / 1000);
  output.resultsSha256 = sha256(JSON.stringify(output.results));
  checkpoint();
  process.stdout.write(JSON.stringify({ file: path.relative(ROOT, out), cells: output.results.length, games: output.results.reduce((sum, row) => sum + row.games, 0), seconds: output.elapsedSeconds, resultsSha256: output.resultsSha256 }) + '\n');
}

module.exports = { seeded, seedFor, loadEngine, trainTo, trainTeam, starter, POLICIES, play, makeScenarios, runScenario, parseArgs, rateInterval };
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { process.stderr.write(error.stack + '\n'); process.exitCode = 1; }
}
