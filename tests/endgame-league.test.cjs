'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, endRound, playRound, copy } = require('../scripts/lib/league-fixture.cjs');

function companyWithoutLeague(g) {
  const value = copy(g.D); delete value.league; return value;
}
function ready(g, kind = 'regional') {
  const l = g.ctx.leagueState();
  if (kind === 'deepsea' || kind === 'orbital') l.cleared.regional = true;
  if (kind === 'orbital') l.cleared.deepsea = true;
  assert.equal(g.ctx.autoLeagueTeams(), true);
}
function finishEvent(g, results) {
  for (let i = 0; i < results.length; i++) {
    endRound(g, results[i]);
    if (i < results.length - 1) { g.ctx.B = null; assert.equal(g.ctx.startLeagueRound(), true); }
  }
}

test('legacy saves gain separate league fields without changing their money or employees', () => {
  const g = fixture(), initial = companyWithoutLeague(g), raw = JSON.stringify(g.D);
  assert.equal(g.ctx.leagueCleared('regional'), false);
  assert.ok(g.ctx.eventHonors().filter(x => x.id.startsWith('league-')).every(x => !x.earned));
  assert.equal(JSON.stringify(g.D), raw, 'Reading medals must not modify an old save');
  g.D.league = { seq: -3, registered: { deepsea: 'true' }, cleared: { orbital: 1 }, formations: [[g.D.team[0], g.D.team[0], 'gone']] };
  const l = g.ctx.leagueState();
  assert.equal(l.seq, 0); assert.equal(l.version, 1);
  assert.deepEqual(copy(l.registered), {}); assert.deepEqual(copy(l.cleared), {});
  assert.deepEqual(copy(l.formations[0]), [g.D.team[0], '', '']);
  assert.deepEqual(companyWithoutLeague(g), initial);
});

test('enrollment requires the previous clear and nine distinct available employees', () => {
  const g = fixture(); ready(g);
  const initial = companyWithoutLeague(g);
  g.D.cleared[4] = false; assert.equal(g.ctx.startLeague('regional'), false);
  g.D.cleared[4] = true;
  assert.equal(g.ctx.startLeague('deepsea'), false);
  assert.equal(g.ctx.startLeague('orbital'), false);
  const l = g.ctx.leagueState(), f = copy(l.formations);
  f[2][2] = f[0][0]; assert.match(g.ctx.leagueTeamProblem(f), /重複/);
  f[2][2] = ''; assert.match(g.ctx.leagueTeamProblem(f), /9人/);
  f[2][2] = 'retired'; assert.match(g.ctx.leagueTeamProblem(f), /退職/);
  const sick = g.D.roster[4]; sick.sick = 2;
  assert.equal(g.ctx.startLeague('regional'), false); assert.match(g.calls.messages.at(-1), /回復/);
  sick.sick = 0; sick.inj = 2; assert.equal(g.ctx.startLeague('regional'), false); sick.inj = 0;
  assert.deepEqual(companyWithoutLeague(g), initial); assert.equal(g.ctx.B, null);
  assert.equal(g.ctx.startLeague('regional'), true);
});

test('three tiers have fixed, legal opponents with increasing ability, equipment and distinct tactics', () => {
  const g = fixture(), averages = [];
  for (const kind of ['regional', 'deepsea', 'orbital']) {
    const opponents = g.ctx.leagueOpponents(kind), employees = opponents.flatMap(o => o.team);
    assert.equal(employees.length, 9); assert.equal(new Set(employees.map(c => c.id)).size, 9);
    assert.deepEqual(copy(g.ctx.leagueOpponents(kind)), copy(opponents), 'Previewing or retrying never rerolls an enemy');
    assert.deepEqual(copy(opponents.map(o => o.culture)), ['deadline', 'bureaucracy', 'research']);
    assert.deepEqual(copy(opponents.map(o => o.team[0].tactic)), ['assault', 'guard', 'balanced']);
    for (const c of employees) {
      assert.equal(g.ctx.validLeagueEmployee(c), true);
      assert.ok(g.ctx.SF.canEquip(c, c.item));
      for (const [stat] of g.ctx.SF.STATS) assert.ok(c.st[stat] <= g.ctx.SF.capLimit(c));
    }
    averages.push(employees.reduce((sum, c) => sum + g.ctx.SF.power(c), 0) / 9);
  }
  assert.ok(averages[0] < averages[1] && averages[1] < averages[2]);
  assert.ok(g.ctx.leagueOpponents('orbital').flatMap(o => o.team).some(c => Object.values(c.st).some(v => v === 170)), 'Final tier actually reaches the UR ceiling');
});

