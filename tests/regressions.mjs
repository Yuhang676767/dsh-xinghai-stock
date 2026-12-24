// 回归断言：针对独立评审发现的问题，锁住行为与文案边界。
// 运行：node tests/regressions.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newGame, trade, advanceDay } from '../engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

let total = 0;
const failures = [];
function check(name, condition, detail = '') {
  total += 1;
  if (!condition) {
    failures.push({ name, detail: String(detail) });
    console.log('FAIL ' + name + (detail ? ' — ' + detail : ''));
  }
}

/* ---------------------------------------------------------- 1. H1 日报归因方向 */
const AURORA = '300203';
let buyDays = 0;
let sellDays = 0;
let playerMentions = 0;

for (const seed of [1, 2, 3, 5, 7, 11, 42, 99, 2026, 12345]) {
  let game = newGame({ seed });
  for (let step = 0; step < 40 && game.status === 'playing'; step++) {
    let action = null;
    const view = game.activeDay;
    if (view % 2 === 1) {
      try {
        const out = trade(game, { action: 'buy', code: AURORA, lots: 15 });
        game = out.game;
        action = 'buy';
      } catch { /* 资金不足时跳过 */ }
    } else {
      const held = game.holdings[AURORA];
      if (held && held.shares >= 1500) {
        try {
          const out = trade(game, { action: 'sell', code: AURORA, lots: 15 });
          game = out.game;
          action = 'sell';
        } catch { /* 跌停等无法卖出时跳过 */ }
      }
    }
    const advanced = advanceDay(game);
    game = advanced.game;
    const daily = advanced.report;
    const report = daily.stocks[AURORA];
    const dm = Object.fromEntries(report.drivers.map((d) => [d.key, d.pct]));
    const reason = report.reason;

    if (reason.includes('你的买入')) {
      playerMentions += 1;
      check(`seed ${seed} day ${report.day}: “你的买入”必须对应正的玩家贡献`, dm.player > 0, `dm.player=${dm.player} | ${reason}`);
    }
    if (reason.includes('你的卖出')) {
      playerMentions += 1;
      check(`seed ${seed} day ${report.day}: “你的卖出”必须对应负的玩家贡献`, dm.player < 0, `dm.player=${dm.player} | ${reason}`);
    }
    if (dm.player >= 0.2 && action === 'buy') buyDays += 1;
    if (dm.player <= -0.2 && action === 'sell') sellDays += 1;

    // 每一个“支撑主要来自…”里的括号数值必须 >= 0；“拖累主要来自…”里的必须 < 0。
    for (const clause of reason.split('；')) {
      if (clause.startsWith('支撑主要来自')) {
        const nums = [...clause.matchAll(/（([+-]?\d+\.\d+)%）/g)].map((m) => Number(m[1]));
        check(`seed ${seed} day ${report.day}: 支撑项不出现负数`, nums.length > 0 && nums.every((n) => n >= 0), clause);
      }
      if (clause.startsWith('拖累主要来自')) {
        const nums = [...clause.matchAll(/（([+-]?\d+\.\d+)%）/g)].map((m) => Number(m[1]));
        check(`seed ${seed} day ${report.day}: 拖累项不出现正数`, nums.length > 0 && nums.every((n) => n < 0), clause);
      }
      check(`seed ${seed} day ${report.day}: 不再把全部归因统称为“推力/拖累”`, !/^主要(推力|拖累)来自/.test(clause), clause);
    }

    // 新闻语气词必须跟新闻自身的 tone 一致，而不是跟当天股价涨跌绑定。
    const stockNews = daily.news.find((n) => (n.type === 'company' || n.type === 'industry') && Array.isArray(n.codes) && n.codes.includes(AURORA));
    const marketNews = daily.news.find((n) => n.type === 'market');
    if (stockNews) {
      if (stockNews.tone === 'good') {
        check(`seed ${seed} day ${report.day}: 好消息被说成利好`, !reason.includes(`利空消息「${stockNews.title}」`) || reason.includes(`利好消息「${stockNews.title}」`), reason);
      } else {
        check(`seed ${seed} day ${report.day}: 坏消息被说成利空`, !reason.includes(`利好消息「${stockNews.title}」`) || reason.includes(`利空消息「${stockNews.title}」`), reason);
      }
    } else if (marketNews) {
      if (marketNews.tone === 'good') {
        check(`seed ${seed} day ${report.day}: 市场好消息说“带动”`, reason.includes(`「${marketNews.title}」带动了整体氛围`) || reason.includes(`「${marketNews.title}」拖累了整体氛围`), reason);
        check(`seed ${seed} day ${report.day}: 市场好消息不写“拖累”`, !reason.includes(`「${marketNews.title}」拖累了整体氛围`), reason);
      } else {
        check(`seed ${seed} day ${report.day}: 市场坏消息说“拖累”`, reason.includes(`「${marketNews.title}」带动了整体氛围`) || reason.includes(`「${marketNews.title}」拖累了整体氛围`), reason);
        check(`seed ${seed} day ${report.day}: 市场坏消息不写“带动”`, !reason.includes(`「${marketNews.title}」带动了整体氛围`), reason);
      }
    }
  }
}

