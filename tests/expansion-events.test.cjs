'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createGame } = require('../scripts/simulate-economy.cjs');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));

function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, 'Shipped source section exists: ' + start);
  return source.slice(from, to);
}

// Reuse the economic simulator's actual SF, recruitment, accounting, missions,
// promotion, OJT and fiscal closing. Only browser presentation is substituted.
function fixture(saved) {
  const g = createGame(20261214, { neutralEvents: true, noAchievements: true, noMissions: true, noGoals: true, noLogin: true });
  if (typeof g.ctx.dailyProgress !== 'function') g.run(section('/* ---------- デイリー・回復アイテム ---------- */', '/* ---------- デイリー・回復アイテム 終わり ---------- */'));
  if (saved) {
    for (const key of Object.keys(g.D)) delete g.D[key];
    Object.assign(g.D, copy(saved));
  } else g.hire(10);
  const writes = [], storage = {}, calls = { resumed: 0 };
  Object.assign(g.ctx, {
    sv(key, data) { storage[key] = copy(data); writes.push(copy(data)); },
    vFight() {}, render() {}, toast() {}, tab: 'battle', shownT: -1,
    resumeBusiness() { calls.resumed++; },
    itTxt: value => value, esc: value => String(value),
    window: { scrollTo() {}, __autoT: 0 }
  });
  g.run(section('let saveHold=0;', 'const selC=') + '\n' +
    section('function teamBlockReason(', '/* フレンド対戦用チーム') + '\n' +
    section('function activeBattle()', '\n') + '\n' +
    section('const PRACTICE={', 'function startTutorial()') + '\n' +
    section('const TUT=[', 'const promoQ=[];'));
  return { ...g, writes, storage, calls };
}

function company(data) {
  const out = copy(data);
  delete out.practice;
  delete out.tournaments;
  return out;
}

function endRound(g, winner = 0) {
  // Prescribed outcomes test the real settlement boundary, not combat odds.
  g.ctx.B.bt.end = { w: winner };
  g.ctx.finishCPU();
}

function businessUI(g) {
  const doc = { modals: [], activeElement: null };
  doc.body = { style: { overflow: '' }, appendChild(m) { doc.modals.push(m); } };
  doc.createElement = () => {
    const m = { attrs: {}, nodes: [],
      get isConnected() { return doc.modals.includes(this); },
      setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener() {}, remove() { doc.modals = doc.modals.filter(x => x !== this); },
      querySelectorAll(s) { return this.nodes.filter(n => s.startsWith('#') ? n.id === s.slice(1) : s === '[data-business-later]' && n.later); },
      querySelector(s) { return this.querySelectorAll(s)[0] || null; },
      set innerHTML(html) {
        this.nodes = [...html.matchAll(/<button\b([^>]*)>/g)].map(match => {
          const id = /\bid="([^"]+)"/.exec(match[1]);
          return { id: id && id[1], later: /data-business-later/.test(match[1]), focus() {}, get isConnected() { return m.isConnected; } };
        });
      }
    };
    return m;
  };
  doc.querySelector = s => s === '.modal' ? doc.modals[0] || null : s === '.modal[data-business]' ? doc.modals.find(m => m.attrs['data-business']) || null : doc.modals.map(m => m.querySelector(s)).find(Boolean) || null;
  Object.assign(g.ctx, { document: doc, $: id => doc.querySelector('#' + id),
    avatar: () => '', coName: () => '検証会社', syncBusinessReady() {}, BGM: { play() {} } });
  g.run(section('function restoreBusiness()', '/* ロック：'));
  return { doc, click(id) { const node = g.ctx.$(id); assert.ok(node && node.onclick, 'Actual business callback: ' + id); node.onclick(); } };
}