test('paid enrollment is a single saved investment and retries remain free after losing and reloading', () => {
  const g = fixture(); ready(g, 'deepsea'); const initial = g.D.money;
  assert.equal(g.ctx.startLeague('deepsea'), true);
  const id = g.D.league.run.id, opponents = copy(g.D.league.run.opponents);
  assert.equal(g.D.money, initial - 500); assert.equal(g.D.per.inv, 500); assert.equal(g.D.per.spend, 0);
  assert.equal(g.storage['salary-save'].league.registered.deepsea, true);
  assert.equal(g.ctx.startLeague('deepsea'), false); assert.equal(g.D.league.run.id, id); assert.equal(g.D.money, initial - 500);
  finishEvent(g, [0, 1, 1]);
  assert.equal(g.D.league.run.status, 'lost'); assert.equal(g.ctx.leagueCleared('deepsea'), false);
  const reloaded = fixture(g.storage['salary-save']);
  assert.equal(reloaded.ctx.restoreLeagueBattle(), false);
  assert.equal(reloaded.ctx.startLeague('deepsea'), true);
  assert.notEqual(reloaded.D.league.run.id, id); assert.equal(reloaded.D.money, initial - 500); assert.equal(reloaded.D.per.inv, 500);
  assert.deepEqual(copy(reloaded.D.league.run.opponents), opponents);
  assert.ok(reloaded.writes.every(d => d.money !== initial - 500 || d.league.registered.deepsea), 'Registration and debit are saved atomically');
});

test('the event uses all nine frozen employees and only two wins out of the three matches earn a medal', () => {
  for (const outcomes of [[0, 1, 0], [0, -1, 0], [1, 0, 1], [-1, 0, -1]]) {
    const g = fixture(); ready(g); const before = companyWithoutLeague(g);
    g.ctx.startLeague('regional');
    const ids = [], snapshots = copy(g.D.league.run.teams);
    for (let i = 0; i < 3; i++) {
      ids.push(...g.ctx.B.ids); assert.deepEqual(copy(g.ctx.B.ids), snapshots[i].map(c => c.id));
      endRound(g, outcomes[i]);
      assert.equal(g.ctx.B.reward, 0);
      if (i < 2) { assert.equal(g.D.league.run.status, 'ready'); g.ctx.B = null; g.ctx.startLeagueRound(); }
    }
    assert.equal(new Set(ids).size, 9); assert.equal(g.D.league.run.round, 3);
    const won = outcomes.filter(v => v === 0).length >= 2;
    assert.equal(g.D.league.run.status, won ? 'won' : 'lost'); assert.equal(g.ctx.leagueCleared('regional'), won);
    assert.equal(g.ctx.eventHonors().find(x => x.id === 'league-regional').earned, won);
    assert.equal(g.ctx.leagueGate('deepsea') === '', won);
    assert.deepEqual(companyWithoutLeague(g), before, 'No normal money, payroll, fatigue, promotion, daily or age effect');
  }
});

