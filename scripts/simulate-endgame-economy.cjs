#!/usr/bin/env node
'use strict';

// Financial sensitivity scenarios: call the shipped reward, spend/invest and
// closing functions with prescribed wins. This is not a player win-rate study.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { createGame } = require('./simulate-economy.cjs');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'salary.html'), 'utf8');
const seed = 20261214;
const clone = value => JSON.parse(JSON.stringify(value));

function financialGame(config = {}) {
  const g = createGame(seed, { startMoney: config.money ?? 100000, noLogin: true, noAchievements: true, noMissions: true, noGoals: true, neutralEvents: true });
  g.D.per.n = config.period ?? 31;
  g.D.fac = config.facilities === false ? {} : { pr: 3, hq: 3 };
  g.D.mega = config.listing === false ? {} : { ipo: 1 };
  g.D.roster = []; // Deliberately isolate fiscal flows from ageing and staffing.
  g.D.goal = null;
  return g;
}

function closePeriod(g, config = {}, payments = []) {
  const opening = g.D.money, period = g.D.per.n, wins = config.wins ?? 10;
  Object.assign(g.D.per, { ev: config.event ?? 'none', policy: config.policy ?? 'sales', policyChosen: true });
  for (const payment of payments) {
    assert.ok(g.D.money >= payment.cost, 'The hypothetical investment must be affordable');
    g.ctx.invest(payment.cost);
  }
  if (config.expenses) {
    assert.ok(g.D.money >= config.expenses);
    g.ctx.spend(config.expenses);
  }
  const winPay = g.run(`cpuReward(${config.level ?? 4},true)`), lossPay = g.run(`cpuReward(${config.level ?? 4},false)`);
  for (let i = 0; i < 10; i++) {
    const won = Math.floor((i + 1) * wins / 10) > Math.floor(i * wins / 10);
    g.ctx.addSales(won ? winPay : lossPay, won);
  }
  const report = clone(g.D.lastKessan), m = report.bonusMultipliers;
  // Reference formula from fdfa6d0; no historical wallet or save is recalculated.
  const oldClosing = report.bal < 0 ? 0 : Math.round((report.base + report.bal * .3) * report.bm * m.event * m.office * m.listing);
  assert.equal(report.games, 10);
  assert.ok(Number.isSafeInteger(g.D.money) && g.D.money >= 0);
  const row = {
    period, wins, losses: 10 - wins, level: (config.level ?? 4) + 1,
    event: g.D.lastKessan.ev, policy: g.D.lastKessan.policy,
    opening, winPay, lossPay, sales: report.sales, expenses: report.spend,
    investments: report.inv, payments, operatingProfit: report.bal,
    closing: report.total, oldClosing, cashGain: g.D.money - opening,
    oldFormulaCashGain: g.D.money - opening + oldClosing - report.total,
    closingReduction: oldClosing - report.total, ending: g.D.money,
    bonusTiers: report.bonusTiers, bonusMultipliers: m
  };
  g.D.lastKessan = null; // Explicit report acknowledgement; there are no retirees.
  return row;
}

const configurations = [
  { key: 'opening', label: '第1期・Lv1・標準・設備なし', period: 1, level: 0, policy: 'balanced', facilities: false, listing: false },
  { key: 'late-entry', label: '第31期・Lv1・営業・設備最大・上場', level: 0 },
  { key: 'late-basic', label: '第31期・Lv5・標準・設備なし', policy: 'balanced', facilities: false, listing: false },
  { key: 'late-max', label: '第31期・Lv5・営業・設備最大・上場' },
  { key: 'late-boom', label: '同条件・好景気', event: 'boom' },
  { key: 'late-slump', label: '同条件・不景気', event: 'slump' },
  { key: 'late-90', label: '同条件・平穏・9勝1敗', wins: 9 },
  { key: 'late-70', label: '同条件・平穏・7勝3敗', wins: 7 }
];
const spendingPlan = [
  { period: 31, label: '地方支社', cost: 3000 },
  { period: 35, label: '海底支社', cost: 10000 },
  { period: 35, label: '海底リーグの新規挑戦', cost: 500 },
  { period: 40, label: '宇宙支社', cost: 30000 },
  { period: 40, label: '宇宙リーグの新規挑戦', cost: 1500 }
];

function projection(invest) {
  const g = financialGame(), rows = [];
  for (let period = 31; period <= 100; period++) rows.push(closePeriod(g, {}, invest ? spendingPlan.filter(p => p.period === period) : []));
  return { label: invest ? '所定の支社投資・参加費を支払う会計例' : '追加投資なしの会計例', opening: 100000, periods: rows.length, endPeriod: 100, totalInvestment: rows.reduce((s, r) => s + r.investments, 0), ending: g.D.money, cashGain: g.D.money - 100000, rows };
}