test('individual and bulk free rest save daily progress even without ordinary missions and permit one reward after reload', () => {
  const g = fixture(), c = g.D.roster[0], money = g.D.money;
  assert.equal(g.D.mis.length, 0, 'The daily hook must run outside the ordinary mission loop');
  Object.assign(c, { fat: 80, inj: 2, sick: 2 });
  const beforeWrites = g.writes.length;
  g.ctx.doTrain(c, 'rest');
  assert.equal(g.D.daily.done.rest, true); assert.equal(g.D.daily.claimed.rest, false);
  assert.equal(g.D.money, money); assert.equal(g.D.per.spend, 0);
  assert.equal(g.writes.length, beforeWrites + 1);
  const rested = g.storage['salary-save'];
  assert.equal(rested.daily.done.rest, true);
  assert.equal(rested.roster.find(x => x.id === c.id).sick, 1);
  assert.equal(rested.roster.find(x => x.id === c.id).inj, 1);
  assert.equal(g.ctx.restAll(), 1);
  assert.equal(c.sick, 0); assert.equal(c.inj, 0); assert.equal(g.D.money, money);
  const restored = fixture(g.storage['salary-save']);
  assert.equal(restored.ctx.claimDaily('rest'), true);
  assert.equal(restored.D.money, money + 5); assert.equal(restored.D.per.bonus, 5);
  const paid = restored.storage['salary-save'];
  assert.equal(paid.daily.claimed.rest, true); assert.equal(paid.money, money + 5); assert.equal(paid.per.bonus, 5);
  const replay = fixture(paid);
  assert.equal(replay.ctx.claimDaily('rest'), false); assert.equal(replay.ctx.restAll(), 0);
  assert.equal(replay.D.money, money + 5); assert.equal(replay.writes.length, 0);
});

test('the three loaned lessons resolve real actions without changing company money, health, age or records', () => {
  const g = fixture(), initial = company(g.D);
  for (const [key, move, event] of [['pc', 'A', 'charge-break'], ['guard', 'X', 'hit'], ['affinity', 'S2', 'swap']]) {
    g.ctx.startPractice(key);
    assert.ok(g.ctx.B.bt.teams.flat().every(f => f.id.startsWith('lesson-')));
    g.ctx.choose(move);
    assert.equal(g.ctx.B.practiceSuccess, true, key);
    assert.equal(g.ctx.B.bt.t, 1);
    assert.ok(g.ctx.B.bt.log[0].ev.some(e => e.reason === event || e.k === event), key);
    assert.deepEqual(company(g.D), initial, 'No real employee or accounting effect from ' + key);
  }
  assert.equal(g.D.practice.completed, true);
  assert.equal(g.ctx.eventHonors().filter(x => x.earned).length, 1);
  const saved = copy(g.D);
  g.ctx.startPractice('pc'); g.ctx.choose('A'); g.ctx.finishCPU();
  assert.deepEqual(copy(g.D), saved, 'Replaying the lesson cannot add money or another badge');
});

test('wrong lesson choices remain failures and retry restores the same loaned starting state', () => {
  const g = fixture();
  for (const [key, wrong] of [['pc', 'X'], ['guard', 'A'], ['affinity', 'S1']]) {
    g.ctx.startPractice(key); const first = copy(g.ctx.B.bt);
    g.ctx.choose(wrong);
    assert.equal(g.ctx.B.practiceSuccess, false, key);
    assert.equal(g.D.practice.cleared[key], false);
    g.ctx.startPractice(key);
    assert.deepEqual(copy(g.ctx.B.bt), first, 'Retry resets charge, HP, roster and battle log');
    g.ctx.B = null;
  }
});

test('legacy saves expose read-only unearned honors and lazily initialize the new fields', () => {
  const g = fixture(), before = JSON.stringify(g.D);
  assert.ok(g.ctx.eventHonors().every(x => !x.earned));
  assert.equal(JSON.stringify(g.D), before, 'Reading the honors does not write a save');
  g.D.practice = 'old'; g.D.tournaments = [];
  assert.doesNotThrow(() => g.ctx.practiceState());
  assert.doesNotThrow(() => g.ctx.tournamentState());
  assert.equal(g.D.practice.completed, false);
  assert.equal(g.D.tournaments.seq, 0);
  g.D.practice = { cleared: { pc: 'false', guard: 1 }, completed: 'true' };
  assert.equal(g.ctx.practiceState().completed, false);
  assert.ok(Object.values(g.D.practice.cleared).every(value => value === false));
});

