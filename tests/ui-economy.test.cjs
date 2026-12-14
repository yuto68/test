const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
function section(start, end) {
  const first = html.indexOf(start);
  const last = html.indexOf(end, first + start.length);
  assert.ok(first >= 0 && last > first, `Source section exists: ${start}`);
  return html.slice(first, last);
}
// The battle hub also previews league enemies. Use the shipped species, rarity
// and equipment definitions while keeping this suite's focused UI overrides.
const engine = vm.runInNewContext(section('const SF=(()=>{', 'if(typeof module!==') + '\nSF;');

// Run the actual game functions against a small DOM adapter. No browser/network
// APIs or live save data are used by these regression tests.
function game() {
  const tactics = {
    balanced: {k: 'balanced', n: '標準', d: 'バランスよく戦う'},
    assault: {k: 'assault', n: '攻勢', d: '攻撃を優先する'},
    guard: {k: 'guard', n: '守勢', d: '防御を優先する'}
  };
  const nodes = new Map();
  const allRarity = ['N', 'R', 'SR'].map(r => ({dataset: {allr: r}}));
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, {
      innerHTML: '', focus() {}, isConnected: true, replaceWith() {}, querySelector: () => null,
      querySelectorAll: selector => selector === '[data-allr]' ? allRarity : []
    });
    return nodes.get(id);
  };
  const context = vm.createContext({
    D: {money: 100, per: {n: 1, ev: 'none', games: 0, bonus: 0}, fac: {}, roster: [],
      team: [], fteam: [], cleared: {}, hist: [], mis: [], cap: 50, tutDone: true},
    SF: {...engine, DEPT: ['営業部', '総務部'], power: c => c.pw || 100,
      STATS: ['pow', 'spd', 'sta', 'tec', 'ref', 'tgh'].map(k => [k, k]), STAT_CAP: 130,
      titleIdx: () => 0, title: () => '平社員', age: c => c.age0 || 30,
      retAge: () => 65, severance: () => 1, aff: () => 1,
      TACTICS: tactics,
      tacticOf: value => tactics[typeof value === 'string' ? value : value.tactic] || tactics.balanced,
      cultureOf: value => ({k: value || 'balanced', n: '標準', d: '社風の説明'}),
      cpuTeam: (level, era) => Array.from({length: 3}, (_, i) =>
        employee(`cpu-${level}-${era}-${i}`, '総務部', {traits: [], st: Object.fromEntries(['pow', 'spd', 'sta', 'tec', 'ref', 'tgh'].map(k => [k, 30])), cap: Object.fromEntries(['pow', 'spd', 'sta', 'tec', 'ref', 'tgh'].map(k => [k, 100]))}))},
    $: node,
    esc: value => String(value).replace(/[&<>"']/g, c =>
      ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])),
    avatar: () => '', artImg: () => '', rarB: rarity => `<span>${rarity}</span>`,
    itTxt: item => item || '手ぶら', synHTML: () => '', ftHTML: () => '',
    B: null, S: null, pendingCode: null, ON: () => false, vFight: () => {}, tab: 'battle',
    bulkMode: 'retire', bulkDept: '', MOVE_TO: 20,
    netUI: {reset() {}, render() {}}, renderLobby() {},
    saveD() {}, sfx() {}, hist() {}, toast() {}, setTimeout() {}, applyMods() {}, render() {},
    BULKGO() {}, go() {}, startTutorial() {}, startCPU() {},
    autoTeam() {}, restAll() {}, resumeBusiness() {},
    document: {querySelector: () => null}
  });
  const run = code => vm.runInContext(code, context);
  run([
    section('const PULL1=', 'const RANKS='),
    section('function pendingBusiness()', '\n'),
    section('function activeBattle()', '\n'),
    section('function healthyEmployees()', '\n'),
    section('const FAC=[', '/* 大型プロジェクト'),
    section('const MIS={', 'function newMissions()'),
    section('const CASES={', 'function newCases()'),
    section('const CPU=[', '/* フレンド対戦用チーム'),
    'const byId=id=>D.roster.find(c=>c.id===id); let bulk=null;',
    section('function misAdd(', 'function misBattle('),
    section('function misHTML()', 'function spend('),
    section('function spend(', 'function addSales('),
    section('function conditionHTML(', 'let bulk=null;'),
    section('function vRoster()', 'function bindTransfer()'),
    section('function BULKGO()', '/* ---------- 育成 ---------- */'),
    section('function casesHTML(', 'function startTutorial()'),
    section('const BATTLE_HUB_MODES=', 'function ftHTML()'),
    section('function financeHTML()', 'function vHome()')
  ].join('\n'));
  return {run, nodes, allRarity, context};
}

function employee(id, dept = '営業部', overrides = {}) {
  return {id, name: id, dept, rar: 'N', item: 'fist', lock: false,
    age0: 30, fat: 0, inj: 0, sick: 0, ...overrides};
}

