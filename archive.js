// 星海股市 · 报告归档
// 把每一局的日报、月报、成绩单另存为工作区里的 Markdown 文件。
// 归档只是只读副本：游戏读档始终只认 data/state.json，重新开始不会删除旧报告。

import fs from 'node:fs';
import path from 'node:path';
import { buildView, TOTAL_MONTHS } from './engine.js';

export class ArchiveError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ArchiveError';
    this.status = status;
    this.code = code;
  }
}

const GAME_ID_RE = /^\d{8}-\d{6}-seed\d+(?:-\d+)?$/;
const REPORT_FILE_RE = /^(daily\/day-\d{3,}\.md|monthly\/month-\d{2,}\.md|final\.md)$/;

/* ------------------------------------------------------------------ 小工具 */

function pad(value, width = 2) {
  return String(value).padStart(width, '0');
}

function stampLocal(date) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function timeText(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function numberText(value, digits = 2, sign = false) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n).toFixed(digits);
  const parts = abs.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  let body = parts.join('.');
  if (/^0(?:\.0+)?$/.test(body)) body = (0).toFixed(digits);
  return `${sign && n > 0 ? '+' : ''}${n < 0 && body !== (0).toFixed(digits) ? '-' : ''}${body}`;
}

function money(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${n < 0 ? '-' : ''}¥${numberText(Math.abs(n), 2)}`;
}

function pct(value) {
  return `${numberText(value, 2, true)}%`;
}

function plainPct(value) {
  return `${numberText(value, 2)}%`;
}

function cell(value) {
  return String(value == null ? '' : value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function heading(text, fallback) {
  const line = String(text || '').split(/\r?\n/).find((item) => item.trim().startsWith('# '));
  return line ? line.trim().replace(/^#\s*/, '') : fallback;
}

function rulesSummary(rules) {
  const r = rules && typeof rules === 'object' ? rules : {};
  const totalDays = Number.isFinite(Number(r.totalDays)) ? Number(r.totalDays) : 120;
  const parts = [r.infinite ? '无限时间' : `${totalDays} 个交易日`];
  if (r.leverage) parts.push('启用杠杆（2× / 3× / 5×）');
  if (r.short) parts.push('启用做空');
  if (r.cardsUnlocked) parts.push('知识卡无需解锁');
  return parts.join(' · ');
}

// 结束方式的一句话说明：默认走完 120 日的旧报告仍然显示成原来的样子。
function endingText(meta) {
  const totalDays = meta.infinite ? null : (Number.isFinite(Number(meta.totalDays)) ? Number(meta.totalDays) : 120);
  const day = meta.finishedDay || meta.lastDay || totalDays || 0;
  if (meta.finishedBy === 'manual') {
    return meta.infinite ? `主动结束于第 ${day} 个交易日` : `主动结束于第 ${day} 个交易日（共 ${totalDays} 个交易日）`;
  }
  if (meta.infinite) return `已进行到第 ${day} 个交易日`;
  return `已完成 ${day} / ${totalDays || 120} 个交易日`;
}

function progressText(meta) {
  if (!meta.finished) {
    return meta.infinite ? `无限模式 · 截至第 ${meta.lastDay} 个交易日` : `未结束 · 截至第 ${meta.lastDay} / ${meta.totalDays} 个交易日`;
  }
  return endingText(meta);
}

function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

/* ------------------------------------------------------------------ 身份与保存 */

// 给一局分配稳定的归档编号。旧存档第一次升级时也会补上一个。
export function attachArchiveIdentity(game, archiveDir, now = new Date()) {
  if (!game || typeof game !== 'object') throw new Error('没有可归档的对局');
  if (typeof game.archiveId === 'string' && GAME_ID_RE.test(game.archiveId)) {
    if (!game.createdAt) game.createdAt = now.toISOString();
    return game;
  }
  const base = `${stampLocal(now)}-seed${game.seed}`;
  let candidate = base;
  let suffix = 1;
  while (fs.existsSync(path.join(path.resolve(archiveDir), candidate))) {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
  game.archiveId = candidate;
  game.createdAt = game.createdAt || now.toISOString();
  return game;
}

// 归档目录的默认位置：与插件 data 目录同级的 xinghai-reports。
export function defaultArchiveDir(dataDir) {
  return path.resolve(path.dirname(path.resolve(dataDir)), 'xinghai-reports');
}

/* ------------------------------------------------------------------ 报告渲染 */

function newsScope(item) {
  if (item.type === 'market') return '市场';
  if (item.type === 'industry') return '行业';
  return '公司';
}

function newsTone(item) {
  return item.tone === 'good' ? '利好' : item.tone === 'bad' ? '利空' : '中性';
}

function stockNotes(stock) {
  const notes = [];
  if (stock.limitHit === 'up') notes.push('涨停');
  if (stock.limitHit === 'down') notes.push('跌停');
  if (Number(stock.dividendPerShare) > 0) notes.push(`除息 ${Number(stock.dividendPerShare).toFixed(2)} 元`);
  return notes.length ? `（${notes.join('；')}）` : '';
}

function renderDaily(game, report) {
  const view = buildView(game);
  const chapter = view.curriculum[report.month - 1];
  const stocks = Object.values(report.stocks || {}).sort((a, b) => b.changePct - a.changePct);
  const lines = [];
  lines.push(`# 第 ${report.day} 日 · 收盘日报`, '');
  const progress = report.totalDays == null || report.isInfinite
    ? `无限模式 · 已进行 ${report.day} 个交易日`
    : `第 ${report.day} / ${report.totalDays} 个交易日`;
  lines.push(`> 星海股市 · 第 ${report.month} 月《${chapter ? chapter.title : '继续观察'}》 · ${progress}`);
  lines.push(`> 对局 ${game.archiveId} · 种子 ${game.seed} · 生成于 ${timeText(new Date())}`, '');
  lines.push('## 今日概览', '');
  lines.push('| 项目 | 数值 |', '| --- | ---: |');
  lines.push(`| 你的总资产 | ${money(report.totalAssets)} |`);
  lines.push(`| 累计收益（相对初始 ${money(view.initialCash)}） | ${pct(report.totalReturnPct)} |`);
  lines.push(`| 可用现金 | ${money(report.cash)} |`);
  lines.push(`| 基金持仓市值 | ${money(report.fundValue || 0)} |`);
  lines.push(`| 星海综合指数 | ${numberText(report.index.value, 2)}（今日 ${pct(report.index.changePct)}，本局累计 ${pct(report.index.totalReturnPct)}） |`);
  lines.push(`| 市场温度 | ${report.temperature.value}° · ${report.temperature.label} |`);
  lines.push(`| 今日涨跌家数 | 上涨 ${report.upCount} 家 · 下跌 ${report.downCount} 家 · 平盘 ${report.flatCount} 家 |`);
  lines.push(`| 累计已实现盈亏 | ${money(report.realizedPnl)} |`);
  lines.push(`| 累计手续费 / 累计分红 | ${money(report.feesPaid)} / ${money(report.dividendsReceived)} |`);
  lines.push(`| 融资利息（今日 / 累计） | ${money(report.interestCharged || 0)} / ${money(view.interestAccrued || 0)} |`, '');

  lines.push('## 今日新闻', '');
  if (report.news && report.news.length) {
    for (const item of report.news) {
      lines.push(`- **【${newsScope(item)} · ${newsTone(item)}】${cell(item.title)}**：${cell(item.detail)}`);
    }
  } else {
    lines.push('- 今天没有新的市场、行业或公司新闻。');
  }
  lines.push('');

  if (report.forcedLiquidations && report.forcedLiquidations.length) {
    lines.push('## 今日强制平仓', '');
    for (const item of report.forcedLiquidations) {
      lines.push(`- **${item.name}（${item.type === 'long' ? '融资做多' : '融券做空'}）**：${cell(item.note || '维持保证金不足，被券商强制平仓。')}`);
    }
    lines.push('', '> 强制平仓由券商按最新价执行，不计入你的主动下单冲击；保证金不足时，券商会先平仓控制风险。', '');
  }

  if (report.dividends && report.dividends.length) {
    lines.push('## 今日分红', '');
    for (const item of report.dividends) {
      lines.push(`- **${item.name}**：持有 ${numberText(item.shares, 0)} 股，每股 ${money(item.perShare)}，到账 ${money(item.amount)}。`);
    }
    lines.push('', '> 分红当天，收盘价已经按每股分红除息下调。这是公司把现金分给股东，不是凭空多出来的钱；除息造成的价格下跌也不等于亏损。', '');
  }

  lines.push('## 个股收盘', '');
  lines.push('| 股票 | 收盘价 | 今日涨跌 | 你的订单影响 | 成交量（手） |', '| --- | ---: | ---: | ---: | ---: |');
  for (const stock of stocks) {
    lines.push(`| ${cell(stock.name)}（${stock.code}）${stockNotes(stock)} | ${money(stock.price)} | ${pct(stock.changePct)} | ${Math.abs(Number(stock.playerImpactPct)) >= 0.005 ? pct(stock.playerImpactPct) : '—'} | ${numberText(stock.volumeLots, 0)} |`);
  }
  if (report.dividends && report.dividends.length) {
    lines.push('', '> 除息日的“今日涨跌”按收盘价相对昨收计算，没有把分红算回来；包含分红的回报要看总回报。');
  }
  lines.push('');

  lines.push('## 基金参考净值', '');
  const fundView = new Map((view.funds || []).map((f) => [f.code, f]));
  lines.push('| 基金 | 参考净值 | 今日涨跌 | 本局累计 | 你的持有份额 | 你的持仓市值 |', '| --- | ---: | ---: | ---: | ---: | ---: |');
  for (const f of report.funds || []) {
    const info = fundView.get(f.code) || {};
    lines.push(`| ${cell(f.name)}（${f.code}） | ${Number(f.nav).toFixed(4)} | ${pct(f.changePct)} | ${pct(info.totalReturnPct || 0)} | ${info.units ? info.units.toFixed(2) : '—'} | ${info.units ? money(info.marketValue) : '—'} |`);
  }
  lines.push('', '> 基金按每日收盘后的参考净值成交（0.1% 手续费，管理费 0.002%/日已从净值中扣除），申购和赎回不会直接冲击任何一只股票的价格；指数基金覆盖全部 9 只股票，行业组合对应各自行业的三只股票。', '');

  lines.push('## 个股涨跌归因', '');
  lines.push('> 今天的涨跌，多少来自参考价值回归、行业与市场情绪、趋势与资金流、随机噪声，多少来自你自己的订单。', '');
  for (const stock of stocks) {
    lines.push(`### ${stock.name}（${stock.code}） ${pct(stock.changePct)}`, '', stock.reason || '今天没有特别的归因。', '');
  }

  lines.push('---', '');
  if (report.isFinalDay || game.finalSummary) {
    lines.push(`本局已结束。完整成绩单见 [final.md](../final.md)。`);
  } else if (report.isMonthEnd) {
    lines.push(`第 ${report.month} 月月报已生成：[monthly/month-${pad(report.month)}.md](../monthly/month-${pad(report.month)}.md)。`);
  } else {
    lines.push('明天开盘见。');
  }
  lines.push('', '> 本报告由星海股市在收盘时自动生成，是只读副本；不会影响游戏存档。');
  return `${lines.join('\n')}\n`;
}