test('tournament preview is fixed for all rounds and a partial match reloads paused at the exact saved turn', () => {
  const g = fixture(), preview = copy(g.ctx.tournamentPreview('industry'));
  g.ctx.startTournament('industry');
  assert.deepEqual(copy(g.D.tournaments.run.opponents), preview.opponents);
  assert.deepEqual(copy(g.ctx.B.bt.teams[1].map(f => f.id)), preview.opponents[0].team.map(c => c.id));
  const money = g.D.money;
  g.ctx.choose('T');
  const battle = copy(g.ctx.B.bt), restored = fixture(g.storage['salary-save']);
  assert.equal(restored.ctx.restoreTournamentBattle(), true);
  assert.deepEqual(copy(restored.ctx.B.bt), battle);
  assert.equal(restored.ctx.B.paused, true);
  assert.equal(restored.ctx.B.auto, false);
  assert.equal(restored.D.games, 0);
  assert.equal(restored.D.money, money);
  restored.ctx.choose('T');
  assert.deepEqual(copy(restored.ctx.B.bt), battle, 'Paused callbacks cannot secretly play a turn');
  restored.ctx.resumeTournament(); restored.ctx.choose('T');
  assert.equal(restored.ctx.B.bt.t, battle.t + 1);
  assert.deepEqual(copy(restored.D.tournaments.run.opponents), preview.opponents, 'Fighting never mutates previewed employees');
});

test('an actual tournament round reaches a result through SF.resolve and credits exactly one match', () => {
  const g = fixture(); g.ctx.startTournament('street');
  let limit = 0;
  while (!g.ctx.B.bt.end && limit++ < 400) g.ctx.choose(g.ctx.SF.cpuPick(g.ctx.B.bt, 0, 4));
  assert.ok(g.ctx.B.bt.end && g.ctx.B.bt.log.length > 0);
  assert.equal(g.D.games, 1);
  assert.equal(g.D.per.games, 1);
  assert.equal(g.D.tournaments.run.results.length, 1);
  assert.equal(g.D.tournaments.run.results[0].reward, g.ctx.B.reward);
  const before = JSON.stringify(g.D); g.ctx.finishCPU();
  assert.equal(JSON.stringify(g.D), before);
});

test('later-period tournaments keep valid over-cap NPC previews, reload the same battle and settle once', () => {
  let grownStats = 0;
  for (const period of [2, 31]) for (const kind of ['street', 'industry', 'board']) {
    const g = fixture(); g.D.per.n = period;
    const preview = copy(g.ctx.tournamentPreview(kind));
    grownStats += preview.opponents.flatMap(o => o.team).reduce((sum, c) => sum + g.ctx.SF.STATS.filter(([k]) => c.st[k] > c.cap[k]).length, 0);
    assert.deepEqual(copy(g.ctx.tournamentPreview(kind)), preview, `Period ${period} ${kind}: valid NPC growth cannot reroll the preview`);
    g.ctx.startTournament(kind);
    assert.ok(g.ctx.B && g.D.tournaments.run, `Period ${period} ${kind}: enrollment starts normally`);
    assert.deepEqual(copy(g.D.tournaments.run.opponents), preview.opponents);
    g.ctx.choose('T');
    const battle = copy(g.ctx.B.bt), restored = fixture(g.storage['salary-save']);
    assert.equal(restored.ctx.restoreTournamentBattle(), true);
    assert.deepEqual(copy(restored.ctx.B.bt), battle);
    assert.equal(restored.ctx.B.paused, true);
    assert.deepEqual(copy(restored.D.tournaments.run.opponents), preview.opponents);
    restored.ctx.resumeTournament();
    const money = restored.D.money;
    endRound(restored);
    assert.equal(restored.D.games, 1);
    assert.equal(restored.D.money, money + restored.ctx.B.reward);
    assert.equal(restored.D.tournaments.run.results.length, 1);
    const staleResult = copy(restored.ctx.B); staleResult.settled = false;
    const replay = fixture(restored.storage['salary-save']), paidMoney = replay.D.money;
    replay.ctx.B = staleResult; replay.ctx.finishCPU();
    assert.equal(replay.D.money, paidMoney, 'Reloading an old result never credits its round twice');
    assert.equal(replay.D.games, 1);
    assert.equal(replay.D.tournaments.run.results.length, 1);
  }
  assert.ok(grownStats > 0, 'The regression includes actual CPU growth above recruit training caps');
});