test('hiring event description and charged ten-hire price agree', () => {
  const g = game();
  assert.equal(g.run('pull10Cost()'), 180);
  g.run('D.per.ev="hire"');
  assert.equal(g.run('pull10Cost()'), 140);
  assert.equal(g.run('EVENTS.hire.d'), '10人採用が140万');
});

test('CPU offer includes business conditions, facility and debt modifiers', () => {
  const g = game();
  g.context.D.roster = [employee('A')];
  g.context.D.team = ['A'];
  const scenarios = [
    {ev: 'none', debt: 0, pr: 0, n: 1, win: 15, loss: 5},
    {ev: 'boom', debt: 0, pr: 0, n: 1, win: 23, loss: 8},
    {ev: 'slump', debt: 0, pr: 0, n: 1, win: 11, loss: 4},
    {ev: 'none', debt: 1, pr: 0, n: 1, win: 12, loss: 4},
    {ev: 'none', debt: 0, pr: 2, n: 1, win: 18, loss: 5},
    {ev: 'boom', debt: 1, pr: 3, n: 11, win: 36, loss: 6}
  ];
  for (const s of scenarios) {
    Object.assign(g.context.D.per, {ev: s.ev, debt: s.debt, n: s.n});
    g.context.D.fac.pr = s.pr;
    assert.equal(g.run('cpuReward(0)'), s.win, JSON.stringify(s));
    assert.equal(g.run('cpuReward(0,false)'), s.loss, JSON.stringify(s));
    g.run('vBattle()');
    const rewards = [...g.nodes.get('view').innerHTML.matchAll(/勝つと売上\+(\d+)万/g)];
    assert.equal(Number(rewards[0][1]), s.win);
  }
});

test('mission shown reward equals money and accounting bonus actually credited', () => {
  for (const [event, expected] of [['none', 8], ['deal', 16]]) {
    const g = game();
    g.context.D.per.ev = event;
    g.context.D.mis = [{k: 'e_win', c: 0, done: false}];
    assert.match(g.run('misHTML()'), new RegExp(`・\\+${expected}万`));
    g.run('misAdd("win")');
    assert.equal(g.context.D.money, 100 + expected);
    assert.equal(g.context.D.per.bonus, expected);
    assert.match(g.run('misHTML()'), new RegExp(`達成・\\+${expected}万`));
    g.run('misAdd("win")');
    assert.equal(g.context.D.money, 100 + expected, 'Completed mission is paid only once');
  }
});

test('team position and retirement indicators do not hide health conditions', () => {
  const g = game();
  g.context.person = employee('A', '営業部', {inj: 2, sick: 3, age0: 64});
  const selected = g.run('cardHTML(person,0,false,{on:true,slot:"1"})');
  assert.match(selected, /class="flag"[^>]*>1<\/span>/);
  assert.match(selected, /ケガ・あと2回休養/);
  assert.match(selected, /出場不可[\s\S]*体調不良・あと3回休養/);
  const retiring = g.run('cardHTML(person,0,false)');
  assert.match(retiring, /定年まで1年/);
  assert.match(retiring, /出場不可[\s\S]*体調不良・あと3回休養/);
  g.context.D.roster = [g.context.person];
  g.context.D.team = ['A'];
  g.run('vBattle()');
  const view = g.nodes.get('view').innerHTML;
  assert.match(view, /class="slots"[\s\S]*?出場不可[\s\S]*?体調不良・あと3回休養/);
  assert.match(view, /data-cpu="0" disabled aria-describedby="cpuBlock"/);
  assert.match(view, /出場できません：A/);
});

test('CPU still permits one healthy employee, while every case requires three', () => {
  const g = game();
  g.context.D.roster = [employee('A')];
  g.context.D.team = ['A'];
  g.context.D.cases = [{k: 'perf', lv: 0, cl: '取引先', pay: 22, done: false}];
  g.run('vBattle()');
  let view = g.nodes.get('view').innerHTML;
  assert.doesNotMatch(view.match(/<button[^>]*data-cpu="0"[^>]*>/)[0], /disabled/);
  assert.match(view, /data-case="0" disabled aria-describedby="caseBlock0"/);
  assert.match(view, /社員3人を編成してください/);
  g.context.D.roster.push(employee('B'), employee('C'));
  g.context.D.team = ['A', 'B', 'C'];
  g.run('vBattle()');
  view = g.nodes.get('view').innerHTML;
  assert.doesNotMatch(view.match(/<button[^>]*data-case="0"[^>]*>/)[0], /disabled/);
  g.context.D.roster[2].sick = 2;
  g.run('vBattle()');
  view = g.nodes.get('view').innerHTML;
  assert.match(view, /data-case="0" disabled aria-describedby="caseBlock0"/);
  assert.match(view, /出場できません：C/);
});