check('回归样本中确实出现“你的买入”', playerMentions > 0 && buyDays > 0, `mentions=${playerMentions}, buyDays=${buyDays}`);
check('回归样本中确实出现“你的卖出”', sellDays > 0, `sellDays=${sellDays}`);

// 评审给出的精确复现场景：seed 1，第 1 日买 15 手极光后收盘。
{
  let g = newGame({ seed: 1 });
  g = trade(g, { action: 'buy', code: AURORA, lots: 15 }).game;
  const out = advanceDay(g);
  const rep = out.report.stocks[AURORA];
  const dm = Object.fromEntries(rep.drivers.map((d) => [d.key, d.pct]));
  check('seed1 买入后 player 贡献为正', dm.player > 0, JSON.stringify(dm));
  check('seed1 买入后日报不会写“你的卖出”', !rep.reason.includes('你的卖出'), rep.reason);
  if (Math.abs(dm.player) >= 0.2) {
    check('seed1 买入后日报明确归因为“你的买入”', rep.reason.includes('你的买入'), rep.reason);
  }
}

/* ---------------------------------------------------------- 2. M1 种子范围 */
{
  check('seed 3000000000 可原样保存', newGame({ seed: 3000000000 }).seed === 3000000000);
  check('seed 4294967295 可原样保存', newGame({ seed: 4294967295 }).seed === 4294967295);
  check('seed 12345 保持原值', newGame({ seed: 12345 }).seed === 12345);
}

/* ---------------------------------------------------------- 3. 文案边界（H2 / M2 / M4 / L1） */
{
  const clientSrc = fs.readFileSync(path.join(root, 'client.js'), 'utf8');
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const bannedClient = ['能拿更多分红', '参与公司决策', '参与分红与公司决策', '还能成为大股东、拿到分红', '次日股价相应除息', '收盘 · 进入第'];
  for (const phrase of bannedClient) {
    check(`client.js 不再出现旧文案“${phrase}”`, !clientSrc.includes(phrase));
  }
  const bannedReadme = ['由公司盈利、成长速度和行业景气决定', '不会盖过基本面', '次日除息', '有挑战性的中期目标'];
  for (const phrase of bannedReadme) {
    check(`README 不再出现旧表述“${phrase}”`, !readme.includes(phrase), phrase);
  }
  check('client.js 说明大股东是长期彩蛋', clientSrc.includes('长期彩蛋') && clientSrc.includes('同比例分红'));
  check('client.js 提醒 70% 不可达与所需资金量级', clientSrc.includes('425 万元') && clientSrc.includes('63,000 股'));
  check('client.js 除息规则改成“当天收盘价”', clientSrc.includes('当天收盘价就按每股分红除息下调'));
  check('client.js 回执包含账面浮盈说明', clientSrc.includes('账面浮盈'));
  check('client.js 种子上限为 4294967295', clientSrc.includes('n > 4294967295') && clientSrc.includes('4294967295'));
}

console.log(`\nregressions: ${total - failures.length}/${total} passed` + (failures.length ? `, ${failures.length} failed` : ''));
if (failures.length) {
  for (const f of failures) console.log(' - ' + f.name + (f.detail ? ' — ' + f.detail : ''));
  process.exit(1);
}
