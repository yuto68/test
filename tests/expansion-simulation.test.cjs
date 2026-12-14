'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {parseArgs, scenarios} = require('../scripts/simulate-expansion-balance.cjs');

test('expansion simulation rejects invalid seeds, counts, output and unknown parameters', () => {
  for (const args of [['--pairs', '0'], ['--pairs', '-1'], ['--pairs', '1.5'], ['--pairs', '10001'],
    ['--seed', '4294967296'], ['--seed', 'NaN'], ['--economy-samples', '257'],
    ['--out', '-'], ['--filter', '['], ['--unknown', '1'], ['--pairs']]) assert.throws(() => parseArgs(args), args.join(' '));
  const options = parseArgs(['--pairs', '2', '--economy-samples', '0', '--seed', '0', '--filter', '^items\\.']);
  assert.equal(options.pairs, 2); assert.equal(options.economySamples, 0); assert.equal(options.seed, 0);
});

test('the simulation has unique scenarios covering each requested mechanical addition', () => {
  const list = scenarios(); assert.equal(new Set(list.map(s => s.id)).size, list.length);
  for (const group of ['items', 'traits', 'species', 'cultures', 'intro']) assert.ok(list.some(s => s.group === group));
  for (const id of ['file', 'timer', 'pinch', 'last-focus', 'robot', 'tsukumogami', 'bureaucracy', 'deadline', 'research']) {
    assert.ok(list.some(s => s.id.includes(id)), id);
  }
});
