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
  assert.ok(from >= 0 && to > from, 'Shipped source exists: ' + start);
  return source.slice(from, to);
}

// A small tree, rather than canned selectors, exercises the shipped lobby's
// listeners, detached nodes, panel visibility, focus and preserved inputs.
function domFixture() {
  const document = { activeElement: null };
  class Node {
    constructor(tag, attrs = {}) {
      this.tagName = tag; this.attrs = attrs; this.children = []; this.parent = null;
      this.dataset = Object.fromEntries(Object.entries(attrs).filter(([key]) => key.startsWith('data-')).map(([key, value]) => [key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()), value]));
      this.id = attrs.id; this.hidden = Object.hasOwn(attrs, 'hidden'); this.open = Object.hasOwn(attrs, 'open');
      this.disabled = Object.hasOwn(attrs, 'disabled'); this.value = attrs.value || '';
      this.tabIndex = Object.hasOwn(attrs, 'tabindex') ? Number(attrs.tabindex) : 0;
    }
    get isConnected() { return this === view || !!(this.parent && this.parent.isConnected); }
    setAttribute(key, value) { this.attrs[key] = String(value); }
    getAttribute(key) { return this.attrs[key]; }
    focus(options) { document.activeElement = this; this.focusOptions = options; }
    append(node) { if (node.parent) node.parent.children = node.parent.children.filter(child => child !== node); node.parent = this; this.children.push(node); }
    replaceWith(node) {
      const parent = this.parent, index = parent.children.indexOf(this);
      if (node.parent) node.parent.children = node.parent.children.filter(child => child !== node);
      parent.children[index] = node; node.parent = parent; this.parent = null;
    }
    matches(selector) {
      if (selector[0] === '#') return this.id === selector.slice(1);
      if (selector[0] === '.') return (this.attrs.class || '').split(/\s+/).includes(selector.slice(1));
      if (/^\[.+\]$/.test(selector)) return Object.hasOwn(this.attrs, selector.slice(1, -1));
      return this.tagName === selector;
    }
    querySelectorAll(selector) {
      const parts = selector.trim().split(/\s+/), matches = [];
      const visit = node => {
        for (const child of node.children) {
          if (child.matches(parts.at(-1))) {
            let parent = child.parent, index = parts.length - 2;
            while (parent && index >= 0) { if (parent.matches(parts[index])) index--; parent = parent.parent; }
            if (index < 0) matches.push(child);
          }
          visit(child);
        }
      };
      visit(this); return matches;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    get innerHTML() { return this.markup || ''; }
    set innerHTML(html) {
      this.markup = html; for (const child of this.children) child.parent = null; this.children = [];
      const stack = [this], voids = new Set(['img', 'input', 'br', 'hr', 'meta', 'link']);
      for (const m of html.matchAll(/<(\/?)([a-z][\w:-]*)\b([^>]*?)>/gi)) {
        const tag = m[2].toLowerCase();
        if (m[1]) {
          for (let i = stack.length - 1; i > 0; i--) if (stack[i].tagName === tag) { stack.length = i; break; }
          continue;
        }
        const attrs = Object.fromEntries([...m[3].matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map(a => [a[1], a[2] || '']));
        const node = new Node(tag, attrs); stack.at(-1).append(node);
        if (!voids.has(tag)) stack.push(node);
      }
      for (const select of this.querySelectorAll('select')) {
        const options = select.querySelectorAll('option');
        select.value = (options.find(option => Object.hasOwn(option.attrs, 'selected')) || options[0] || {}).value || '';
      }
    }
  }
  const view = new Node('div', { id: 'view' });
  return { document, view, get: id => id === 'view' ? view : view.querySelector('#' + id) };
}

function fixture({ empty = false, room = null, tournament = false, league = false } = {}) {
  const g = createGame(20261214, { neutralEvents: true, noAchievements: true, noMissions: true, noGoals: true, noLogin: true });
  const ui = domFixture(), calls = { resets: 0, networkRenders: 0, lobbyRenders: 0, resumed: 0, fights: 0 };
  const ctx = g.ctx;
  Object.assign(ctx, {
    $: ui.get, document: ui.document, tab: 'battle', shownT: -1, pendingCode: room, OB_MAX: 30,
    NET: { role: null, room: null }, ON: () => !!ctx.NET.role,
    avatar: c => '<span class="ava" aria-label="' + c.name + '"></span>', itTxt: value => value,
    conditionHTML: () => '', obById: id => g.D.ob.find(c => c.id === id),
    cardHTML: c => '<button type="button" class="card" data-id="' + c.id + '">' + c.name + '</button>',
    misHTML: () => '', healthyEmployees: () => g.D.roster.filter(c => !c.sick && !c.inj),
    restAll() {}, autoTeam() {}, startCPU() {},
    vFight() { calls.fights++; }, resumeBusiness() { calls.resumed++; },
    netUI: {
      reset() { calls.resets++; },
      render() { calls.networkRenders++; const panel = ui.get('netPanel'); if (!panel.querySelector('input')) panel.innerHTML = '<input id="netCode" value=""><input id="netName" value="">'; }
    },
    renderLobby() { calls.lobbyRenders++; }, render() { ctx.vBattle(); }
  });
  g.run([
    'let saveHold=0;', section('function saveTogether(', '\n'),
    section('function rivalHTML(', '/* フレンド対戦用チーム'),
    section('const friendChars=', '/* ---------- 応用練習'),
    section('const PRACTICE={', 'function startTutorial()'),
    section('function activeBattle()', '\n')
  ].join('\n'));
  if (!empty) {
    g.D.roster = (league ? ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'] : ['A', 'B', 'C', 'reserve']).map(id => Object.assign(ctx.SF.newChar('N'), { id, name: id, inj: 0, sick: 0, fat: 0 }));
    g.D.team = ['A', 'B', 'C'];
  }
  if (league) { g.D.cleared[4] = true; g.D.money = 1500; ctx.autoLeagueTeams(); }
  if (tournament) {
    const opponents = copy(ctx.tournamentPreview('street').opponents);
    ctx.tournamentState().run = { id: 'hub-cup', kind: 'street', status: 'ready', round: 1, opponents,
      results: [{ matchId: 'hub-cup:0', round: 0, result: 0, reward: 15, period: 1, promo: [] }] };
  }
  ctx.vBattle();
  return { ...g, ...ui, calls, ctx, mode: () => g.run('battleHubUI.mode'), clickMode: key => ui.get('battleMode-' + key).onclick() };
}

function visibleModes(g) {
  return g.view.querySelectorAll('[data-battle-pane]').filter(p => !p.hidden).map(p => p.dataset.battlePane);
}

test('changing modes preserves online inputs, all cached opponents and company state without a render', () => {
  const g = fixture(), net = g.get('netPanel'), code = g.get('netCode'), name = g.get('netName');
  code.value = 'ABCD'; name.value = '入力中の名前';
  const before = copy(g.D), resets = g.calls.resets, renders = g.calls.networkRenders, saves = g.metrics.saves;
  for (const mode of ['friend', 'practice', 'tournament', 'league', 'cpu']) {
    g.clickMode(mode); assert.deepEqual(visibleModes(g), [mode]);
    const tabs = g.view.querySelectorAll('[data-battle-mode]');
    assert.equal(tabs.filter(t => t.getAttribute('aria-selected') === 'true')[0].dataset.battleMode, mode);
    assert.equal(tabs.filter(t => t.tabIndex === 0)[0].dataset.battleMode, mode);
    assert.equal(g.get('netPanel'), net); assert.equal(g.get('netCode'), code);
  }
  assert.equal(code.value, 'ABCD'); assert.equal(name.value, '入力中の名前');
  assert.deepEqual(copy(g.D), before); assert.equal(g.metrics.saves, saves);
  assert.equal(g.calls.resets, resets); assert.equal(g.calls.networkRenders, renders);
  assert.equal(g.get('battlePane-practice').querySelectorAll('[data-practice]').length, 3);
  assert.equal(g.get('battlePane-tournament').querySelectorAll('[data-tournament]').length, 3);
});

test('keyboard mode navigation wraps, focuses the selected tab and exposes the shared team only where relevant', () => {
  const g = fixture(); let prevented = 0;
  const key = k => g.get('battleMode-' + g.mode()).onkeydown({ key: k, preventDefault() { prevented++; } });
  key('ArrowLeft'); assert.equal(g.mode(), 'league'); assert.equal(g.get('battleTeamEditor').hidden, true);
  key('ArrowRight'); assert.equal(g.mode(), 'cpu'); assert.equal(g.get('battleTeamEditor').hidden, false);
  key('End'); assert.equal(g.mode(), 'league'); key('Home'); assert.equal(g.mode(), 'cpu');
  key('ArrowRight'); assert.equal(g.mode(), 'tournament'); assert.equal(g.get('battleTeamEditor').hidden, false);
  key('ArrowRight'); assert.equal(g.mode(), 'practice'); assert.equal(g.get('battleTeamEditor').hidden, true);
  assert.equal(g.document.activeElement, g.get('battleMode-practice'));
  assert.equal(g.document.activeElement.focusOptions.preventScroll, true); assert.equal(prevented, 6);
});

test('editing a tactic keeps the selected mode, open composition and the same online form with its draft', () => {
  const g = fixture(); g.clickMode('tournament');
  g.get('battleTeamEditor').open = true; g.view.querySelector('.pick').open = true;
  const net = g.get('netPanel'), code = g.get('netCode'); code.value = 'WXYZ';
  const opponents = copy({ rivals: g.D.rivals, tournaments: g.D.tournaments }), money = g.D.money;
  const select = g.view.querySelectorAll('[data-tactic]')[0], next = Object.keys(g.ctx.SF.TACTICS).find(key => key !== select.value);
  select.value = next; select.onchange();
  assert.equal(g.D.roster[0].tactic, next); assert.equal(g.mode(), 'tournament');
  assert.equal(g.get('battleTeamEditor').open, true); assert.equal(g.view.querySelector('.pick').open, true);
  assert.equal(g.get('netPanel'), net); assert.equal(g.get('netCode'), code); assert.equal(code.value, 'WXYZ');
  assert.equal(g.document.activeElement.dataset.tactic, 'A'); assert.equal(g.document.activeElement.focusOptions.preventScroll, true);
  assert.deepEqual(copy({ rivals: g.D.rivals, tournaments: g.D.tournaments }), opponents); assert.equal(g.D.money, money);
});

test('invitations and new rooms reveal friend mode, while an unchanged room preserves an explicit mode choice', () => {
  const g = fixture({ room: 'ABCD' }); assert.equal(g.mode(), 'friend');
  g.clickMode('cpu'); g.ctx.vBattle(); assert.equal(g.mode(), 'cpu');
  Object.assign(g.ctx.NET, { role: 'guest', room: 'ABCD' }); g.ctx.vBattle(); assert.equal(g.mode(), 'friend');
  g.clickMode('practice'); g.ctx.vBattle(); assert.equal(g.mode(), 'practice');
  Object.assign(g.ctx.NET, { role: 'guest', room: 'WXYZ' }); g.ctx.vBattle(); assert.equal(g.mode(), 'friend');
  g.view.querySelector('.fpick').open = true; g.view.querySelector('.fpick .card').onclick();
  assert.equal(g.mode(), 'friend'); assert.equal(g.view.querySelector('.fpick').open, true);
  assert.equal(g.ctx.NET.room, 'WXYZ'); assert.equal(g.ctx.NET.role, 'guest');
});

test('ongoing tournaments are surfaced immediately and the resume shortcut uses existing business and health guards', () => {
  const g = fixture({ tournament: true }); assert.equal(g.mode(), 'tournament');
  g.clickMode('cpu'); assert.ok(g.get('battleTournamentResume').isConnected);
  const before = copy(g.D.tournaments.run), money = g.D.money;
  g.D.lastKessan = { n: 1 }; g.ctx.vBattle(); g.get('battleTournamentResume').onclick();
  assert.equal(g.calls.resumed, 1); assert.equal(g.ctx.B, null); assert.deepEqual(copy(g.D.tournaments.run), before);
  g.D.lastKessan = null; g.D.roster[0].sick = 2; g.ctx.vBattle();
  assert.equal(g.get('battleTournamentResume').disabled, true);
  g.get('battleTournamentResume').onclick(); assert.equal(g.ctx.B, null); assert.equal(g.D.money, money);
  g.D.roster[0].sick = 0; g.ctx.vBattle(); g.get('battleTournamentResume').onclick();
  assert.equal(g.ctx.B.tournamentId, 'hub-cup'); assert.equal(g.ctx.B.tournamentRound, 1);
  assert.deepEqual(copy(g.ctx.B.bt.teams[1].map(c => c.id)), before.opponents[1].team.map(c => c.id));
  assert.equal(g.D.money, money, 'Opening the saved next round never grants or spends currency');
});

test('an empty company can reach loaned practice without a hidden roster requirement', () => {
  const g = fixture({ empty: true }); assert.ok(g.get('toG')); assert.equal(g.get('battleTeamEditor'), null);
  g.clickMode('practice'); assert.deepEqual(visibleModes(g), ['practice']); assert.equal(g.get('tutGo').disabled, true);
  const before = copy(g.D); g.get('battlePane-practice').querySelector('[data-practice]').onclick();
  assert.equal(g.ctx.B.practice, 'pc'); assert.ok(g.ctx.B.bt.teams.flat().every(c => c.id.startsWith('lesson-')));
  assert.deepEqual(copy(g.D), before, 'The loaned lesson does not touch the empty company');
});

test('stale mode and tactic callbacks cannot change a replacement lobby or an active battle', () => {
  const g = fixture(), oldTab = g.get('battleMode-friend'), oldTactic = g.view.querySelector('[data-tactic]');
  g.ctx.vBattle(); const before = copy(g.D), mode = g.mode();
  oldTab.onclick(); oldTactic.value = 'charge'; oldTactic.onchange();
  assert.equal(g.mode(), mode); assert.deepEqual(copy(g.D), before);
  g.ctx.B = { bt: { end: null } }; const battle = g.ctx.B;
  g.get('battleMode-friend').onclick(); const liveTactic = g.view.querySelector('[data-tactic]'); liveTactic.value = 'charge'; liveTactic.onchange();
  assert.equal(g.ctx.B, battle); assert.equal(g.mode(), mode); assert.deepEqual(copy(g.D), before);
});

test('paid league enrollment previews the debit, cancels safely and stale confirmation buttons cannot charge again', () => {
  const g = fixture({ league: true });
  g.ctx.leagueState().cleared.regional = true; g.ctx.vBattle(); g.clickMode('league');
  assert.equal(g.get('battleTeamEditor').hidden, true);
  const start = () => g.view.querySelectorAll('[data-league-start]').find(b => b.dataset.leagueStart === 'deepsea');
  start().onclick();
  assert.match(g.view.innerHTML, /初回登録料：500万/); assert.match(g.view.innerHTML, /登録後の予算：1,000万/);
  const old = g.view.querySelector('[data-league-confirm]'); assert.equal(g.document.activeElement, old);
  assert.equal(g.D.money, 1500); g.get('leagueCancel').onclick(); old.onclick();
  assert.equal(g.D.money, 1500); assert.equal(g.ctx.B, null);
  start().onclick(); const current = g.view.querySelector('[data-league-confirm]'); current.onclick();
  assert.equal(g.D.money, 1000); assert.equal(g.D.per.inv, 500); assert.equal(g.D.league.registered.deepsea, true);
  assert.equal(g.ctx.B.leagueRound, 0); assert.equal(g.mode(), 'league');
  current.onclick(); assert.equal(g.D.money, 1000);
});

test('league selectors reject a duplicate employee, preserve normal teams and keep the current slot focused', () => {
  const g = fixture({ league: true }), initial = copy(g.D.team); g.clickMode('league');
  const selectors = g.view.querySelectorAll('[data-league-member]'); assert.equal(selectors.length, 9);
  const target = selectors[3], before = copy(g.D.league.formations); target.value = before[0][0]; target.onchange();
  assert.deepEqual(copy(g.D.league.formations), before); assert.deepEqual(copy(g.D.team), initial);
  assert.equal(g.document.activeElement.dataset.leagueMember, target.dataset.leagueMember);
  const next = g.view.querySelectorAll('[data-league-member]')[3]; next.value = ''; next.onchange();
  assert.equal(g.D.league.formations[1][0], ''); assert.deepEqual(copy(g.D.team), initial);
  const stale = next; g.ctx.B = { bt: { end: null }, leagueId: 'active' }; stale.value = before[1][0]; stale.onchange();
  assert.equal(g.D.league.formations[1][0], '');
});

test('the ordinary Lv5 room stays available while the optional rematch unlocks only after its first clear', () => {
  const g = fixture();
  const ordinary = () => g.view.querySelectorAll('[data-cpu]').find(b => b.dataset.cpu === '4');
  assert.equal(ordinary().disabled, false);
  assert.equal(g.get('chairmanRematchStart').disabled, true);
  assert.match(g.view.innerHTML, /通常のCPU Lv5・会長室に勝つと開放/);
  g.D.cleared[4] = true; g.ctx.vBattle();
  const button = g.get('chairmanRematchStart'); assert.equal(button.disabled, false);
  assert.equal(ordinary().disabled, false, 'Unlocking the challenge never replaces normal Lv5');
  const normalOpponents = copy(g.D.rivals.teams[4]), money = g.D.money, lineup = copy(g.D.team);
  button.onclick(); assert.ok(g.ctx.B.chairmanRematchId); assert.equal(g.ctx.B.cpu, 4);
  assert.deepEqual(copy(g.D.rivals.teams[4]), normalOpponents); assert.deepEqual(copy(g.D.team), lineup); assert.equal(g.D.money, money);
  const id = g.ctx.B.chairmanRematchId; button.onclick(); assert.equal(g.ctx.B.chairmanRematchId, id);
});

test('a detached rematch button cannot start a challenge and current unhealthy or pending teams remain blocked', () => {
  const g = fixture(); g.D.cleared[4] = true; g.ctx.vBattle();
  const stale = g.get('chairmanRematchStart'); g.ctx.vBattle();
  assert.equal(stale.isConnected, false); stale.onclick(); assert.equal(g.ctx.B, null);
  g.D.roster[0].sick = 2; g.ctx.vBattle();
  assert.equal(g.get('chairmanRematchStart').disabled, true); g.get('chairmanRematchStart').onclick(); assert.equal(g.ctx.B, null);
  g.D.roster[0].sick = 0; g.D.lastKessan = { n: 1 }; g.ctx.vBattle();
  assert.equal(g.get('chairmanRematchStart').disabled, true);
});