test('an actual played round survives reload paused at the saved turn and settles only once', () => {
  const g = fixture(); ready(g); g.ctx.startLeague('regional'); g.ctx.choose('T');
  const battle = copy(g.ctx.B.bt), before = companyWithoutLeague(g), reloaded = fixture(g.storage['salary-save']);
  assert.equal(reloaded.ctx.restoreLeagueBattle(), true);
  assert.deepEqual(copy(reloaded.ctx.B.bt), battle); assert.equal(reloaded.ctx.B.paused, true); assert.equal(reloaded.ctx.B.auto, false);
  reloaded.ctx.choose('T'); assert.deepEqual(copy(reloaded.ctx.B.bt), battle);
  reloaded.ctx.resumeLeague(); playRound(reloaded);
  assert.equal(reloaded.D.league.run.results.length, 1); assert.deepEqual(companyWithoutLeague(reloaded), before);
  const stale = copy(reloaded.ctx.B), paid = copy(reloaded.D);
  reloaded.ctx.finishCPU(); assert.deepEqual(copy(reloaded.D), paid);
  const again = fixture(reloaded.storage['salary-save']); stale.settled = false; again.ctx.B = stale; again.ctx.finishCPU();
  assert.deepEqual(copy(again.D), paid, 'A stale result cannot record the same match twice');
});

test('all three rounds keep enrollment stats even when roster equipment, names or employment change between rounds', () => {
  const g = fixture(); ready(g); g.ctx.startLeague('regional'); const snapshots = copy(g.D.league.run.teams);
  endRound(g); g.ctx.B = null;
  const employee = g.D.roster.find(c => c.id === snapshots[1][0].id);
  employee.st.pow = 170; employee.item = 'fpen'; employee.name = '育成後'; employee.inj = 3;
  g.D.roster = g.D.roster.filter(c => c.id !== snapshots[1][1].id);
  assert.equal(g.ctx.startLeagueRound(), true);
  assert.deepEqual(copy(g.ctx.B.bt.teams[0]), copy(g.ctx.SF.newBattle(snapshots[1], g.D.league.run.opponents[1].team).teams[0]));
  assert.equal(g.ctx.validLeagueBattle(g.ctx.B, g.D.league.run), true);
});

test('pausing can return home without losing the saved hand or allowing auto to continue', () => {
  const g = fixture(); ready(g); g.ctx.startLeague('regional'); g.ctx.choose('T');
  assert.equal(g.ctx.leavePausedLeague(), false, 'An active hand must be paused before leaving');
  g.ctx.pauseLeague(); const before = copy(g.ctx.B.bt); let destination = null; g.ctx.go = tab => { destination = tab; };
  assert.equal(g.ctx.leavePausedLeague(), true); assert.equal(destination, 'home'); assert.equal(g.ctx.B, null);
  assert.equal(g.D.league.run.status, 'fighting'); assert.deepEqual(copy(g.D.league.run.battle.bt), before);
  assert.equal(g.D.league.run.battle.auto, false);
  const reloaded = fixture(g.storage['salary-save']); assert.equal(reloaded.ctx.restoreLeagueBattle(), true);
  assert.deepEqual(copy(reloaded.ctx.B.bt), before); assert.equal(reloaded.ctx.B.paused, true);
});

test('malformed saved runs and battle snapshots fail closed but keep registrations, medals and funds', () => {
  const original = fixture(); ready(original, 'orbital'); original.ctx.startLeague('orbital'); original.ctx.choose('T');
  const saved = copy(original.storage['salary-save']);
  const corruptions = [
    d => { d.league.run.opponents[0].team[0].st.pow = 171; },
    d => { d.league.run.teams[1][0].id = d.league.run.teams[0][0].id; },
    d => { d.league.run.results = [{ result: 0 }]; },
    d => { d.league.run.battle.bt.act[0] = 99; },
    d => { d.league.run.battle.bt.teams[0][0].hp = null; },
    d => { d.league.run.battle.bt.hab = [{ bad: null }, {}]; },
    d => { d.league.run.battle.bt.teams[1][0].item = 'missing-item'; },
    d => { d.league.run.battle.bt.swapCount = {}; }
  ];
  for (const corrupt of corruptions) {
    const data = copy(saved); corrupt(data); const g = fixture(data);
    assert.doesNotThrow(() => g.ctx.restoreLeagueBattle()); assert.equal(g.ctx.B, null);
    assert.equal(g.D.money, saved.money); assert.equal(g.D.league.registered.orbital, true);
    assert.equal(g.D.league.cleared.regional, true); assert.equal(g.D.league.cleared.deepsea, true);
    assert.match(g.D.league.notice, /無料で再挑戦/);
    assert.equal(g.ctx.startLeague('orbital'), true, 'Broken progress must not permanently strand a registered company');
    assert.equal(g.D.money, saved.money);
  }
});