function renderMonth(game, report) {
  const view = buildView(game);
  const lines = [];
  lines.push(`# 第 ${report.month} 月 · ${report.title}`, '');
  lines.push(`> ${report.tagline}`);
  lines.push(`> 星海股市 · 第 ${report.startDay + 1}–${report.endDay} 个交易日 · 对局 ${game.archiveId} · 种子 ${game.seed}`, '');
  lines.push('## 本月成绩', '');
  lines.push('| 指标 | 数值 |', '| --- | ---: |');
  lines.push(`| 本月收益 | ${pct(report.monthReturnPct)} |`);
  lines.push(`| 同期星海指数 | ${pct(report.indexReturnPct)} |`);
  lines.push(`| 超额收益 | ${pct(report.excessReturnPct)} |`);
  lines.push(`| 月内最大回撤 | ${plainPct(report.maxDrawdownPct)} |`);
  lines.push(`| 月底总资产 | ${money(report.totalAssets)} |`);
  lines.push(`| 可用现金 | ${money(report.cash)} |`);
  lines.push(`| 月底基金市值 | ${money(report.fundValue || 0)} |`);
  lines.push(`| 本月交易 / 手续费 | ${report.monthTrades} 笔 / ${money(report.monthFees)} |`);
  lines.push(`| 本月分红 | ${money(report.monthDividends)} |`);
  lines.push(`| 本月融资利息 | ${money(report.monthInterest || 0)} |`, '');

  lines.push('## 本月个股涨跌榜（含分红）', '');
  lines.push('| 排名 | 股票 | 行业 | 月末收盘 | 本月涨跌 |', '| ---: | --- | --- | ---: | ---: |');
  const stocksByCode = new Map(view.stocks.map((s) => [s.code, s]));
  (report.stockMonthly || []).forEach((item, index) => {
    const info = stocksByCode.get(item.code);
    lines.push(`| ${index + 1} | ${cell(item.name)}（${item.code}） | ${cell(info ? info.industryName : item.industry)} | ${money(item.price)} | ${pct(item.returnPct)} |`);
  });
  lines.push('');

  if (report.fundMonthly && report.fundMonthly.length) {
    lines.push('## 本月基金组合表现', '');
    lines.push('| 基金 | 月末净值 | 本月涨跌 |', '| --- | ---: | ---: |');
    for (const item of report.fundMonthly) {
      lines.push(`| ${cell(item.name)}（${item.code}） | ${Number(item.nav).toFixed(4)} | ${pct(item.returnPct)} |`);
    }
    lines.push('');
  }

  lines.push('## 本月想一想', '', `> ${report.reviewQuestion}`, '');
  lines.push('## 本月知识卡', '');
  if (report.chapterComplete) {
    lines.push(report.month <= TOTAL_MONTHS ? '- 本月两张知识卡都读完了。' : '- 六个月的课程已经读完，本月没有新知识卡。');
  } else if (report.unreadCards && report.unreadCards.length) {
    lines.push(`- 还有 ${report.unreadCards.length} 张没读：${report.unreadCards.map((c) => `《${c.title}》`).join('、')}。`);
    lines.push('- 回到游戏里的“本月学堂”读一读，或许能帮你回答上面的问题。');
  } else {
    lines.push('- 本月的知识卡还未开始读。');
  }
  lines.push('');
  lines.push('## 下月预告', '');
  if (report.nextMonthTitle) {
    if (report.month < TOTAL_MONTHS) lines.push(`下个月的主题是《${report.nextMonthTitle}》。`);
    else lines.push(`六个月的课程已经学完。下个月是第 ${report.month + 1} 月，进入没有新知识卡的“继续观察”阶段。`);
  } else {
    lines.push('这是本局的最后一个月。完整复盘见 [final.md](../final.md)。');
  }
  lines.push('', '---', '', '> 本报告由星海股市在每月第 20 个交易日收盘时自动生成，是只读副本；不会影响游戏存档。');
  return `${lines.join('\n')}\n`;
}

