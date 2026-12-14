'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');

function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, 'Source section exists: ' + start);
  return source.slice(from, to);
}

function game() {
  const nodes = new Map(), saves = [], notices = [];
  let html = '', focused = null, ctx;
  const view = {
    get innerHTML() { return html; },
    set innerHTML(next) {
      for (const node of nodes.values()) node.isConnected = false;
      nodes.clear(); html = next;
      for (const m of next.matchAll(/<select id="([^"]+)" data-company-look="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
        const selected = /<option value="([^"]+)"[^>]*\bselected\b/.exec(m[3]);
        const node = { id: m[1], dataset: { companyLook: m[2] }, value: selected?.[1], isConnected: true,
          focus() { focused = this.id; } };
        nodes.set(node.id, node);
      }
    },
    querySelectorAll(selector) { return selector === '[data-company-look]' ? [...nodes.values()] : []; }
  };
  ctx = vm.createContext({
    D: { co: { body: '社史テスト', kabu: 'pre', boss: '社長' }, money: 150, roster: [], ob: [], team: [],
      per: { n: 2, games: 0, w: 0, l: 0, sales: 0, spend: 0 }, cap: 50, cleared: {}, tot: {}, ach: {} },
    CAP_MAX: 150, RANKS: [[0, '零細'], [1500, '中小'], [4000, '中堅'], [10000, '大企業'], [25000, '財閥']],
    IMG: { ok: true, n: { m: 2, f: 2 }, dir: 'img/', ext: '.png' },
    $: id => id === 'view' ? view : nodes.get(id) || null,
    esc: value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    saveD: () => saves.push(JSON.parse(JSON.stringify(ctx.D))),
    toast: text => notices.push(text), sfx() {}, hist() {}, setTimeout() {}, showEnding() {},
    eventHonors: () => [{ id: 'practice', name: '応用練習修了章', earned: !!ctx.D.practice?.completed },
      { id: 'street', name: '商店街大会 優勝章', earned: !!ctx.D.tournaments?.champions?.street }]
  });
  const run = code => vm.runInContext(code, ctx);
  run(section('const SF=(()=>{', 'if(typeof module!==') + '\nglobalThis.SF=SF;');
  let seed = 16;
  ctx.SF.setRng(() => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; });
  run([
    section('const coName=', '\n'), section('const T_=', '\n'), section('const maxTitle=', '\n'),
    section('const ACH=', '/* 採用時のNEW判定'), section('function dexScan(', 'let achBusy='),
    section('let achBusy=', 'function showEnding('), section('function vAch(', '/* ---------- 設定'),
    section('function imgPath(', 'const rarB=')
  ].join('\n'));
  const employee = (rar = 'N', dept = '総務部') => {
    const c = ctx.SF.newChar(rar); c.dept = dept; ctx.D.roster.push(c); return c;
  };
  const gameplay = () => JSON.parse(JSON.stringify({ money: ctx.D.money, per: ctx.D.per, roster: ctx.D.roster,
    ob: ctx.D.ob, team: ctx.D.team, tot: ctx.D.tot, score: ctx.D.score, practice: ctx.D.practice, tournaments: ctx.D.tournaments }));
  return { ctx, run, employee, gameplay, view, nodes, saves, notices, focused: () => focused };
}