test('a tournament round shares normal CPU accounting, promotion, fatigue and OJT', () => {
  const g = fixture();
  const lead = g.D.roster.find(c => c.id === g.D.team[0]), sub = g.D.roster.find(c => !g.D.team.includes(c.id));
  lead.w = 4; lead.sub = sub.id; sub.sick = 2;
  const beforeStats = Object.values(sub.st).reduce((a, b) => a + b, 0);
  g.ctx.startTournament('street');
  const ordinary = fixture(g.D);
  ordinary.ctx.B = copy(g.ctx.B);
  delete ordinary.ctx.B.tournamentId; delete ordinary.ctx.B.tournamentRound; delete ordinary.ctx.B.matchId;
  g.ctx.SF.setRng(() => 0.5); ordinary.ctx.SF.setRng(() => 0.5);
  endRound(g); endRound(ordinary);
  assert.deepEqual(company(g.D), company(ordinary.D));
  assert.equal(g.D.games, 1);
  assert.equal(lead.w, 5);
  assert.equal(lead.fat, 8);
  assert.equal(sub.sick, 1);
  assert.ok(Object.values(sub.st).reduce((a, b) => a + b, 0) > beforeStats, 'The actual subordinate receives OJT growth');
});

test('three prescribed wins grant one championship badge with no currency beyond normal round revenue', () => {
  const g = fixture(), money = g.D.money;
  g.ctx.startTournament('street');
  for (let round = 0; round < 3; round++) {
    endRound(g);
    if (round < 2) { g.ctx.B = null; g.ctx.startTournamentRound(); }
  }
  const run = g.D.tournaments.run;
  assert.equal(run.status, 'won');
  assert.equal(run.round, 3);
  assert.equal(g.D.games, 3);
  assert.equal(g.D.money - money, run.results.reduce((s, r) => s + r.reward, 0));
  assert.equal(g.D.tournaments.champions.street, true);
  assert.equal(g.ctx.eventHonors().filter(x => x.earned).length, 1);
  const restored = fixture(g.storage['salary-save']);
  assert.equal(restored.ctx.restoreTournamentBattle(), false, 'A completed cup never restarts its paid final');
  assert.equal(restored.D.tournaments.champions.street, true);
});

test('a later defeat or draw ends the cup while keeping every previously settled round', () => {
  for (const winner of [1, -1]) {
    const g = fixture(), money = g.D.money;
    g.ctx.startTournament('street'); endRound(g);
    const first = g.D.tournaments.run.results[0].reward;
    g.ctx.B = null; g.ctx.startTournamentRound(); endRound(g, winner);
    assert.equal(g.D.tournaments.run.status, 'lost');
    assert.equal(g.D.tournaments.run.results.length, 2);
    assert.equal(g.D.money, money + first + g.ctx.B.reward);
    assert.equal(g.D.tournaments.champions.street, undefined);
    assert.equal(winner === -1 ? g.D.tot.d : g.D.tot.l, 1);
  }
});