function tradeLine(trade) {
  if (!trade) return '—';
  if (trade.kind === 'fund' || trade.action === 'fund-buy' || trade.action === 'fund-sell') {
    const fundAction = trade.action === 'fund-sell' ? '赎回' : '申购';
    const pnl = trade.realizedPnl === null || trade.realizedPnl === undefined ? '' : `；已实现盈亏 ${money(trade.realizedPnl)}`;
    return `${trade.name}（第 ${trade.day} 日，${fundAction} ${numberText(trade.units, 2)} 份，成交净值 ${Number(trade.nav || trade.avgPrice || 0).toFixed(4)}${pnl}）`;
  }
  const action = { buy: '买入', sell: '卖出', short: '开空', cover: '买回还券' }[trade.action] || trade.action || '交易';
  const pnl = trade.realizedPnl === null || trade.realizedPnl === undefined ? '' : `；已实现盈亏 ${money(trade.realizedPnl)}`;
  const forced = trade.forced ? '强制平仓，' : '';
  return `${trade.name}（第 ${trade.day} 日，${forced}${action} ${numberText(trade.filledLots, 0)} 手，成交均价 ${money(trade.avgPrice)}${pnl}）`;
}

function renderFinal(game, summary) {
  const view = buildView(game);
  const lines = [];
  const endedDay = summary.endedDay || game.finishedDay || game.day || 0;
  const totalDays = summary.infinite ? null : (summary.totalDays || endedDay);
  const manual = summary.endedBy === 'manual';
  const title = manual
    ? (summary.infinite ? `无限模式 · 第 ${endedDay} 个交易日 · 主动结束的成绩单` : `第 ${endedDay} 个交易日 · 主动结束的成绩单`)
    : (summary.infinite ? `无限模式 · 第 ${endedDay} 个交易日 · 本局成绩单` : `${totalDays} 日 · 本局成绩单`);
  lines.push(`# ${title}`, '');
  lines.push(`> 星海股市 · 对局 ${game.archiveId} · 种子 ${game.seed} · 生成于 ${timeText(new Date())}`);
  lines.push(`> 玩法：${rulesSummary(summary.rules)} · ${manual ? `主动结束于第 ${endedDay} 个交易日` : `完成 ${endedDay} 个交易日`}`, '');
  lines.push('## 最终成绩', '');
  lines.push('| 指标 | 数值 |', '| --- | ---: |');
  lines.push(`| 总资产 | ${money(summary.totalAssets)} |`);
  lines.push(`| 基金持仓市值 | ${money(view.fundValue || 0)} |`);
  lines.push(`| 累计收益 | ${pct(summary.totalReturnPct)} |`);
  lines.push(`| 同期星海指数 | ${pct(summary.indexReturnPct)} |`);
  lines.push(`| 超额收益 | ${pct(summary.excessReturnPct)} |`);
  lines.push(`| 最大回撤 | ${plainPct(summary.maxDrawdownPct)} |`);
  lines.push(`| 交易笔数 | ${summary.totalTrades} 笔 |`);
  lines.push(`| 结束方式 | ${manual ? `主动结束（第 ${endedDay} 个交易日）` : `走完 ${endedDay} 个交易日`} |`);
  lines.push(`| 玩法选项 | ${rulesSummary(summary.rules)} |`);
  lines.push(`| 累计手续费 | ${money(summary.feesPaid)} |`);
  lines.push(`| 累计分红 | ${money(summary.dividendsReceived)} |`);
  lines.push(`| 累计融资利息 | ${money(summary.interestAccrued || 0)} |`);
  lines.push(`| 强制平仓次数 | ${summary.forcedLiquidationCount || 0} 次 |`);
  lines.push(`| 已实现盈亏 | ${money(summary.realizedPnl)} |`);
  lines.push(`| 已读知识卡 | ${summary.readCardCount} / ${summary.totalCards} 张 |`, '');

  lines.push('## 风格点评', '', summary.styleComment || '—', '');
  lines.push('## 这局想留给你的一句话', '', summary.lesson || '—', '');
  const hasShort = Boolean(summary.rules && summary.rules.short);
  lines.push(hasShort ? '## 平仓交易回顾' : '## 卖出交易回顾', '');
  lines.push(`- 盈利${hasShort ? '平仓' : '卖出'} ${summary.winSellCount} 笔，亏损${hasShort ? '平仓' : '卖出'} ${summary.loseSellCount} 笔。`);
  if (summary.bestTrade || summary.worstTrade) {
    lines.push(`- 最佳一笔：${tradeLine(summary.bestTrade)}`);
    lines.push(`- 最差一笔：${tradeLine(summary.worstTrade)}`);
  }
  lines.push('');

  const defaultRun = !manual && !summary.infinite && totalDays === 120;
  lines.push(defaultRun ? '## 六个月的轨迹' : '## 每个月的轨迹', '');
  lines.push('| 月份 | 主题 | 你的本月收益 | 指数同月 | 超额收益 | 月底总资产 |', '| --- | --- | ---: | ---: | ---: | ---: |');
  for (const month of view.monthReports || []) {
    lines.push(`| 第 ${month.month} 月 | ${cell(month.title)} | ${pct(month.monthReturnPct)} | ${pct(month.indexReturnPct)} | ${pct(month.excessReturnPct)} | ${money(month.totalAssets)} |`);
  }
  lines.push('', defaultRun ? '### 六个月学过的主题' : '### 这局涉及的课程主题', '');
  for (const title of summary.chapterTitles || []) lines.push(`- ${title}`);
  lines.push('');

  const heldFunds = (view.funds || []).filter((f) => f.units > 0);
  if (heldFunds.length) {
    lines.push('## 基金持仓回顾', '');
    lines.push('| 基金 | 持有份额 | 持仓市值 | 浮动盈亏 |', '| --- | ---: | ---: | ---: |');
    for (const f of heldFunds) {
      lines.push(`| ${cell(f.name)}（${f.code}） | ${f.units.toFixed(2)} | ${money(f.marketValue)} | ${money(f.pnl)} |`);
    }
    lines.push('', '> 基金按参考净值申购与赎回，波动通常小于单只股票；它们同样有手续费，也不能保证赚钱。', '');
  }

  if (view.majorHolders && view.majorHolders.length) {
    lines.push('## 大股东成就', '');
    lines.push(`你成为了 ${view.majorHolders.map((m) => `${m.name}（持股 ${m.ownershipPct.toFixed(1)}%）`).join('、')} 的大股东。`, '');
  }

  lines.push('---', '');
  lines.push(`本局种子：${summary.seed}。想再走一遍，可以在“重新开始”里输入同一个种子重新开局——你的每个决定仍会改变后面的故事。`);
  lines.push('', '> 本报告是本局的完整复盘，是只读副本；不会影响游戏存档。');
  return `${lines.join('\n')}\n`;
}

