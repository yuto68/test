'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, endRound, playRound, copy } = require('../scripts/lib/league-fixture.cjs');

function company(g) { const d = copy(g.D); delete d.chairmanRematch; return d; }

test('old saves keep all normal progress and reading the rematch medal is read-only', () => {
  const g = fixture(), before = JSON.stringify(g.D);
  assert.equal(g.ctx.chairmanRematchCleared(), false);
  assert.equal(g.ctx.eventHonors().find(x => x.id === 'chairman-rematch').earned, false);
  assert.equal(JSON.stringify(g.D), before);
  g.D.chairmanRematch = { seq: -3, cleared: 'true', run: { bad: true } };
  const p = g.ctx.chairmanRematchState();
  assert.equal(p.version, 1); assert.equal(p.seq, 0); assert.equal(p.cleared, false); assert.equal(p.run, null);
  assert.deepEqual(company(g), JSON.parse(before));
});

test('rematch needs a normal Lv5 victory and three different available current employees', () => {
  const g = fixture(), team = copy(g.D.team);
  g.D.cleared[4] = false;
  assert.equal(g.ctx.startChairmanRematch(), false); assert.match(g.calls.messages.at(-1), /通常のCPU Lv5/);
  g.D.cleared[4] = true; g.D.team = team.slice(0, 2);
  assert.equal(g.ctx.startChairmanRematch(), false); assert.match(g.calls.messages.at(-1), /異なる社員3人/);
  g.D.team = [team[0], team[0], team[1]]; assert.equal(g.ctx.startChairmanRematch(), false);
  g.D.team = team;
  for (const flag of ['inj', 'sick']) { g.D.roster[0][flag] = 1; assert.equal(g.ctx.startChairmanRematch(), false); g.D.roster[0][flag] = 0; }
  g.D.roster[0].ob = true; assert.equal(g.ctx.startChairmanRematch(), false); delete g.D.roster[0].ob;
  const before = company(g); assert.equal(g.ctx.startChairmanRematch(), true);
  const id = g.ctx.B.chairmanRematchId; assert.equal(g.ctx.startChairmanRematch(), false);
  assert.equal(g.ctx.B.chairmanRematchId, id); assert.deepEqual(company(g), before);
  assert.equal(g.ctx.B.auto, false, 'A new challenge starts with the player in control');
});

test('the enhanced room is fixed, legal and unrelated to the company or selected team power', () => {
  const g = fixture(), SF = g.ctx.SF, enemy = copy(g.ctx.chairmanRematchTeam());
  let randomCalls = 0; SF.setRng(() => { randomCalls++; return 0.5; });
  g.D.money = 1e8; g.D.per.n = 500;
  for (const c of g.D.roster) for (const [k] of SF.STATS) c.st[k] = 170;
  assert.deepEqual(copy(g.ctx.chairmanRematchTeam()), enemy); assert.equal(randomCalls, 0);
  assert.equal(new Set(enemy.map(c => c.id)).size, 3);
  assert.deepEqual(enemy.map(c => c.tactic), ['assault', 'guard', 'balanced']);
  assert.deepEqual(enemy.map(c => c.culture), ['deadline', 'bureaucracy', 'research']);
  for (const c of enemy) {
    assert.equal(c.rar, 'UR'); assert.equal(c.weaponLv, 5); assert.equal(SF.titleIdx(c), SF.TITLES.length - 1);
    assert.equal(SF.canEquip(c, c.item), true); assert.equal(g.ctx.validLeagueEmployee(c), true);
    for (const [k] of SF.STATS) assert.ok(c.st[k] >= 160 && c.st[k] <= SF.capLimit(c));
  }
});

test('win, loss and draw never settle normal rewards, aging, training or fiscal progress', () => {
  for (const outcome of [0, 1, -1]) {
    const g = fixture(); g.D.money = 0;
    const normal = copy(g.ctx.rivalTeam(4)), before = company(g);
    g.ctx.settleCPUBattle = () => assert.fail('A rematch must never use normal CPU settlement');
    assert.equal(g.ctx.startChairmanRematch(), true); endRound(g, outcome);
    assert.equal(g.ctx.B.reward, 0); assert.equal(g.D.chairmanRematch.run.status, outcome === 0 ? 'won' : outcome === 1 ? 'lost' : 'draw');
    assert.equal(g.ctx.chairmanRematchCleared(), outcome === 0);
    assert.deepEqual(company(g), before, 'Money, period, games, employees, missions, league gates and original Lv5 remain identical');
    assert.deepEqual(copy(g.ctx.rivalTeam(4)), normal);
    assert.equal(g.ctx.eventHonors().find(x => x.id === 'chairman-rematch').earned, outcome === 0);
    g.ctx.B = null; assert.equal(g.ctx.startChairmanRematch(), true, 'Retrying is available even with zero money');
    assert.deepEqual(copy(g.D.chairmanRematch.run.opponents), copy(g.ctx.chairmanRematchTeam()));
    assert.equal(g.D.money, 0);
  }
});