test('bulk selection applies to visible employees and never includes locked employees', () => {
  const g = game();
  g.context.D.roster = [employee('営業N'), employee('総務N', '総務部'),
    employee('営業R', '営業部', {rar: 'R'}), employee('保護N', '営業部', {lock: true})];
  g.context.D.rf = {s: 'pw', d: '営業部', r: '', l: ''};
  g.run('bulk=new Set();vRoster()');
  g.allRarity[0].onclick();
  assert.equal(g.run('JSON.stringify([...bulk])'), '["営業N"]');
  assert.match(g.nodes.get('view').innerHTML, /表示中のNを選ぶ/);
  assert.match(g.nodes.get('view').innerHTML, /非表示になった社員の選択は解除/);
});

test('changing a roster filter clears employees no longer visible from bulk selection', () => {
  const g = game();
  g.context.D.roster = [employee('営業N'), employee('総務N', '総務部')];
  g.run('bulk=new Set();vRoster()');
  g.allRarity[0].onclick();
  assert.equal(g.run('bulk.size'), 2);
  g.nodes.get('rfD').onchange({target: {value: '営業部'}});
  assert.equal(g.run('JSON.stringify([...bulk])'), '["営業N"]');
  g.nodes.get('rfD').onchange({target: {value: '総務部'}});
  assert.equal(g.run('bulk.size'), 0);
  g.nodes.get('rfD').onchange({target: {value: ''}});
  assert.equal(g.run('bulk.size'), 0, 'Hidden selections do not return when the filter is cleared');
});