/* ------------------------------------------------------------------ 扫描、元数据、总览 */

function scanReports(gameDir) {
  const reports = [];
  try {
    const dailyDir = path.join(gameDir, 'daily');
    if (fs.existsSync(dailyDir)) {
      for (const name of fs.readdirSync(dailyDir)) {
        const match = /^day-(\d{3,})\.md$/.exec(name);
        if (!match) continue;
        const day = Number(match[1]);
        reports.push({ kind: 'daily', day, file: `daily/${name}`, label: `第 ${day} 日 · 收盘日报` });
      }
    }
    const monthlyDir = path.join(gameDir, 'monthly');
    if (fs.existsSync(monthlyDir)) {
      for (const name of fs.readdirSync(monthlyDir)) {
        const match = /^month-(\d{2,})\.md$/.exec(name);
        if (!match) continue;
        const month = Number(match[1]);
        let label = `第 ${month} 月 · 月度复盘`;
        try { label = heading(fs.readFileSync(path.join(monthlyDir, name), 'utf8'), label); } catch { /* keep fallback */ }
        reports.push({ kind: 'monthly', month, file: `monthly/${name}`, label });
      }
    }
    if (fs.existsSync(path.join(gameDir, 'final.md'))) {
      let label = '本局成绩单';
      try { label = heading(fs.readFileSync(path.join(gameDir, 'final.md'), 'utf8'), label); } catch { /* keep fallback */ }
      reports.push({ kind: 'final', file: 'final.md', label });
    }
  } catch (error) {
    console.warn('[dsh-xinghai-stock] 扫描归档目录失败:', error && error.message ? error.message : String(error));
  }
  const rank = { final: 0, monthly: 1, daily: 2 };
  reports.sort((a, b) => {
    if (rank[a.kind] !== rank[b.kind]) return rank[a.kind] - rank[b.kind];
    return (b.month || b.day || 0) - (a.month || a.day || 0);
  });
  return reports;
}

