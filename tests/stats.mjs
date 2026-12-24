import { newGame, advanceDay, buildView, trade } from '../engine.js';

const N = 120;
const agg = {
  index: [], stock: {}, maxDaily: [], minDaily: [], limitUp: 0, limitDown: 0,
  monthIndex: Array.from({ length: 6 }, () => []),
  stockMonth: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [i + 1, []])),
  halfCorr: [], stockHalfCorr: {}, newsPerDay: [], gapAtEnd: [],
  buyLow: [], buyBig: [],
};
const stockNames = [];

function quantiles(arr, qs = [0, 0.05, 0.25, 0.5, 0.75, 0.95, 1]) {
  const s = arr.slice().sort((a, b) => a - b);
  return qs.map((q) => s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))]);
}

for (let seed = 1; seed <= N; seed++) {
  let g = newGame({ seed: seed * 7919 });
  const v0 = buildView(g);
  const startPrices = Object.fromEntries(v0.stocks.map((s) => [s.code, s.price]));
  const midPrices = {};
  const stockRets = {};
  if (!stockNames.length) v0.stocks.forEach((s) => stockNames.push(s.name));
  const limitByMonth = Array.from({ length: 6 }, () => 0);
  let indexAt60 = null;
  while (g.status === 'playing') {
    const out = advanceDay(g);
    g = out.game;
    const r = out.report;
    agg.maxDaily.push(Math.max(...Object.values(r.stocks).map((s) => s.changePct)));
    agg.minDaily.push(Math.min(...Object.values(r.stocks).map((s) => s.changePct)));
    agg.newsPerDay.push(r.news.length);
    for (const s of Object.values(r.stocks)) {
      stockRets[s.code] ??= {};
      stockRets[s.code][r.day] = s.changePct;
      if (s.limitHit === 'up') { agg.limitUp++; limitByMonth[r.month - 1]++; }
      if (s.limitHit === 'down') { agg.limitDown++; limitByMonth[r.month - 1]++; }
    }
    if (r.day === 60) {
      indexAt60 = g.index.value;
      v0.stocks.forEach((s) => {
        const cur = g.stocks.find((x) => x.code === s.code);
        // 前60天总回报（第60天有分红）
        midPrices[s.code] = cur.price;
      });
    }
  }
  const end = buildView(g);
  agg.index.push(end.indexReturnPct);
  const sEnd = {};
  for (const s of end.stocks) {
    const p0 = startPrices[s.code];
    const tr = ((s.price + (s.code ? (g.stocks.find((x) => x.code === s.code).dividends[0] + g.stocks.find((x) => x.code === s.code).dividends[1]) * 0 : 0)) / p0 - 1) * 100;
    // 分红已反映在价格里，这里用内部 bars 计算总回报
    agg.stock[s.name] ??= [];
    const totalDiv = g.stocks.find((x) => x.code === s.code).dividends.reduce((a, b) => a + b, 0);
    const r = ((s.price + totalDiv) / p0 - 1) * 100;
    agg.stock[s.name].push(r);
    agg.gapAtEnd.push(s.valuationGapPct);
    sEnd[s.code] = r;
    agg.stockHalfCorr[s.name] ??= [];
  }
  for (let m = 1; m <= 6; m++) {
    const mr = g.monthReports[m - 1];
    agg.monthIndex[m - 1].push(mr.indexReturnPct);
    for (const sm of mr.stockMonthly) agg.stockMonth[m].push(sm.returnPct);
  }
  // 前后半段个股收益的相关性（趋势/反转）
  const xs = [], ys = [];
  for (const s of end.stocks) {
    const totalDiv = g.stocks.find((x) => x.code === s.code).dividends.reduce((a, b) => a + b, 0);
    const r1 = ((midPrices[s.code] + g.stocks.find((x) => x.code === s.code).dividends[0]) / startPrices[s.code] - 1) * 100;
    const r2 = ((s.price + g.stocks.find((x) => x.code === s.code).dividends[1]) / midPrices[s.code] - 1) * 100;
    xs.push(r1); ys.push(r2);
    agg.stockHalfCorr[s.name].push([r1, r2]);
  }
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < xs.length; i++) { num += (xs[i] - mx) * (ys[i] - my); dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2; }
  agg.halfCorr.push(num / Math.sqrt(dx * dy));
}

const fmt = (x, d = 2) => Number(x).toFixed(d);
console.log(`Seeds: ${N}`);
console.log('Index total return quantiles [0,5,25,50,75,95,100]:', quantiles(agg.index).map((x) => fmt(x, 1)).join(', '));
console.log('Max daily quantiles:', quantiles(agg.maxDaily).map((x) => fmt(x, 2)).join(', '));
console.log('Min daily quantiles:', quantiles(agg.minDaily).map((x) => fmt(x, 2)).join(', '));
console.log('Limit hits total up/down:', agg.limitUp, agg.limitDown);
console.log('News per day avg/max:', fmt(agg.newsPerDay.reduce((a, b) => a + b, 0) / agg.newsPerDay.length), Math.max(...agg.newsPerDay));
console.log('\nPer-stock 120d total return quantiles:');
for (const name of stockNames) console.log(name.padEnd(6), quantiles(agg.stock[name]).map((x) => fmt(x, 1)).join(', '));
console.log('\nMonthly index return quantiles:');
agg.monthIndex.forEach((arr, i) => console.log(`M${i + 1}`, quantiles(arr).map((x) => fmt(x, 1)).join(', ')));
console.log('\nAll stock-month return quantiles:');
for (let m = 1; m <= 6; m++) console.log(`M${m}`, quantiles(agg.stockMonth[m]).map((x) => fmt(x, 1)).join(', '));
console.log('\nHalf1 vs Half2 return correlation quantiles:', quantiles(agg.halfCorr).map((x) => fmt(x, 2)).join(', '));
console.log('End valuation gap quantiles:', quantiles(agg.gapAtEnd).map((x) => fmt(x, 1)).join(', '));
console.log('\nPer-stock half1 vs half2 correlation:');
for (const name of stockNames) {
  const pairs = agg.stockHalfCorr[name];
  const xs = pairs.map((p) => p[0]), ys = pairs.map((p) => p[1]);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < xs.length; i++) { num += (xs[i] - mx) * (ys[i] - my); dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2; }
  console.log(name.padEnd(6), dx && dy ? fmt(num / Math.sqrt(dx * dy), 2) : 'n/a', ' h1avg', fmt(mx, 1), 'h2avg', fmt(my, 1));
}