test('roster search combines normalized words across rarity, department and traits', () => {
  const g = game();
  g.context.D.roster = [employee('佐藤 花子', '営業部', {rar: 'SR', traits: ['根性']}),
    employee('佐藤 太郎', '総務部', {rar: 'SR', traits: ['根性']}),
    employee('営業 新人', '営業部', {rar: 'N', traits: ['根性']})];
  g.context.D.rf = {q: 'ＳＲ　営業 根性'};
  g.run('vRoster()');
  const view = g.nodes.get('view').innerHTML;
  assert.deepEqual([...view.matchAll(/data-id="([^"]+)"/g)].map(m => m[1]), ['佐藤 花子']);
  assert.match(view, /1人を表示中（全3人）/);
  assert.equal(g.context.D.roster.length, 3, 'Searching does not change the saved roster');
});

test('health filter distinguishes unavailable employees from fatigue and can be cleared', () => {
  const g = game();
  g.context.D.roster = [employee('元気'), employee('疲労', '営業部', {fat: 80}),
    employee('ケガ', '営業部', {inj: 2}), employee('病気', '営業部', {sick: 2})];
  g.run('vRoster()');
  const ids = () => [...g.nodes.get('view').innerHTML.matchAll(/data-id="([^"]+)"/g)].map(m => m[1]);
  g.nodes.get('rfH').onchange({target: {value: 'ready'}});
  assert.deepEqual(ids(), ['元気', '疲労']);
  g.nodes.get('rfH').onchange({target: {value: 'tired'}});
  assert.deepEqual(ids(), ['疲労']);
  g.nodes.get('rfH').onchange({target: {value: 'unwell'}});
  assert.deepEqual(ids(), ['ケガ', '病気']);
  g.nodes.get('clearRosterFilters').onclick();
  assert.equal(ids().length, 4);
});

test('submitting a search clears hidden retirement selections and preserves protected employees', () => {
  const g = game();
  g.context.D.roster = [employee('佐藤'), employee('鈴木'), employee('保護 佐藤', '営業部', {lock: true})];
  g.run('bulk=new Set();vRoster()');
  g.allRarity[0].onclick();
  assert.equal(g.run('bulk.size'), 2);
  g.context.$('rfQ').value = '佐藤';
  let prevented = false;
  g.nodes.get('rosterSearch').onsubmit({preventDefault() {prevented = true;}});
  assert.equal(prevented, true);
  assert.equal(g.run('JSON.stringify([...bulk])'), '["佐藤"]');
  assert.equal(g.context.D.rf.q, '佐藤');
  g.nodes.get('clearRosterFilters').onclick();
  assert.equal(g.run('JSON.stringify([...bulk])'), '["佐藤"]', 'Clearing a search never restores hidden retirement selections');
});

test('home finance breakdown separates spend, investment and carried budget', () => {
  const g = game();
  Object.assign(g.context.D.per, {sales: 60, bonus: 10, spend: 90, inv: 300});
  g.context.D.money = 700;
  const report = g.run('financeHTML()');
  assert.match(report, /今期のお金の流れ[\s\S]*?-20万/);
  assert.match(report, /設備投資[\s\S]*?−300万/);
  assert.match(report, /いま使える予算[\s\S]*?700万/);
  assert.match(report, /あと20万の売上・報酬で収支が0/);
  g.context.D.per.spend = 70;
  const even = g.run('financeHTML()');
  assert.match(even, /今期のお金の流れ[\s\S]*?\+0万/);
  assert.doesNotMatch(even, /あと\d+万の売上/);
});

test('bulk department transfer charges once only for employees who actually move', () => {
  const g = game();
  g.context.D.roster = [employee('A', '営業部', {lock: true}), employee('B', '総務部'), employee('C')];
  g.context.D.team = ['A', 'B'];
  g.context.D.mis = [{k: 'e_mv', c: 0, done: false}];
  const result = g.run('moveSelectedEmployees(["A","A","B","missing"],"総務部")');
  assert.equal(result.count, 1);
  assert.equal(result.cost, 20);
  assert.equal(g.context.D.money, 85, '20万 cost and one 5万 mission reward');
  assert.equal(g.context.D.per.spend, 20);
  assert.equal(g.context.D.per.policyChosen, true);
  assert.deepEqual(g.context.D.roster.map(c => c.dept), ['総務部', '総務部', '営業部']);
  assert.equal(g.context.D.roster[0].lock, true, 'Retirement protection survives a department change');
  assert.deepEqual(g.context.D.team, ['A', 'B']);
  assert.equal(g.run('moveSelectedEmployees(["A","B"],"総務部")'), false);
  assert.equal(g.context.D.money, 85, 'Repeating the completed move cannot charge or reward again');
});

test('bulk department transfer is atomic when funds or authorization become unavailable', () => {
  const g = game();
  g.context.D.roster = [employee('A'), employee('B')];
  g.context.D.money = 30;
  const before = JSON.stringify(g.context.D);
  assert.equal(g.run('moveSelectedEmployees(["A","B"],"総務部")'), false);
  assert.equal(JSON.stringify(g.context.D), before, 'No partial transfer when the total 40万 is unaffordable');
  g.context.D.money = 100;
  g.context.B = {bt: {end: null}};
  assert.equal(g.run('moveSelectedEmployees(["A"],"総務部")'), false);
  g.context.B = null;
  g.context.D.lastKessan = {n: 1};
  assert.equal(g.run('moveSelectedEmployees(["A"],"総務部")'), false);
  g.context.D.lastKessan = null;
  assert.equal(g.run('moveSelectedEmployees(["A"],"架空部署")'), false);
  assert.equal(g.context.D.money, 100);
  assert.equal(g.context.D.roster[0].dept, '営業部');
});

test('bulk department selection includes protected employees and removes newly hidden selections', () => {
  const g = game();
  g.context.D.roster = [employee('A', '営業部', {lock: true}), employee('B', '総務部')];
  g.run('vRoster()');
  g.nodes.get('bulkMoveOn').onclick();
  g.nodes.get('bulkAllVisible').onclick();
  assert.equal(g.run('JSON.stringify([...bulk])'), '["A","B"]');
  g.nodes.get('bulkMoveDept').onchange({target: {value: '総務部'}});
  assert.match(g.nodes.get('view').innerHTML, /実際に異動する社員：1人/);
  assert.match(g.nodes.get('view').innerHTML, /合計20万/);
  g.nodes.get('rfD').onchange({target: {value: '営業部'}});
  assert.equal(g.run('JSON.stringify([...bulk])'), '["A"]');
  g.nodes.get('clearRosterFilters').onclick();
  assert.equal(g.run('JSON.stringify([...bulk])'), '["A"]');
});

test('bulk retirement rechecks pending business and protection after confirmation', () => {
  const g = game();
  g.context.D.roster = [employee('A'), employee('B')];
  g.run('bulk=new Set(["A","B"]);vRoster()');
  const action = g.nodes.get('bulkGo');
  action.onclick();
  g.context.D.lastKessan = {n: 1};
  action.onclick();
  assert.equal(g.context.D.roster.length, 2, 'Deferring a report does not authorize pending staff changes');
  g.context.D.lastKessan = null;
  g.context.D.roster[0].lock = true;
  action.onclick();
  assert.deepEqual(g.context.D.roster.map(c => c.id), ['A'], 'A newly protected employee is excluded at execution');
  assert.equal(g.context.D.money, 101);
});

test('detached retirement controls and transfer mode cannot execute a stale retirement', () => {
  const g = game();
  g.context.D.roster = [employee('A')];
  g.run('bulk=new Set(["A"]);vRoster()');
  const action = g.nodes.get('bulkGo');
  action.onclick();
  action.isConnected = false;
  action.onclick();
  assert.equal(g.context.D.roster.length, 1);
  action.isConnected = true;
  g.context.bulkMode = 'move';
  action.onclick();
  assert.equal(g.context.D.roster.length, 1);
  assert.equal(g.context.D.money, 100);
});