function buildMeta(game, reports, now) {
  const view = buildView(game);
  const finished = Boolean(game.finalSummary) || game.status === 'finished';
  const finishedDay = finished ? (game.finishedDay || game.day || null) : null;
  const finishedBy = finished ? (game.finishedBy === 'manual' ? 'manual' : 'completed') : null;
  return {
    id: game.archiveId,
    seed: game.seed,
    createdAt: game.createdAt || now.toISOString(),
    updatedAt: now.toISOString(),
    status: finished ? 'finished' : 'playing',
    finished,
    lastDay: typeof game.day === 'number' ? game.day : 0,
    totalDays: view.totalDays,
    infinite: Boolean(view.rules && view.rules.infinite),
    finishedDay,
    finishedBy,
    rules: view.rules,
    totalAssets: view.totalAssets,
    totalReturnPct: view.totalReturnPct,
    indexReturnPct: view.indexReturnPct,
    excessReturnPct: view.excessReturnPct,
    totalTrades: game.totalTrades || 0,
    reportCount: reports.length,
  };
}

function summaryMarkdown(game, meta, reports) {
  const lines = [];
  lines.push('# 星海股市 · 对局档案', '');
  lines.push(`- 对局编号：\`${meta.id}\``);
  lines.push(`- 种子：${meta.seed}`);
  lines.push(`- 开始时间：${timeText(meta.createdAt)}`);
  lines.push(`- 最近更新：${timeText(meta.updatedAt)}`);
  lines.push(`- 玩法：${rulesSummary(meta.rules)}`);
  lines.push(`- 进度：${progressText(meta)}`);
  lines.push(`- 总资产：${money(meta.totalAssets)} · 累计收益 ${pct(meta.totalReturnPct)} · 同期指数 ${pct(meta.indexReturnPct)} · 超额 ${pct(meta.excessReturnPct)}`);
  lines.push(`- 完整档案：${meta.id}/summary.md`, '');
  lines.push('## 本局报告', '');
  if (reports.length) {
    for (const item of reports) lines.push(`- [${item.label}](${item.file})`);
  } else {
    lines.push('- 还没有报告。第一次收盘后自动生成。');
  }
  lines.push('', '## 说明', '');
  lines.push('- 这是游戏自动保存的只读副本；游戏读档只认插件自己的 `data/state.json`。');
  lines.push('- 重新开始新的一局不会删除这个文件夹；旧报告会一直留在这里。');
  lines.push('- 编辑或删除这里的 Markdown 只会影响副本，不会改变游戏进度。');
  return `${lines.join('\n')}\n`;
}