test('replayed old result objects and foreign cup IDs cannot pay twice after reload or another enrollment', () => {
  const g = fixture(); g.ctx.startTournament('street'); endRound(g);
  const paid = copy(g.ctx.B); paid.settled = false;
  const restored = fixture(g.storage['salary-save']), amount = restored.D.money;
  restored.ctx.B = copy(paid); restored.ctx.finishCPU();
  assert.equal(restored.D.money, amount);
  assert.equal(restored.D.games, 1);
  assert.equal(restored.D.tournaments.run.round, 1);
  restored.ctx.B = null; restored.ctx.withdrawTournament();
  restored.ctx.startTournament('industry'); const id = restored.D.tournaments.run.id;
  restored.ctx.B = copy(paid); restored.ctx.finishCPU();
  assert.equal(restored.ctx.B.reward, 0);
  assert.equal(restored.D.money, amount);
  assert.equal(restored.D.tournaments.run.id, id);
  assert.equal(restored.D.tournaments.run.results.length, 0);
});

test('the closing report, retirement queue and round settlement are one saved transaction and resume after explicit rehiring', () => {
  const g = fixture();
  const retiree = g.D.roster.find(c => c.id === g.D.team[0]); retiree.age0 = 64; retiree.yr = 0;
  Object.assign(g.D.per, { games: 9, sales: 135, w: 6, l: 3 });
  g.ctx.startTournament('street');
  const beforeWrites = g.writes.length; endRound(g);
  assert.equal(g.writes.length, beforeWrites + 1, 'No partial financial save appears before the round ledger');
  const saved = g.storage['salary-save'];
  assert.equal(saved.per.n, 2);
  assert.equal(saved.lastKessan.n, 1);
  assert.ok(saved.pendingRetire.includes(retiree.id));
  assert.equal(saved.tournaments.run.round, 1);
  assert.equal(saved.tournaments.run.results[0].period, 1);
  const restored = fixture(saved), ui = businessUI(restored), money = restored.D.money;
  restored.ctx.startTournamentRound();
  assert.equal(restored.ctx.B, null);
  assert.equal(ui.doc.modals[0].attrs['data-business'], 'closing');
  ui.click('kok');
  assert.equal(ui.doc.modals[0].attrs['data-business'], 'retire');
  assert.equal(restored.ctx.B, null);
  ui.click('rh');
  assert.equal(restored.ctx.pendingBusiness(), false);
  assert.equal(restored.D.roster.find(c => c.id === retiree.id).rehire, 1);
  assert.ok(restored.D.money < money, 'Only the explicit rehire choice charges the normal fee');
  restored.ctx.startTournamentRound();
  assert.equal(restored.ctx.B.tournamentRound, 1);
  assert.equal(restored.D.per.games, 0, 'The next round is not credited merely by starting it');
  assert.deepEqual(copy(restored.D.tournaments.run.opponents), saved.tournaments.run.opponents, 'The new fiscal period does not reroll the enrolled opponents');
});

test('pending inheritance and unhealthy teams block the next round without spending or replacing the run', () => {
  const g = fixture(); g.ctx.startTournament('street'); endRound(g); g.ctx.B = null;
  const before = copy(g.D.tournaments.run), money = g.D.money;
  g.D.pendingInheritance = [{ from: { id: 'retired' }, kind: 'retire' }];
  g.ctx.startTournamentRound();
  assert.equal(g.calls.resumed, 1);
  assert.equal(g.ctx.B, null);
  g.D.pendingInheritance = [];
  g.D.roster.find(c => c.id === g.D.team[0]).sick = 2;
  g.ctx.startTournamentRound();
  assert.equal(g.ctx.B, null);
  assert.deepEqual(copy(g.D.tournaments.run), before);
  assert.equal(g.D.money, money);
});

test('withdrawal is available only between rounds, preserves earnings and permits a different unique cup', () => {
  const g = fixture(); g.ctx.startTournament('street');
  const firstID = g.D.tournaments.run.id;
  g.ctx.withdrawTournament();
  assert.equal(g.D.tournaments.run.status, 'fighting');
  endRound(g); g.ctx.B = null;
  const money = g.D.money;
  g.ctx.withdrawTournament();
  assert.equal(g.D.tournaments.run.status, 'withdrawn');
  assert.equal(g.D.tournaments.run.results.length, 1);
  assert.equal(g.D.money, money);
  g.ctx.startTournament('board');
  assert.notEqual(g.D.tournaments.run.id, firstID);
  assert.equal(g.D.money, money, 'New enrollment remains free');
});

