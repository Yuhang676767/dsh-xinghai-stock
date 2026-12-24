import { newGame, advanceDay, buildView, trade, planTrade } from '../engine.js';

function summarizeSeed(seed, strategy) {
  let game = newGame({ seed });
  const start = buildView(game);
  const stockStart = Object.fromEntries(start.stocks.map((s) => [s.code, s.price]));
  let trades = 0;
  while (game.status === 'playing') {
    const view = buildView(game);
    if (strategy === 'buy-low') {
      // 每周买一手当天跌幅最大的股票
      if (view.day % 5 === 0) {
        const pick = view.stocks.slice().sort((a, b) => a.changePct - b.changePct)[0];
        try {
          const lots = Math.max(1, Math.floor(Math.min(view.cash * 0.25, 30000) / (pick.price * 100)));
          game = trade(game, { action: 'buy', code: pick.code, lots }).game;
          trades += 1;
        } catch {}
      }
    }
    const out = advanceDay(game);
    game = out.game;
  }
  const end = buildView(game);
  const returns = end.stocks.map((s) => ({
    code: s.code, name: s.name, ret: (s.price / stockStart[s.code] - 1) * 100,
  }));
  return {
    seed, strategy,
    totalReturnPct: end.totalReturnPct,
    indexReturnPct: end.indexReturnPct,
    maxDrawdownPct: end.maxDrawdownPct,
    temperature: end.temperature,
    trades,
    returns,
    endAssets: end.totalAssets,
    readUnread: end.unreadCount,
    cards: end.curriculum.reduce((n, c) => n + c.cards.length, 0),
  };
}

for (const seed of [12345, 7, 2026, 888888]) {
  const s = summarizeSeed(seed, 'idle');
  console.log(`\n=== seed ${seed} idle ===`);
  console.log('total', s.totalReturnPct, 'index', s.indexReturnPct, 'maxDD', s.maxDrawdownPct, 'temp', s.temperature);
  console.log(s.returns.map((r) => `${r.name} ${r.ret.toFixed(1)}%`).join(' | '));
}

const t = summarizeSeed(12345, 'buy-low');
console.log('\n=== seed 12345 buy-low ===', t.totalReturnPct, t.indexReturnPct, 'trades', t.trades);

// 检查玩家冲击、T+1、持仓、分红与确定性
let g = newGame({ seed: 12345 });
const v0 = buildView(g);
const rich = v0.stocks.find((s) => s.name === '极光游戏');
const p1 = planTrade(g, { action: 'buy', code: rich.code, lots: 50 });
console.log('\n极光 50 手冲击:', p1.priceBefore, '->', p1.priceAfter, p1.impactPct.toFixed(2) + '%', '均价', p1.avgPrice, '总花费', p1.total);
const r1 = trade(g, { action: 'buy', code: rich.code, lots: 50 });
g = r1.game;
console.log('receipt:', r1.receipt.title, '|', r1.receipt.message, '|', r1.receipt.impactNote);
try {
  trade(g, { action: 'sell', code: rich.code, lots: 100 });
  console.log('ERROR: T+1 not enforced');
} catch (e) {
  console.log('T+1 blocked:', e.code, e.message);
}
const out1 = advanceDay(g);
g = out1.game;
console.log('day1 report:', g.lastReport.stocks[rich.code].changePct, 'drivers', g.lastReport.stocks[rich.code].drivers.map((d) => `${d.key}:${d.pct}`).join(' '));
console.log('reason:', g.lastReport.stocks[rich.code].reason);
console.log('news:', g.lastReport.news.map((n) => n.title).join(' / ') || '(none)');
try {
  const r2 = trade(g, { action: 'sell', code: rich.code, lots: 20 });
  console.log('sell after T+1 ok:', r2.receipt.message, 'cash', r2.receipt.cashAfter);
} catch (e) {
  console.log('sell error:', e.code, e.message);
}

// 确定性：同种子两次
const a = newGame({ seed: 42 });
const b = newGame({ seed: 42 });
const a2 = advanceDay(a).game;
const b2 = advanceDay(b).game;
console.log('\nDeterminism equal:', JSON.stringify(a2) === JSON.stringify(b2), 'lastReport same:', JSON.stringify(a2.lastReport) === JSON.stringify(b2.lastReport));

// 估值、新闻、季节
let g3 = newGame({ seed: 7 });
let newsDays = 0;
let limitDays = 0;
let maxDaily = 0;
let minDaily = 0;
while (g3.status === 'playing') {
  const out = advanceDay(g3);
  if (out.report.news.length) newsDays++;
  for (const s of Object.values(out.report.stocks)) {
    if (s.limitHit) limitDays++;
    maxDaily = Math.max(maxDaily, s.changePct);
    minDaily = Math.min(minDaily, s.changePct);
  }
  g3 = out.game;
}
console.log('\nseed7 newsDays', newsDays, '/120, limitHits', limitDays, 'maxDaily', maxDaily, 'minDaily', minDaily);
console.log('month reports:', g3.monthReports.map((m) => `${m.month}:${m.monthReturnPct}% vs idx ${m.indexReturnPct}%`).join(' | '));
console.log('final:', g3.finalSummary.totalReturnPct, g3.finalSummary.styleComment);