const ROOT_README = [
  '# 星海股市 · 报告归档',
  '',
  '这里保存你在“星海股市”模拟股市里每一局自动生成的报告（Markdown 文本）。',
  '',
  '## 报告在哪里看',
  '',
  '- 当前这一局：在游戏顶栏点“报告”，可以看最新日报、历次月报和成绩单。',
  '- 所有对局（包括重新开始前的旧局）：在游戏下方“报告档案”标签页里浏览，或直接打开本文件夹里的 `index.md`。',
  '- 每个对局文件夹里的 `summary.md` 是该局的报告索引；`daily/` 是收盘日报，`monthly/` 是月度复盘，`final.md` 是成绩单。',
  '',
  '## 什么时候保存',
  '',
  '- 每个交易日收盘后自动保存一份日报；每 20 个交易日追加一份月报；默认 120 日的对局在第 120 个交易日收盘后生成成绩单，自定义天数在对局结束时生成，无限模式或主动结束的对局会在结束时生成。',
  '- 重新开始不会删除这里的任何旧报告；新的一局会放进新的对局文件夹。',
  '- 对局文件夹名形如 `20261222-213300-seed12345`，方便按时间和种子辨认。',
  '',
  '## 注意',
  '',
  '- 这里只是给人看的只读副本，游戏读档只认插件目录里的 `data/state.json`。',
  '- 修改或删除这里的文件不会改变游戏进度；删除后游戏也不会自动补回旧的日报，只会在后续收盘时继续写入新报告。',
  '- 用支持 Markdown 的编辑器或预览工具打开 `.md` 文件，排版会更好看。',
  '',
].join('\n');