test('old saves receive collection defaults and affordable first-hire rewards without changing gameplay', () => {
  const g = game(); g.employee('N'); g.ctx.D.dex = { sp: { human: 1 } };
  const before = g.gameplay();
  assert.equal(g.ctx.collectionScan(), true);
  assert.deepEqual(g.gameplay(), before);
  const c = g.ctx.D.collection;
  assert.equal(c.episodes.arrival, 2); assert.equal(c.episodes.dept_general, 2);
  assert.equal(c.owned.card_note, 2); assert.equal(c.owned.card_prism, undefined);
  assert.equal(c.selected.card, 'card_classic'); assert.equal(c.selected.seal, 'seal_round');
  assert.equal(c.selected.office, 'office_midnight');
  assert.equal(g.ctx.collectionScan(), false, 'Repeating the scan is idempotent');
  assert.equal(g.saves.length, 0, 'The scanner leaves persistence to the surrounding action');
  g.ctx.vAch(); assert.match(g.view.innerHTML, /会社の装い/); assert.match(g.view.innerHTML, /会社の社史/);
  assert.match(g.view.innerHTML, /NまたはRの社員が課長以上になる/);
  assert.doesNotMatch(g.view.innerHTML, /class="modal/);
});

test('normal achievement checks persist new stories once and do not create cosmetic cash bonuses', () => {
  const g = game(); g.employee('N'); const before = g.gameplay();
  g.ctx.achCheck();
  assert.equal(g.saves.length, 1); assert.equal(g.saves[0].collection.owned.card_note, 2);
  assert.deepEqual(g.gameplay(), before);
  g.ctx.achCheck(); g.ctx.achCheck(); assert.equal(g.saves.length, 1);
});

test('N/R promotion and training unlock persistent looks even after the employee leaves', () => {
  const g = game(); const c = g.employee('N'); c.tr = 10; c.w = 15;
  g.ctx.achCheck();
  assert.equal(g.ctx.D.collection.owned.seal_growth, 2);
  assert.equal(g.ctx.D.collection.owned.seal_master, 2);
  assert.equal(g.ctx.chooseCompanyLook('seal', 'seal_master'), true);
  const saved = JSON.parse(JSON.stringify(g.saves.at(-1)));
  const replay = game(); replay.ctx.D = saved; replay.ctx.D.roster = []; replay.ctx.D.ob = []; replay.ctx.D.team = [];
  replay.ctx.collectionScan();
  assert.equal(replay.ctx.D.collection.episodes.ordinary_manager, 2);
  assert.equal(replay.ctx.companyLook('seal').id, 'seal_master');
  assert.match(replay.ctx.companySealHTML('採用決定'), /seal_master/);
  assert.match(replay.ctx.companyStoriesHTML(), /普通の社員の新しい肩書き/);
});

test('team stories require three distinct employees and unlock the relevant appearance once', () => {
  const g = game(), a = g.employee(), b = g.employee(), c = g.employee();
  g.ctx.D.team = [a.id, b.id, b.id]; g.ctx.collectionScan();
  assert.equal(g.ctx.D.collection.episodes.same_team, undefined);
  g.ctx.D.team = [a.id, b.id, c.id]; g.ctx.collectionScan();
  assert.equal(g.ctx.D.collection.episodes.same_team, 2);
  assert.equal(g.ctx.D.collection.owned.office_atelier, 2);
  b.dept = '営業部'; c.dept = '経理部'; g.ctx.collectionScan();
  assert.equal(g.ctx.D.collection.episodes.cross_team, 2);
  assert.equal(g.ctx.D.collection.owned.card_team, 2);
  assert.equal(g.ctx.D.collection.owned.office_garden, 2);
  g.ctx.D.team = []; g.ctx.collectionScan();
  assert.equal(g.ctx.D.collection.owned.card_team, 2, 'Unlocked looks do not disappear after changing teams');
});

test('the original three-species achievement keeps its requirement while five-species completion is cosmetic', () => {
  const g = game(); g.ctx.D.dex = { sp: { alien: 1, fish: 1, tanuki: 1 } };
  g.ctx.collectionScan();
  assert.equal(g.run('ACH.find(x=>x[0]==="sp3")[4]()'), true);
  assert.equal(g.ctx.D.collection.owned.card_prism, undefined);
  g.ctx.D.dex.sp.robot = 1; g.ctx.collectionScan();
  assert.equal(g.ctx.D.collection.owned.card_prism, undefined);
  g.ctx.D.dex.sp.tsukumogami = 1;
  const before = g.gameplay(); g.ctx.collectionScan();
  assert.equal(g.ctx.D.collection.owned.card_prism, 2);
  assert.deepEqual(g.gameplay(), before);
  assert.equal(g.run('ACH.find(x=>x[0]==="sp3")[3]'), 100);
});

test('practice and tournament awards are read without consuming or altering their progress', () => {
  const g = game(); g.ctx.D.practice = { cleared: { pc: true, guard: true, affinity: true }, completed: true };
  g.ctx.D.tournaments = { seq: 7, champions: { street: true, industry: false }, run: null };
  const before = g.gameplay(); g.ctx.collectionScan();
  assert.deepEqual(g.gameplay(), before);
  assert.equal(g.ctx.D.collection.owned.office_lab, 2);
  assert.equal(g.ctx.D.collection.owned.seal_champion, 2);
  assert.match(g.ctx.companyHonorsHTML(), /応用練習修了章/);
  assert.match(g.ctx.companyHonorsHTML(), /商店街大会 優勝章/);
});

test('appearance selections are free, have no combat effect, reject locked/unknown choices and survive reload', () => {
  const g = game(); const c = g.employee(); c.tr = 10; g.ctx.collectionScan();
  const before = g.gameplay(), power = g.ctx.SF.power(c), state = JSON.stringify(g.ctx.D);
  assert.equal(g.ctx.chooseCompanyLook('card', 'card_prism'), false);
  assert.equal(g.ctx.chooseCompanyLook('office', 'missing'), false);
  assert.equal(g.ctx.chooseCompanyLook('__proto__', 'constructor'), false);
  assert.equal(JSON.stringify(g.ctx.D), state); assert.equal(g.saves.length, 0);
  assert.equal(g.ctx.chooseCompanyLook('card', 'card_note'), true);
  assert.equal(g.ctx.chooseCompanyLook('seal', 'seal_growth'), true);
  assert.deepEqual(g.gameplay(), before); assert.equal(g.ctx.SF.power(c), power);
  assert.equal(g.saves.length, 2);
  assert.equal(g.ctx.chooseCompanyLook('card', 'card_note'), false);
  assert.equal(g.saves.length, 2, 'Selecting the current style is a no-op');
  const next = game(); next.ctx.D = JSON.parse(JSON.stringify(g.saves.at(-1))); next.ctx.vAch();
  assert.equal(next.ctx.companyLook('card').id, 'card_note');
  assert.equal(next.ctx.companyLook('seal').id, 'seal_growth');
  assert.match(next.ctx.companyIdentityHTML(), /company-namecard card_note/);
  assert.match(next.ctx.companyIdentityHTML(), /company-seal seal_growth/);
});

test('the actual collection selectors apply the selected look, restore focus and ignore detached controls', () => {
  const g = game(); g.employee(); g.ctx.vAch();
  const control = g.nodes.get('companyLook-card');
  assert.equal(control.value, 'card_classic');
  control.value = 'card_note'; control.onchange();
  assert.equal(g.ctx.D.collection.selected.card, 'card_note');
  assert.equal(g.nodes.get('companyLook-card').value, 'card_note');
  assert.equal(g.focused(), 'companyLook-card');
  assert.equal(control.isConnected, false);
  const saved = JSON.stringify(g.ctx.D), writes = g.saves.length;
  control.value = 'card_classic'; control.onchange();
  assert.equal(JSON.stringify(g.ctx.D), saved); assert.equal(g.saves.length, writes);
});

test('corrupt appearance IDs fall back safely and imported company/episode text is escaped', () => {
  const g = game(); g.employee();
  g.ctx.D.collection = { episodes: { arrival: '<img src=x onerror=alert(1)>' }, owned: { 'evil-class': 1 },
    selected: { card: 'evil-class', office: '" onmouseover="bad', seal: '__proto__' } };
  g.ctx.D.co.body = '<script>bad</script>'; g.ctx.D.co.boss = '<img src=x onerror=bad>';
  g.ctx.collectionScan();
  assert.equal(g.ctx.companyLook('card').id, 'card_classic');
  assert.equal(g.ctx.companyLook('office').id, 'office_midnight');
  assert.equal(g.ctx.companyLook('seal').id, 'seal_round');
  const html = g.ctx.companyCollectionHTML() + g.ctx.companyStoriesHTML();
  assert.doesNotMatch(html, /<script>bad|<img src=x|onmouseover="bad|class="[^"]*evil-class/);
  assert.match(html, /&lt;script&gt;bad/); assert.match(html, /&lt;img/);
});

test('new species use PNG portraits with SVG fallback and unknown species stay drawn', () => {
  const g = game(); const c = g.employee();
  for (const sp of ['robot', 'tsukumogami']) {
    c.sp = sp; c.name = '<new employee>';
    const markup = g.ctx.avatar(c,80);
    assert.match(markup, new RegExp('src="img/' + sp + '_[12]\\.png"')); assert.match(markup, /<svg hidden /);
    assert.match(markup, /aria-label="&lt;new employee&gt;の顔"/);
  }
  c.sp = 'future-species';
  assert.match(g.ctx.avatar(c,80), /^<svg/); assert.doesNotMatch(g.ctx.avatar(c,80), /<img|src=/);
  c.sp = 'human'; assert.match(g.ctx.avatar(c,80), /<img/);
});