test('the actual played hand reloads paused with its exact snapshots, then settles once', () => {
  const g = fixture(); g.ctx.startChairmanRematch(); g.ctx.choose('T');
  const before = company(g), battle = copy(g.ctx.B.bt), saved = copy(g.storage['salary-save']);
  const reloaded = fixture(saved); assert.equal(reloaded.ctx.restoreChairmanRematch(), true);
  assert.equal(reloaded.ctx.B.auto, false); assert.equal(reloaded.ctx.B.paused, true);
  assert.deepEqual(copy(reloaded.ctx.B.bt), battle);
  reloaded.ctx.choose('T'); assert.deepEqual(copy(reloaded.ctx.B.bt), battle, 'A paused turn cannot advance');
  reloaded.ctx.resumeChairmanRematch(); playRound(reloaded);
  assert.deepEqual(company(reloaded), before);
  const settled = copy(reloaded.D), stale = copy(reloaded.ctx.B);
  reloaded.ctx.finishCPU(); assert.deepEqual(copy(reloaded.D), settled);
  const replay = fixture(reloaded.storage['salary-save']); stale.settled = false; replay.ctx.B = stale; replay.ctx.finishCPU();
  assert.deepEqual(copy(replay.D), settled, 'Replaying a saved result cannot grant another medal or payout');
});

test('pausing, returning home and changing the roster does not change an enrolled match', () => {
  const g = fixture(); g.ctx.startChairmanRematch(); g.ctx.choose('T');
  assert.equal(g.ctx.leavePausedChairmanRematch(), false);
  assert.equal(g.ctx.pauseChairmanRematch(), true); const battle = copy(g.ctx.B.bt);
  let destination = null; g.ctx.go = tab => { destination = tab; };
  assert.equal(g.ctx.leavePausedChairmanRematch(), true); assert.equal(destination, 'home'); assert.equal(g.ctx.B, null);
  g.D.roster[0].st.pow = 170; g.D.roster[0].name = '変更後'; g.D.roster[1].item = 'pen';
  g.D.roster = g.D.roster.filter(c => c.id !== g.D.team[2]);
  assert.equal(g.ctx.startChairmanRematch(), true, 'An enrolled snapshot resumes even if the current roster has since lost a member');
  assert.deepEqual(copy(g.ctx.B.bt), battle);
  assert.equal(g.ctx.B.auto, false); assert.equal(g.ctx.B.paused, true);
});

test('a pending closing or active online match blocks entry without charging or replacing progress', () => {
  const g = fixture(), before = company(g);
  g.D.lastKessan = { n: 1 }; assert.equal(g.ctx.startChairmanRematch(), false); assert.equal(g.calls.resumed, 1);
  delete g.D.lastKessan; g.ctx.S = { bt: { end: null } };
  assert.equal(g.ctx.startChairmanRematch(), false); assert.equal(g.ctx.B, null); g.ctx.S = null;
  assert.deepEqual(company(g), before);
});

test('damaged saved challenges are safely abandoned while earned medals and money survive', () => {
  const g = fixture(); g.ctx.startChairmanRematch(); endRound(g, 0); g.ctx.B = null; g.ctx.startChairmanRematch(); g.ctx.choose('T');
  const saved = copy(g.storage['salary-save']);
  const corruptions = [
    d => { d.chairmanRematch.run.team[1].id = d.chairmanRematch.run.team[0].id; },
    d => { d.chairmanRematch.run.opponents[0].st.pow = 171; },
    d => { d.chairmanRematch.run.battle.ids[0] = 'different'; },
    d => { d.chairmanRematch.run.battle.bt.teams[1][0].item = 'fist'; },
    d => { d.chairmanRematch.run.battle.bt.teams[0][0].hp = null; },
    d => { d.chairmanRematch.run.battle.bt.log = []; },
    d => { d.chairmanRematch.run.battle.bt.hab = [{ bad: null }, {}]; },
    d => { d.chairmanRematch.run.battle.bt.act[1] = 99; }
  ];
  for (const corrupt of corruptions) {
    const data = copy(saved); corrupt(data); const restored = fixture(data);
    assert.doesNotThrow(() => restored.ctx.restoreChairmanRematch()); assert.equal(restored.ctx.B, null);
    assert.equal(restored.ctx.chairmanRematchCleared(), true); assert.equal(restored.D.money, saved.money);
    assert.equal(restored.ctx.startChairmanRematch(), true, 'Free entry remains available after broken progress');
  }
});

test('an old result cannot finish a different attempt or grant a first medal', () => {
  const g = fixture(); g.ctx.startChairmanRematch(); const old = copy(g.ctx.B); endRound(g, 1);
  g.ctx.B = null; g.ctx.startChairmanRematch(); const fresh = copy(g.D);
  old.bt.end = { w: 0 }; old.settled = false; g.ctx.B = old; g.ctx.finishCPU();
  assert.deepEqual(copy(g.D), fresh); assert.equal(g.ctx.B.reward, 0); assert.equal(g.ctx.chairmanRematchCleared(), false);
});

test('the preview explains the exact reward rules and visible species, abilities and tactics', () => {
  const g = fixture(), html = g.ctx.chairmanRematchHTML(g.run('teamChars()'));
  for (const text of ['参加無料', '初回勝利で突破章', '現金報酬はなく', '160〜170', '専用装備Lv5', '宇宙人', '半魚人', '付喪神社員', '攻撃重視', '守備重視', 'バランス']) assert.ok(html.includes(text), text);
  assert.equal((html.match(/<li>/g) || []).length, 3);
});