function writeRootFiles(archiveDir) {
  const data = listArchive(archiveDir, null);
  const lines = [];
  lines.push('# 星海股市 · 报告总览', '');
  lines.push(`> 最近更新：${timeText(new Date())} · 共 ${data.games.length} 局`);
  lines.push('> 游戏内入口：当前对局点顶栏“报告”；旧对局看下方“报告档案”标签页。', '');
  if (data.games.length) {
    lines.push('| 开始时间 | 对局 | 种子 | 状态 | 最后收盘 | 总资产 | 累计收益 |', '| --- | --- | ---: | --- | ---: | ---: | ---: |');
    for (const game of data.games) {
      const status = game.finished ? (game.finishedBy === 'manual' ? '已结束（主动）' : '已结束') : '未结束';
      lines.push(`| ${timeText(game.createdAt)} | [${game.id}](${game.id}/summary.md) | ${game.seed == null ? '—' : game.seed} | ${status} | 第 ${game.lastDay || 0} 日 | ${money(game.totalAssets)} | ${pct(game.totalReturnPct)} |`);
    }
  } else {
    lines.push('还没有归档报告。完成第一次收盘后，这里会出现第一份日报。');
  }
  writeAtomic(path.join(archiveDir, 'index.md'), `${lines.join('\n')}\n`);
  writeAtomic(path.join(archiveDir, 'README.md'), ROOT_README);
}

// 读取归档目录，返回给前端的对局列表。
export function listArchive(archiveDir, currentGameId = null) {
  const root = path.resolve(archiveDir);
  const games = [];
  if (!fs.existsSync(root)) return { dir: root, currentGameId, games };
  let entries = [];
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { entries = []; }
  for (const entry of entries) {
    if (!entry.isDirectory() || !GAME_ID_RE.test(entry.name)) continue;
    const gameDir = path.join(root, entry.name);
    let meta = null;
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(gameDir, 'meta.json'), 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) meta = parsed;
    } catch { /* 用目录内容兜底 */ }
    const reports = scanReports(gameDir);
    if (!meta) {
      if (!reports.length) continue;
      const stat = fs.statSync(gameDir);
      meta = {
        id: entry.name, seed: null, createdAt: stat.birthtime.toISOString(), updatedAt: stat.mtime.toISOString(),
        lastDay: 0, totalDays: 120, infinite: false, finishedDay: null, finishedBy: null,
        totalAssets: null, totalReturnPct: null, indexReturnPct: null, excessReturnPct: null, totalTrades: 0,
      };
    }
    const finished = Boolean(meta.finished || meta.status === 'finished' || reports.some((r) => r.kind === 'final'));
    const infinite = meta.infinite === true || meta.totalDays === null;
    const totalDays = infinite ? null : (Number.isFinite(Number(meta.totalDays)) ? Number(meta.totalDays) : 120);
    const lastDay = Number.isFinite(Number(meta.lastDay)) ? Number(meta.lastDay) : 0;
    const finishedBy = finished ? (meta.finishedBy === 'manual' ? 'manual' : 'completed') : null;
    const finishedDay = finished
      ? (Number.isFinite(Number(meta.finishedDay)) ? Number(meta.finishedDay) : (lastDay || totalDays || null))
      : null;
    games.push({
      id: entry.name,
      seed: meta.seed === undefined ? null : meta.seed,
      createdAt: meta.createdAt || null,
      updatedAt: meta.updatedAt || null,
      status: finished ? 'finished' : 'playing',
      finished,
      current: currentGameId === entry.name,
      lastDay,
      totalDays,
      infinite,
      finishedDay,
      finishedBy,
      rules: meta.rules && typeof meta.rules === 'object' ? meta.rules : null,
      totalAssets: Number.isFinite(Number(meta.totalAssets)) ? Number(meta.totalAssets) : null,
      totalReturnPct: Number.isFinite(Number(meta.totalReturnPct)) ? Number(meta.totalReturnPct) : null,
      indexReturnPct: Number.isFinite(Number(meta.indexReturnPct)) ? Number(meta.indexReturnPct) : null,
      excessReturnPct: Number.isFinite(Number(meta.excessReturnPct)) ? Number(meta.excessReturnPct) : null,
      totalTrades: Number.isFinite(Number(meta.totalTrades)) ? Number(meta.totalTrades) : 0,
      reports,
    });
  }
  games.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || b.id.localeCompare(a.id));
  return { dir: root, currentGameId, games };
}