function harnessSmoke() {
  const g = createGame(seed, { noLogin: true, noAchievements: true, noMissions: true, noGoals: true });
  const initial = g.open().money;
  assert.equal(g.ctx.claimDaily('login'), true);
  const actualBattle = g.battle(false, 0, false, true);
  assert.equal(g.ctx.claimDaily('cpu'), true);
  assert.equal(g.ctx.claimDaily('cpu'), false);
  g.D.roster[0].fat = 10;
  g.ctx.restAll();
  assert.equal(g.ctx.claimDaily('rest'), true);
  assert.equal(g.ctx.claimDaily('rest'), false);
  assert.equal(g.D.money, initial + actualBattle.pay + 20);
  return { model: 'actual-auto', prescribedOutcome: null, actualBattle, initial, dailyClaimed: 20, ending: g.D.money, dailyState: clone(g.D.daily) };
}

function main() {
  const rows = configurations.map(config => ({ key: config.key, label: config.label, ...closePeriod(financialGame(config), config) }));
  assert.equal(rows.find(r => r.key === 'opening').cashGain, 248);
  assert.equal(rows.find(r => r.key === 'late-max').cashGain, 7102);
  const investmentExample = closePeriod(financialGame(), {}, [{ label: '1億の任意投資', cost: 10000 }]);
  assert.equal(investmentExample.closing, rows.find(r => r.key === 'late-max').closing);
  const report = {
    date: '2026-12-14', source: 'salary.html', sourceSha256: crypto.createHash('sha256').update(source).digest('hex'), seed,
    moneyUnit: '万',
    method: {
      sourceFunctions: ['cpuReward', 'addSales', 'invest', 'spend', 'settlementBonusTiers', 'settlementProfitBonus'],
      earlyCurve: 'Profit through 2,000 retains 30%. Only the next 8,000 is at 10%, then the part above 10,000 at 5%. Base 20, win rate, office, listing and event multipliers remain.',
      outcomes: 'Wins are prescribed sensitivity inputs, not measured win probabilities. Normal columns use ten wins; labelled variants use nine or seven. The separate smoke test uses the real SF.resolve battle engine.',
      excluded: 'No goals, missions, daily claims, achievements, login bonuses, contract pay, random employee events, drops, training, recruitment or retirement in fiscal rows. Staffing is deliberately omitted to isolate income and investment accounting.',
      oldComparison: 'The oldClosing reference is the formula in fdfa6d0, applied to the same prescribed sales, expenses and multipliers. No player wallet or historical report is rewritten.',
      projection: 'Periods 31 through 100, ten wins on Lv5 every period, sales policy, PR3/HQ3, listed, neutral event each period. Starting cash 100,000 assumes already owned facilities. This is a cash-flow model, not a complete 70-period playthrough.',
      investmentAssumption: 'The sample plan assumes each challenge gate has already been cleared on the listed date. It calls the real invest function for the stated costs; it does not claim to test challenge completion, purchase eligibility or battle odds. Spending is optional, not a recurring forced fee.',
      daily: 'The repaired base harness loads actual daily, recovery and current weapon/shop code. Progress does not auto-pay; the smoke test explicitly claims each of the three daily rewards once.'
    },
    rows, investmentExample, spendingPlan,
    projections: [projection(false), projection(true)],
    actualHarnessSmoke: harnessSmoke()
  };
  const output = path.join(root, 'docs', 'endgame-economy-20261214.json');
  const markdown = path.join(root, 'docs', 'ENDGAME_ECONOMY_20261214.md');
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  const fmt = n => Number(n).toLocaleString('ja-JP');
  const table = rows.map(r => `| ${r.label} | ${fmt(r.sales)} | ${fmt(r.oldClosing)} → ${fmt(r.closing)} | ${fmt(r.oldFormulaCashGain)} → ${fmt(r.cashGain)} |`).join('\n');
  const body = [
    '# 終盤の資金バランス検証 — 2026-12-14',
    '',
    '## 調整内容',
    '',
    '資金残高・既存の所持品・育成結果は変更しない。決算で黒字に加算する率を区間ごとに変更し、通常の試合売上と既存倍率は維持した。',
    '',
    '| 黒字の区間（万） | その区間だけに掛ける率 |',
    '|---|---:|',
    '| 0〜2,000 | 30%（従来どおり） |',
    '| 2,000超〜10,000 | 10% |',
    '| 10,000超 | 5% |',
    '',
    '例：黒字4,860万なら 2,000×30%＋2,860×10%＝886万。本業20万と合わせ、勝率・不景気・会議室・上場の倍率を順に掛け、最後に整数へ丸める。全額の率を一度に下げないため、閾値を超えた瞬間に支給額が減る段差はない。赤字の期の決算ボーナスは従来どおり0。',
    '',
    '新レポートには計算方式・区間別対象額・倍率を保存する。改定前から確認待ちだった決算レポートは、確定済みの金額と旧30%方式を表示し、再計算しない。高額予算は「1億2,345万」のように表示し、小数の浮動小数点ノイズも表示に持ち込まない。',
    '',
    '## 1期10試合の収支試算',
    '',
    '**金額はすべて万。これは勝敗を入力した会計試算であり、実際の勝率予測ではない。** 特記がない行は10勝、追加支出なし。設備最大は広報Lv3・会議室Lv3、上場済み。報酬は実装の cpuReward と addSales を使用した。ログイン・デイリー・ミッション・目標・案件・実績報酬・社員イベントは含めていない。旧額は直前版 fdfa6d0 の参照式との比較。',
    '',
    '| 条件 | 対戦売上 | 決算ボーナス：旧→新 | 予算純増：旧→新 |',
    '|---|---:|---:|---:|',
    table,
    '',
    '## 大型投資の扱い',
    '',
    `同じ終盤条件で1億（10,000万）を invest で支払った場合、営業上の収支は${fmt(investmentExample.operatingProfit)}万、決算ボーナスは${fmt(investmentExample.closing)}万で投資なしと一致する。予算だけが正確に10,000万少なくなり、投資のために赤字判定や追加の決算減額は起きない。通常の採用・育成・武器などの経費は引き続き営業上の収支に含む。`,
    '',
    '地方支社3,000万・海底支社10,000万・宇宙支社30,000万は合計43,000万。上表の平穏・終盤・10勝条件で、他にお金を使わずゼロから貯めるなら約7期分の純増に相当する。既存の大きな貯金がある人は早く購入できるため、支社はリーグ攻略実績でも段階的に開放する。',
    '',
    '## 第31〜100期の会計モデル',
    '',
    '70期ともLv5に10勝、営業重視、広報・会議室最大、上場、平穏に固定。開始予算100,000万。社員の加齢・育成・入退社を扱わない、資金フローだけの試算。',
    '',
    '| 任意支出 | 合計投資 | 第100期末の予算 |',
    '|---|---:|---:|',
    ...report.projections.map(p => `| ${p.label} | ${fmt(p.totalInvestment)}万 | ${fmt(p.ending)}万 |`),
    '',
    '支出ありの例は、31期に地方支社、35期に海底支社と参加費500万、40期に宇宙支社と参加費1,500万を支払う。各購入条件はその時点で達成済みという前提であり、リーグ勝率やクリア日数の検証ではない。購入・参加は任意で、毎期の固定徴収は導入していない。',
    '',
    '**有限の追加要素をすべて遊び終えれば、資金は再び増える。** 今回の目的は増加速度を緩めて、控え社員の育成・リーグ攻略・支社開発という使う目標を増やすこと。将来の追加コンテンツを判断するときは、支社完了までの期間、リーグ参加回数・再挑戦回数、未使用社員数を確認する。貯金を失わせることを目標にしない。',
    '',
    '## 検証と再現',
    '',
    '- 新規テスト：区間境界・単調増加、黒字0〜2,000万と全既存倍率の128,064通りで旧支給額を維持、実際の10戦決算、投資と経費の区別、旧決算表示、保存済み倍率、高額表示、実バトルとデイリーの重複受取防止。',
    '- 基本ハーネスの読込漏れを修正。dailyProgress・回復アイテム・現在の武器購入処理を実コードから読み込む。デイリーは自動受取にせず、専用スモーク検証でログイン5万・休養5万・CPU戦10万をそれぞれ1回受け取る。',
    '- 実バトルのスモーク検証は1試合。勝率の統計を示すものではない。',
    '',
    '```sh',
    'node --test tests/endgame-economy.test.cjs tests/ui-economy.test.cjs tests/game-logic.test.cjs tests/continuity.test.cjs tests/gacha-presentation.test.cjs',
    'node scripts/simulate-endgame-economy.cjs',
    '```',
    '',
    '実測データ： [endgame-economy-20261214.json](endgame-economy-20261214.json)',
    '',
    `対象 salary.html SHA-256: ${report.sourceSha256}`,
    '',
    '統合後に再実行すれば、出力の対象ハッシュも統合版へ更新される。過去の economy-results-20261214.json は上書きしない。',
    ''
  ].join('\n');
  fs.writeFileSync(markdown, body);
  process.stdout.write(JSON.stringify({ output: path.relative(root, output), markdown: path.relative(root, markdown), rows: rows.map(r => ({ key: r.key, sales: r.sales, oldClosing: r.oldClosing, closing: r.closing, oldGain: r.oldFormulaCashGain, gain: r.cashGain })), projections: report.projections.map(({ rows, ...rest }) => rest), actualHarnessSmoke: report.actualHarnessSmoke }, null, 2) + '\n');
}

if (require.main === module) main();
module.exports = { financialGame, closePeriod, configurations, projection };