test('cards disclose three rounds, free entry, normal aging, the paid result and loaned practice safeguards', () => {
  const g = fixture();
  const html = g.ctx.eventCardsHTML(g.D.team.map(id => g.D.roster.find(c => c.id === id)));
  assert.equal((html.match(/data-practice=/g) || []).length, 3);
  assert.equal((html.match(/data-tournament=/g) || []).length, 3);
  assert.equal((html.match(/相手の3人と装備を見る/g) || []).length, 9);
  assert.match(html, /参加する（無料）/);
  assert.match(html, /売上・戦績・疲れ・年齢・決算も進みます/);
  assert.match(html, /優勝の追加通貨はありません/);
  assert.match(html, /予算・戦績・年齢・体調・育成は変わりません/);
});

test('damaged saved results or opponent stats stop the cup with an explanation and never alter credited money', () => {
  const original = fixture(); original.ctx.startTournament('street'); endRound(original);
  const paid = copy(original.storage['salary-save']);
  for (const damage of [
    r => { r.results[0] = null; },
    r => { r.results[0].reward = '15'; },
    r => { r.results[0].promo = [null]; },
    r => { r.results[0].round = 2; },
    r => { r.status = 'unknown'; },
    r => { r.opponents[1].team[0].st.pow = 'broken'; }
  ]) {
    const data = copy(paid); damage(data.tournaments.run);
    const g = fixture(data), before = company(g.D);
    assert.doesNotThrow(() => g.ctx.restoreTournamentBattle());
    assert.equal(g.D.tournaments.run, null);
    assert.equal(g.ctx.B, null);
    assert.match(g.D.tournaments.notice, /精算済みの予算/);
    assert.deepEqual(company(g.D), before);
    assert.match(g.ctx.eventCardsHTML(g.D.team.map(id => g.D.roster.find(c => c.id === id))), /保存された大会の進行を読み込めなかった/);
  }
});

test('a malformed active battle cannot settle or lock the company permanently after reload', () => {
  const original = fixture(); original.ctx.startTournament('street');
  const data = copy(original.storage['salary-save']);
  data.tournaments.run.battle.bt.teams[0][0].hp = 'broken';
  const g = fixture(data), before = company(g.D);
  assert.equal(g.ctx.restoreTournamentBattle(), false);
  assert.equal(g.ctx.B, null);
  assert.equal(g.D.tournaments.run.status, 'withdrawn');
  assert.match(g.D.tournaments.run.notice, /保存された試合/);
  assert.deepEqual(company(g.D), before);
  g.ctx.startTournament('industry');
  assert.ok(g.ctx.B && !g.ctx.B.bt.end, 'The user can explicitly enter a fresh free cup');
});

test('fighter UI exposes pending charge and temporary substitute effects without inventing expired bonuses', () => {
  const g = fixture(); Object.assign(g.ctx, { avatar: () => '', rarB: () => '' });
  g.run(section('const affMark=', 'let shownT=-1;'));
  g.ctx.startPractice('pc');
  const bt = g.ctx.B.bt, fighter = g.ctx.SF.cur(bt, 0);
  fighter.timerDue = 1; fighter.pinchUntil = 1;
  const shown = g.ctx.ftrHTML(bt, 0, 'fMe');
  assert.match(shown, /充電予約中：このターンを無被弾・無交代/);
  assert.match(shown, /代打：次の手の会心率\+20ポイント/);
  fighter.timerDue = 0; bt.t = 1;
  const expired = g.ctx.ftrHTML(bt, 0, 'fMe');
  assert.doesNotMatch(expired, /充電予約中|代打：/);
});
