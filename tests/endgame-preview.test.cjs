'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createGame } = require('../scripts/simulate-economy.cjs');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'fixtures', 'endgame-company-20261214.json'), 'utf8'));
const copy = value => JSON.parse(JSON.stringify(value));

function load(company) {
  // Keep the actual achievement check enabled, as it is in the preview iframe.
  const g = createGame(20261214, { noLogin: true, noMissions: true, noGoals: true });
  for (const key of Object.keys(g.D)) delete g.D[key];
  Object.assign(g.D, copy(company));
  return g;
}

test('the synthetic fixture records exactly the achievements earned by its initial company', () => {
  const g = load(fixture);
  g.ctx.dexScan();
  const earned = copy(g.run('ACH.filter(([, , , , ok]) => ok()).map(([id]) => id)'));
  assert.ok(earned.length > 0);
  assert.deepEqual(Object.keys(g.D.ach).sort(), earned.sort());
  assert.ok(Object.values(g.D.ach).every(period => period === g.D.per.n));
});

test('all preview scenarios retain their documented cash through first render and reload', () => {
  for (const scenario of ['fresh', 'cleared', 'poor']) {
    const company = copy(fixture), budget = scenario === 'poor' ? 2000 : 100000;
    company.money = budget;
    if (scenario !== 'fresh') {
      company.league.cleared = { regional: true, deepsea: true, orbital: true };
      company.league.registered = { regional: true, deepsea: true, orbital: true };
    }
    let g = load(company);
    for (let reload = 0; reload < 2; reload++) {
      g.ctx.achCheck();
      g.ctx.render();
      assert.equal(g.D.money, budget, scenario + ': achievements must not add starting cash');
      assert.equal(g.D.per.bonus || 0, 0);
      assert.deepEqual(copy(g.D.hist), company.hist);
      g = load(g.D);
    }
  }
});