/* ------------------------------------------------------------------ 写入与读取入口 */

function persistReports(archiveDir, game, payload, now) {
  const root = path.resolve(archiveDir);
  attachArchiveIdentity(game, root, now);
  const gameDir = path.join(root, game.archiveId);
  fs.mkdirSync(path.join(gameDir, 'daily'), { recursive: true });
  fs.mkdirSync(path.join(gameDir, 'monthly'), { recursive: true });
  const saved = [];
  if (payload.dailyReport) {
    const file = `daily/day-${pad(payload.dailyReport.day, 3)}.md`;
    writeAtomic(path.join(gameDir, file), renderDaily(game, payload.dailyReport));
    saved.push(file);
  }
  for (const monthReport of payload.monthlyReports || []) {
    const file = `monthly/month-${pad(monthReport.month, 2)}.md`;
    writeAtomic(path.join(gameDir, file), renderMonth(game, monthReport));
    saved.push(file);
  }
  if (payload.writeFinal && game.finalSummary) {
    writeAtomic(path.join(gameDir, 'final.md'), renderFinal(game, game.finalSummary));
    saved.push('final.md');
  }
  const reports = scanReports(gameDir);
  const meta = buildMeta(game, reports, now);
  writeAtomic(path.join(gameDir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
  writeAtomic(path.join(gameDir, 'summary.md'), summaryMarkdown(game, meta, reports));
  writeRootFiles(root);
  return {
    dir: root,
    gameId: game.archiveId,
    folder: gameDir,
    saved,
    reports: reports.length,
  };
}

// 收盘后调用：写入当天日报；若恰好是月末/第 120 日，再写月报/成绩单。
export function exportAfterAdvance(archiveDir, game, out, now = new Date()) {
  return persistReports(archiveDir, game, {
    dailyReport: out && out.report ? out.report : game.lastReport || null,
    monthlyReports: out && out.monthReport ? [out.monthReport] : [],
    writeFinal: Boolean(game.finalSummary),
  }, now);
}

// 迁移旧存档或重启回填：把当前对局已有的报告写到归档目录。没有报告时不创建文件夹。
export function exportCurrentReports(archiveDir, game, now = new Date()) {
  const hasAny = Boolean(game.lastReport) || (Array.isArray(game.monthReports) && game.monthReports.length > 0) || Boolean(game.finalSummary);
  if (!hasAny) return null;
  return persistReports(archiveDir, game, {
    dailyReport: game.lastReport || null,
    monthlyReports: Array.isArray(game.monthReports) ? game.monthReports : [],
    writeFinal: Boolean(game.finalSummary),
  }, now);
}

export function readArchiveReport(archiveDir, gameId, file) {
  if (typeof gameId !== 'string' || !GAME_ID_RE.test(gameId)) {
    throw new ArchiveError(400, 'bad-archive-request', '对局编号不正确。');
  }
  if (typeof file !== 'string' || !REPORT_FILE_RE.test(file)) {
    throw new ArchiveError(400, 'bad-archive-request', '报告文件名不正确。');
  }
  const root = path.resolve(archiveDir);
  const gameDir = path.resolve(root, gameId);
  const target = path.resolve(gameDir, file);
  if (!target.startsWith(gameDir + path.sep)) {
    throw new ArchiveError(400, 'bad-archive-request', '报告路径不正确。');
  }
  let text;
  try {
    if (!fs.statSync(target).isFile()) throw new Error('not a file');
    text = fs.readFileSync(target, 'utf8');
  } catch {
    throw new ArchiveError(404, 'report-not-found', '没有找到这份报告，它可能已被手动删除。');
  }
  const found = scanReports(gameDir).find((item) => item.file === file);
  return { gameId, file, text, label: found ? found.label : file };
}