test('pending business and insufficient funds do not enroll or charge, while an already paid next round is still gated by business', () => {
  const g = fixture(); ready(g, 'orbital');
  g.D.money = 1499; const before = copy(g.D); assert.equal(g.ctx.startLeague('orbital'), false); assert.deepEqual(copy(g.D), before);
  g.D.money = 1500; g.D.lastKessan = { n: 1 }; assert.equal(g.ctx.startLeague('orbital'), false); assert.equal(g.calls.resumed, 1); assert.equal(g.D.money, 1500);
  g.D.lastKessan = null; assert.equal(g.ctx.startLeague('orbital'), true); assert.equal(g.D.money, 0); endRound(g); g.ctx.B = null;
  const run = copy(g.D.league.run); g.D.pendingInheritance = [{ from: g.D.roster[0] }];
  assert.equal(g.ctx.startLeagueRound(), false); assert.equal(g.ctx.B, null); assert.deepEqual(copy(g.D.league.run), run); assert.equal(g.D.money, 0);
});

test('lineup edits avoid duplicates, copy normal teams atomically and cannot change an active registration', () => {
  const g = fixture(), normal = copy(g.D.team); ready(g);
  const formations = copy(g.D.league.formations);
  assert.equal(g.ctx.setLeagueMember(1, 1, formations[0][0]), false); assert.deepEqual(copy(g.D.league.formations), formations);
  g.D.league.formations = [[], [], []]; assert.equal(g.ctx.copyLeagueTeam(0), true);
  const copied = copy(g.D.league.formations); assert.equal(g.ctx.copyLeagueTeam(1), false); assert.deepEqual(copy(g.D.league.formations), copied);
  assert.deepEqual(copy(g.D.team), normal);
  g.ctx.autoLeagueTeams(); const nine = copy(g.D.league.formations); assert.equal(new Set(nine.flat()).size, 9);
  g.ctx.startLeague('regional'); assert.equal(g.ctx.setLeagueMember(0, 0, ''), false); assert.equal(g.ctx.autoLeagueTeams(), false); assert.equal(g.ctx.withdrawLeague(), false);
  endRound(g); g.ctx.B = null; assert.equal(g.ctx.setLeagueMember(0, 0, ''), false);
  assert.equal(g.ctx.withdrawLeague(), true); assert.equal(g.ctx.setLeagueMember(0, 0, ''), true); assert.equal(g.D.league.registered.regional, true);
});

test('a foreign or replaced result cannot earn another tier medal or change the current registration', () => {
  const g = fixture(); ready(g, 'deepsea'); g.ctx.startLeague('regional'); const old = copy(g.ctx.B); finishEvent(g, [1, 1, 1]);
  g.ctx.B = null; g.ctx.startLeague('deepsea'); const current = copy(g.D);
  old.bt.end = { w: 0 }; g.ctx.B = old; g.ctx.finishCPU();
  assert.deepEqual(copy(g.D), current); assert.equal(g.ctx.B.reward, 0); assert.equal(g.ctx.leagueCleared('deepsea'), false);
});

test('league cards disclose upfront fees, frozen teams, no cash prizes and counters before enrollment', () => {
  const g = fixture(); ready(g, 'deepsea'); const html = g.ctx.leagueHTML();
  assert.match(html, /合計9人|9人/); assert.match(html, /全3試合/); assert.match(html, /2勝以上/);
  assert.match(html, /初回のみ/); assert.match(html, /500万/); assert.match(html, /1,500万/);
  assert.match(html, /登録時の能力・装備/); assert.match(html, /売上・通常の戦績・疲れ・年齢は進みません/);
  for (const hint of ['小刻みな攻撃', 'ぼうぎょを好み', 'ためと充電']) assert.ok(html.includes(hint));
  assert.match(html, /通常編成の3人を読み込む/);
});
