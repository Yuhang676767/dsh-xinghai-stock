// 星海股市 · 纯规则引擎
// 这个文件不依赖 DSH，也不访问网络或文件系统：输入一个状态，返回新的状态。
// 设计目标：
//   1. 趋势来自“估值锚 + 行业周期 + 市场情绪 + 动量 + 资金流”，并带有情绪正反馈、
//      估值约束与恐慌抛售形成的泡沫循环，不是每天纯掷骰子。
//   2. 你的买卖会吃掉/砸出盘口流动性，立即改变价格，并留下持续几天的资金流影响。
//   3. 所有随机性来自可复现的种子，便于测试和复盘。

import crypto from 'node:crypto';

export const SAVE_VERSION = 1;
export const TOTAL_DAYS = 120;
export const MONTH_DAYS = 20;
export const TOTAL_MONTHS = 6;
export const PRE_DAYS = 24;
export const INITIAL_CASH = 500000;
export const LOT_SIZE = 100;
export const FEE_RATE = 0.001;
export const FUND_FEE_RATE = 0.001;
export const FUND_MGMT_DAILY_FEE = 0.00002;
export const FUND_MIN_UNITS = 100;
export const LIMIT_RATE = 0.1;
export const MAJOR_HOLDER_PCT = 70;
export const INDEX_BASE = 1000;
export const MAX_TRADE_RECORDS = 400;
export const MIN_DAYS = 1;
export const MAX_DAYS = 1000;
export const LEVERAGE_TIERS = [2, 3, 5];
export const MARGIN_DAILY_RATE = 0.0005;
export const LONG_MAINTENANCE_RATIO = 0.20;
export const SHORT_MAINTENANCE_RATIO = 0.25;

// 影响系数（每个交易日对收益率的贡献）
// 情绪项比第一版更“重”：市场、行业、个股情绪与趋势互相喂养，容易形成持续数周的
// 上涨—狂热—回落周期；估值回归则在狂热时暂时钝化、在恐慌时继续施压。
const VALUE_SPEED = 0.035;    // 估值回归速度
const MARKET_SENS = 0.0065;   // 市场情绪 → 个股
const INDUSTRY_SENS = 0.0050; // 行业情绪 → 个股
const MOOD_SENS = 0.0045;     // 个股情绪 → 个股
const MOMENTUM_SENS = 0.050;  // 五日动量延续
const FLOW_SENS = 0.20;       // 玩家资金流压力 → 次日及后续
const MOOD_TREND_FEED = 0.010;    // 指数 5 日涨幅 → 市场情绪的正反馈
const INDUSTRY_TREND_FEED = 0.020; // 行业 5 日涨幅 → 行业情绪
const STOCK_TREND_FEED = 0.012;    // 个股 5 日涨幅 → 个股人气
const PANIC_SENS = 0.006;     // 市场恐慌时额外的负漂移
const MANIA_VALUE_RELIEF = 0.30; // 狂热时估值回归暂时减弱 30%

export class StockGameError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'StockGameError';
    this.code = code;
  }
}

export const INDUSTRY_NAMES = {
  consumer: '消费',
  tech: '科技',
  energy: '能源',
};

// 四只基金：一只宽基指数基金 + 三只行业组合基金。
// 它们没有独立的“基金经理选股”随机性：净值完全由对应股票当天的总回报驱动，
// 所以指数基金就是“什么都不挑、等权持有整个市场”的基准；因为把分红计入总回报，
// 它和只看股价的星海综合指数会有细小差别。
export const FUND_DEFS = [
  {
    code: 'F0001', name: '星海综合指数基金', shortName: '星海指数', kind: 'index',
    industry: null, tagline: '一键持有全部 9 只股票，和“星海综合指数”同涨同跌。',
    desc: '宽基指数基金：按规则持有市场里的全部公司，用来当作“什么都不操作”的基准。',
  },
  {
    code: 'F0101', name: '星海消费精选', shortName: '消费组合', kind: 'industry', industry: 'consumer',
    tagline: '打包麦香食品、甜心潮玩、云裳服饰，跟着消费景气一起呼吸。',
    desc: '行业组合：三只消费股的平均表现，波动通常比单只热门股小。',
  },
  {
    code: 'F0201', name: '星海科技先锋', shortName: '科技组合', kind: 'industry', industry: 'tech',
    tagline: '打包星河科技、智学教育、极光游戏，弹性更大，涨跌都更猛。',
    desc: '行业组合：三只科技股的平均表现，适合观察行业轮动，但别忽略它的波动。',
  },
  {
    code: 'F0301', name: '星海能源稳健', shortName: '能源组合', kind: 'industry', industry: 'energy',
    tagline: '打包绿源电力、蓝焰燃气、城建基建，偏稳，但也有自己的周期。',
    desc: '行业组合：三只能源股的平均表现，分红与周期属性更明显。',
  },
];

export const STOCK_DEFS = [
  {
    code: '600101', name: '麦香食品', industry: 'consumer', price: 18.60,
    floatLots: 24000, totalLots: 32000, impact: 1.15, beta: 0.80, vol: 0.0065,
    trait: '稳健消费', dividends: [0.22, 0.30],
    business: '面包、饼干和早餐麦片，超市货架上最常见的那一类。',
    dividendNote: '现金流稳定，通常每年两次分红，但增长慢。',
  },
  {
    code: '300102', name: '甜心潮玩', industry: 'consumer', price: 12.80,
    floatLots: 4000, totalLots: 5600, impact: 0.75, beta: 1.15, vol: 0.0115,
    trait: '热门新消费', dividends: [0.08, 0.12],
    business: '盲盒、毛绒挂件和联名手办，年轻人排队买的潮玩品牌。',
    dividendNote: '人气来得快去得也快，分红不多，主要看大家还喜不喜欢它。',
  },
  {
    code: '600103', name: '云裳服饰', industry: 'consumer', price: 9.40,
    floatLots: 3000, totalLots: 4300, impact: 0.80, beta: 0.95, vol: 0.0090,
    trait: '平价服装', dividends: [0.10, 0.15],
    business: '做基本款 T 恤和外套，靠薄利多销，受消费景气影响明显。',
    dividendNote: '消费好的年份分红不错，消费冷的时候会明显缩水。',
  },
  {
    code: '300201', name: '星河科技', industry: 'tech', price: 36.50,
    floatLots: 8000, totalLots: 11000, impact: 1.35, beta: 1.30, vol: 0.0125,
    trait: '科技龙头', dividends: [0.16, 0.26],
    business: '研发服务器芯片和云计算设备，是科技板块里最受关注的大块头。',
    dividendNote: '赚得多、分红也稳，但估值高，情绪一变也跌得不含糊。',
  },
  {
    code: '300202', name: '智学教育', industry: 'tech', price: 21.00,
    floatLots: 3500, totalLots: 4900, impact: 0.88, beta: 1.10, vol: 0.0100,
    trait: '在线教育', dividends: [0.12, 0.20],
    business: '做在线课程和学习硬件，成长性不错，也容易被政策消息影响。',
    dividendNote: '有利润后愿意分红，但投入研发也大，分红中等。',
  },
  {
    code: '300203', name: '极光游戏', industry: 'tech', price: 14.60,
    floatLots: 900, totalLots: 1300, impact: 1.05, beta: 1.40, vol: 0.0135,
    trait: '小盘弹性', dividends: [0.08, 0.14],
    business: '只有一款爆款游戏的小公司，盘子小，一点资金就能把它推得很高。',
    dividendNote: '分红不稳定，主要看新游戏卖得好不好。',
  },
  {
    code: '600301', name: '绿源电力', industry: 'energy', price: 7.20,
    floatLots: 12000, totalLots: 17000, impact: 0.95, beta: 0.65, vol: 0.0060,
    trait: '公用事业', dividends: [0.18, 0.22],
    business: '运营水电站和光伏电站，生意稳定，像收租一样慢慢赚钱。',
    dividendNote: '现金流稳，是九家公司里分红最实在的“收租型”选手。',
  },
  {
    code: '600302', name: '蓝焰燃气', industry: 'energy', price: 11.30,
    floatLots: 5000, totalLots: 7000, impact: 0.85, beta: 0.85, vol: 0.0078,
    trait: '周期燃气', dividends: [0.20, 0.24],
    business: '城市管道燃气供应商，盈利和能源价格、冬季需求关系很大。',
    dividendNote: '分红不错，但盈利会跟着能源价格上下波动。',
  },
  {
    code: '600303', name: '城建基建', industry: 'energy', price: 6.50,
    floatLots: 6000, totalLots: 9000, impact: 0.90, beta: 0.90, vol: 0.0080,
    trait: '稳增长基建', dividends: [0.09, 0.12],
    business: '修路、修桥、建园区，订单很多但利润率不高。',
    dividendNote: '分红稳步但不算高，行业景气主要看投资和能源需求。',
  },
];

// 学习内容：六个月，每月两篇文章，随游戏进度解锁。
// 文风面向初二学生：先讲道理，再联系游戏里刚发生的事。
export const CHAPTERS = [
  {
    month: 1, title: '规则与订单', tagline: '先学会规则，再按按钮',
    intro: '第一个月，我们只弄懂四件事：股票是什么、为什么价格会动、T+1 与涨跌停、手续费和成交量。',
    reviewQuestion: '今天买进的股票，为什么今天卖不掉？',
    cards: [
      {
        id: 'm1-ownership', title: '股票到底是什么？',
        body: [
          '一家公司需要钱发展，就把自己的所有权切成很多小份，拿到市场上卖。每一份就是一股股票，买一股，你就拥有了公司很小很小的一部分。',
          '公司第一次把股票卖给投资者，叫“一级市场”，钱会进公司口袋，用来建厂、研发。之后股民之间互相买卖，叫“二级市场”，你买股票的钱付给了卖家，并不是付给公司。',
          '所以，股价上涨本身不会让公司多出一分钱；但股价高、公司又能顺利融资时，公司确实更容易拿到钱去扩张。',
        ],
        takeaway: '买股票，买的是公司未来赚钱能力的一小份；日常交易是股东之间的转手。',
        inGame: '你在行情页买入 1 手（100 股）股票，就成了这家公司的股东。以后公司分红，你按持股数量领取。',
      },
      {
        id: 'm1-orders', title: '一张订单的四个关键词',
        body: [
          'T+1：今天买入的股票，要到下一个交易日才能卖出。这个规则防止大家一天之内无限次追涨杀跌。',
          '涨跌停：A 股普通股票一天最多涨 10%、最多跌 10%，到了上限叫“涨停”，到了下限叫“跌停”。涨停时可能买不到，跌停时可能卖不掉。',
          '手续费：每次买卖券商都要收佣金，本游戏买入和卖出都按成交金额的 0.1% 收取，没有另外的税费。来回一趟，成本可能比你想的高。',
          '成交量与冲击：成交量是当天成交了多少股。买的人多、盘子又小，价格就要往上跳；反过来，大笔卖出会把价格砸下去。',
        ],
        takeaway: '下单之前先问自己：今天能卖吗？会碰到涨跌停吗？手续费多少？我的单子会把价格推多远？',
        inGame: '下单面板会实时告诉你这次下单最多能成交多少手、预计均价是多少。试着先买 1 手，再看看 10 手会把价格推高多少。',
      },
    ],
  },
  {
    month: 2, title: '情绪与跟风', tagline: '别人贪婪时，你要多看两眼',
    intro: '第二个月，你会不断看到“消息”和“大家怎么看”。情绪能把价格推得很远，但它不会永远持续。',
    reviewQuestion: '一条好消息出来时，股价一定涨吗？为什么？',
    cards: [
      {
        id: 'm2-emotion', title: '情绪为什么能推着价格跑',
        body: [
          '短期里，股价不只由公司赚多少钱决定，还由大家“愿意出多少钱”决定。看好的人多，愿意出更高价，价格就往上走；害怕的人多，愿意低价卖掉，价格就往下掉。',
          '情绪有惯性：今天很乐观，明天往往还有一点乐观；但它也会慢慢冷静下来，向公司真实赚钱的能力靠拢。',
          '如果股价已经比公司本身值钱的部分高出很多，那多出来的部分就是“乐观溢价”。溢价可以更高，也可以某天突然消失。',
        ],
        takeaway: '价格 = 大家对未来的预期 + 情绪溢价；情绪会均值回归，不会永远单边。',
        inGame: '打开行情页的“估值温度”：当价格远高于合理价值时，它会把后边的收益往回拉。每日报告也会告诉你，今天有多少涨幅来自情绪。',
      },
      {
        id: 'm2-herd', title: '追涨、羊群与 FOMO',
        body: [
          '看到别人赚钱，自己也想冲进去，这种怕错过的感觉叫 FOMO。很多人一起追涨，就会形成“羊群效应”：价格涨→更多人买→价格继续涨。',
          '但羊群推高的价格，需要后来的人用更高的价格接手。一旦新买家变少，最早跑的人往往赚得最多，最后冲进去的人承担最大风险。',
          '一个实用的习惯：下单前问自己“我为什么买？”如果理由只是“它最近一直在涨”，那你买的其实是别人的情绪。',
        ],
        takeaway: '上涨本身不是买入理由；买在情绪高点，可能要用很长时间等它回本。',
        inGame: '观察连续大涨的股票：当估值温度显示“偏贵”时，试着先放进自选观察几天，而不是立刻全仓。',
      },
    ],
  },
  {
    month: 3, title: '行业与分红', tagline: '公司赚钱，股东才能真正分到钱',
    intro: '第三个月，行业轮动会越来越明显，你也会第一次亲手领到分红。分红到底是不是白送的钱？',
    reviewQuestion: '分红到账那天，股价通常会怎么变？为什么？',
    cards: [
      {
        id: 'm3-industry', title: '行业也有四季',
        body: [
          '消费、科技、能源三个行业，就像三块不同的天气。消费者的钱多了，消费行业订单变多；新技术带来新产品，科技行业订单变多；能源价格变化，则会影响电力和燃气公司的盈利。',
          '资金会在行业之间流动：某个行业出现好消息，资金涌进去，行业里几乎所有公司都会受到一些带动；等热度过去，资金又会转向别处。',
          '同属一个行业，公司质地也不同：龙头更稳，小盘弹性更大。行业向上不代表每家公司都涨，行业向下也不代表所有公司都跌。',
        ],
        takeaway: '先看行业风向，再看具体公司；别把一只股票当成整个市场。',
        inGame: '每天的报告会写清行业新闻影响了哪些股票。第 3 个月开始，留意“行业情绪”和“个股估值”是否站在同一方向。',
      },
      {
        id: 'm3-dividend', title: '分红不是白送的钱',
        body: [
          '公司赚了钱，可以留一部分再投资，也可以把一部分现金分给股东，这就是分红。游戏里在第 60 天和第 120 天收盘后，向当天持有股票的人发放现金分红。',
          '关键点：分红当天，股价会相应下调。比如 10 元的股票每股分红 0.5 元，分红后股价大约变成 9.5 元，你手里多了 0.5 元现金。你的总资产并没有因为分红凭空变多。',
          '那分红有什么用？它把“公司赚到的真金白银”交到你手上，让你真正落袋为安；一家能持续分红的公司，通常说明它的利润不是纸面数字。长期看，分红是总回报里很重要的一部分。',
        ],
        takeaway: '分红是把公司赚的钱从股价里“拿出来”交给你；总资产不变，但现金落袋了。',
        inGame: '第 60 天和第 120 天收盘后会自动分红。打开当日报告和持仓，看看现金多了多少、股价怎么除息，再算一算总资产变没变。',
      },
    ],
  },
  {
    month: 4, title: '泡沫与分歧', tagline: '有分歧才有成交量',
    intro: '第四个月，市场可能变得很热。你会遇到“利好出尽”、成交量忽然放大，还有看起来很美的故事。',
    reviewQuestion: '为什么有时候公布了重大好消息，股价反而下跌？',
    cards: [
      {
        id: 'm4-bubble', title: '价格 ≠ 价值：泡沫是怎么吹起来的',
        body: [
          '一家公司值多少钱，长期看取决于它未来能赚多少钱。但短期里，价格还取决于大家愿意为它付多少。当价格远远超过公司真实赚钱能力时，多出来的部分就叫泡沫。',
          '泡沫需要两个条件：一个好听的故事，以及源源不断的新买家。只要有新人愿意用更高的价格接手，价格就能继续涨。可一旦新买家变少，故事就撑不住价格了。',
          '“这次不一样”是泡沫里最常见的一句话。历史上，郁金香、互联网股票、热门概念都出现过类似的故事。',
        ],
        takeaway: '故事可以推高价格，但不能代替利润。上涨越依赖新买家，就越不稳定。',
        inGame: '当股票的估值温度很热、而且连续多日大涨时，想想你是被故事吸引，还是被真实的分红和盈利吸引。',
      },
      {
        id: 'm4-volume', title: '分歧才有成交：成交量告诉你什么',
        body: [
          '有人觉得会涨、愿意买；有人觉得太贵、愿意卖，双方在某个价格达成一致，才会成交。所以成交量放大，往往说明大家的分歧变大了。',
          '放量大涨可能是资金积极进场，也可能是有人借着热闹出货；放量大跌可能是恐慌，也可能是利空出尽。单独一个成交量数字不能告诉你涨跌，要结合价格位置和消息一起看。',
          '你的交易也是成交量的一部分。一笔大单吃掉了卖盘，就会把价格推高；你买得越多，后面的上涨里属于“你自己推出来”的部分就越大。',
        ],
        takeaway: '成交量是分歧的温度计，不是涨跌的预测器；配合消息和估值一起读。',
        inGame: '看每日报告里的“你的影响”：如果你买入后上涨几乎都是自己推动的，那么你一停手，价格就可能回落。',
      },
    ],
  },
  {
    month: 5, title: '回撤与风险', tagline: '先想能亏多少，再想能赚多少',
    intro: '第五个月，市场可能转冷。回撤、恐慌、卖不出去，是每个投资者都要面对的功课。',
    reviewQuestion: '跌停时为什么可能卖不掉？大股东想卖股票会怎样？',
    cards: [
      {
        id: 'm5-drawdown', title: '回撤：不是亏了才有风险',
        body: [
          '回撤是指资产从最高点往下跌的幅度。比如你有 10 万元，涨到 12 万又跌回 10 万，这次回撤就是约 16.7%，虽然还没亏本金，但过程已经够让人难受。',
          '跌 50% 后，要涨 100% 才能回本。这就是为什么风险控制里，避免大亏比多赚几个点更重要。',
          '控制回撤不是永远空仓，而是：不要把所有钱压在一只股票上；不要用生活费投资；买入前先想好“如果它跌 20%，我还能不能拿得住”。',
        ],
        takeaway: '亏损和回撤不对称：先保住本金，才有后面的机会。',
        inGame: '每月报告会显示你的“最大回撤”。如果你在最高点全仓一只小盘股，回撤可能会很大。',
      },
      {
        id: 'm5-fear', title: '恐慌是怎样自我强化的',
        body: [
          '坏消息出现→大家害怕→急着卖出→价格下跌→更多人害怕……恐慌和贪婪一样会传染。市场越冷，买盘越少，一笔不算大的卖单就能把价格砸下去。',
          '跌停时，想卖的人排着队，却几乎没人愿意接，这就是流动性风险：你的股票账面还在，但一时变不了现。',
          '冷静的做法不是硬扛或乱割，而是回到公司本身：它赚钱的能力变了吗？如果只是情绪冷了，价格早晚会向价值靠拢；如果基本面真的坏了，就得重新评估。',
        ],
        takeaway: '恐慌会让好资产被贱卖，也会让坏资产暂时看起来便宜；先分辨原因，再行动。',
        inGame: '当市场温度“偏冷”时，可以翻开每日报告，看看下跌是来自情绪、行业，还是公司价值真的变差了。',
      },
    ],
  },
  {
    month: 6, title: '复盘与工具', tagline: '分清运气与能力',
    intro: '最后一个月，我们回头看整段旅程：你的收益里，多少来自判断，多少来自运气？也补一节关于做空和杠杆的知识。',
    reviewQuestion: '你赚的（或亏的）钱，主要是哪几个决定造成的？',
    cards: [
      {
        id: 'm6-review', title: '复盘：分清运气与能力',
        body: [
          '赚了钱，不等于每个决定都对；亏了钱，也不等于每个决定都错。市场里有很多随机性，短期结果会放大运气的成分。',
          '复盘可以问三个问题：第一，我当时为什么买/卖？第二，后来发生了什么，和我的理由一致吗？第三，如果重来一次，我会怎么改？',
          '也别忘了和市场基准比一比。指数代表“什么都不挑、跟着大盘走”的结果。长期稳定跑赢指数很难，能做到的人不多。',
        ],
        takeaway: '复盘是拿结果对照当初的理由，而不是只盯着赚亏数字。',
        inGame: '通关后看成绩单：你的收益率、星海指数收益率、最大回撤，以及交易记录里最赚和最亏的几笔。',
      },
      {
        id: 'm6-short', title: '知识加餐：做空与杠杆为什么危险',
        body: [
          '做空是“先借股票卖掉，等跌了再买回来还”。方向看对能赚钱，但股票上涨的空间理论上是无限的，亏损也可能远超本金。',
          '杠杆是借券商的钱来交易。比如 10 倍杠杆，股价反向波动 10%，本金就可能亏光，还会被强制卖出，这叫“爆仓”。',
          '借来的钱有利息和期限，市场又可能在最不利的时候波动。所以在真实市场里，做空和杠杆都是高风险工具，不适合新手。本游戏默认关闭这两个操作；即使你在玩法选项里开启了简化模拟，也希望你知道它们为什么危险。',
        ],
        takeaway: '不懂的工具不要碰；借钱投资、借股票卖出，都可能让你亏得比本金还多。',
        inGame: '默认的一局只做多、只用自有现金。开启杠杆或做空后，请留意交易台的利息、保证金与强平提示——这些规则被大幅简化，不能照搬到真实市场。',
      },
    ],
  },
];

export const MONTH_TITLES = CHAPTERS.map((c) => `第 ${c.month} 月 · ${c.title}`);

// ---------------------------------------------------------------------------
// 基础工具
// ---------------------------------------------------------------------------

function clamp(x, lo, hi) {
  return Math.min(hi, Math.max(lo, x));
}

function round2(x) {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

function round4(x) {
  return Math.round((x + Number.EPSILON) * 10000) / 10000;
}

function average(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function moneyText(x) {
  return `¥${Number(x).toFixed(2)}`;
}

function normalizeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return (Math.floor(seed) >>> 0) || 1;
  if (typeof seed === 'string' && seed.trim() !== '') {
    const s = seed.trim();
    if (/^\d+$/.test(s)) return (Number(s) >>> 0) || 1;
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) || 1;
  }
  return (crypto.randomBytes(4).readUInt32BE(0) >>> 0) || 1;
}

// 可序列化、可复现的伪随机数（每局状态里保存 rngState）。
function nextU32(game) {
  let a = (game.rngState >>> 0) + 0x6d2b79f5;
  a = a >>> 0;
  game.rngState = a;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function rand(game) {
  return nextU32(game);
}

function gauss(game) {
  let u = 0;
  let v = 0;
  while (u === 0) u = nextU32(game);
  while (v === 0) v = nextU32(game);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function between(game, lo, hi) {
  return lo + (hi - lo) * rand(game);
}

function intBetween(game, lo, hi) {
  return lo + Math.floor(rand(game) * (hi - lo + 1));
}

function limitPrices(prevClose) {
  return {
    limitUp: Math.round(prevClose * 110) / 100,
    limitDown: Math.round(prevClose * 90) / 100,
  };
}

// 把新一局的可选规则规整成稳定形状。默认仍是原来的 120 日、纯多头、现金交易。
export function normalizeOptions(raw = {}) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const infinite = o.infinite === true;
  let totalDays = TOTAL_DAYS;
  if (!infinite) {
    // 既接受界面传进来的 days，也接受已经规整过、带 totalDays 的规则对象，
    // 这样 index.js 里“先规整、再交给 newGame”的两步流程不会把自定义天数丢掉。
    const rawDays = o.days === undefined || o.days === null || o.days === '' ? o.totalDays : o.days;
    const wanted = rawDays === undefined || rawDays === null || rawDays === '' ? TOTAL_DAYS : Number(rawDays);
    if (!Number.isInteger(wanted) || wanted < MIN_DAYS || wanted > MAX_DAYS) {
      throw new StockGameError('INVALID_DAYS', `交易日数量需要是 ${MIN_DAYS}–${MAX_DAYS} 之间的整数。`);
    }
    totalDays = wanted;
  }
  return {
    leverage: o.leverage === true,
    short: o.short === true,
    infinite,
    cardsUnlocked: infinite ? true : o.cardsUnlocked === true,
    totalDays: infinite ? null : totalDays,
  };
}

// 旧存档没有 rules 字段：按最初的默认规则读取，保证兼容。
export function getRules(game) {
  const r = game && game.rules && typeof game.rules === 'object' ? game.rules : {};
  const infinite = r.infinite === true;
  let totalDays = Number.isInteger(r.totalDays) ? r.totalDays : TOTAL_DAYS;
  if (!infinite) totalDays = clamp(totalDays, MIN_DAYS, MAX_DAYS);
  return {
    leverage: r.leverage === true,
    short: r.short === true,
    infinite,
    cardsUnlocked: infinite ? true : r.cardsUnlocked === true,
    totalDays: infinite ? null : totalDays,
  };
}

// 每 60 个交易日分红一次：第 60 日按第一次方案、第 120 日按第二次方案，之后循环。
// 这样 120 日的默认局和旧行为完全一致，无限模式也能继续收到分红。
function dividendForDay(stock, day) {
  if (!stock.dividends || !stock.dividends.length) return 0;
  if (!(day > 0) || day % 60 !== 0) return 0;
  const cycle = Math.floor(day / 60) - 1;
  return stock.dividends[cycle % stock.dividends.length] || 0;
}

export function getCard(game, cardId) {
  for (const chapter of CHAPTERS) {
    const card = chapter.cards.find((c) => c.id === cardId);
    if (card) return { chapter, card };
  }
  return null;
}

function unlockedCardIds(month) {
  const ids = new Set();
  for (const chapter of CHAPTERS) {
    if (chapter.month <= month) chapter.cards.forEach((c) => ids.add(c.id));
  }
  return ids;
}

// ---------------------------------------------------------------------------
// 新闻与情绪
// ---------------------------------------------------------------------------

const COMPANY_NEWS = [
  { tone: 'good', kind: 'earnings', title: '{name}发布业绩预告：订单增长好于预期', fair: [0.006, 0.018], mood: [0.35, 0.8] },
  { tone: 'good', kind: 'product', title: '{name}新品发布，市场关注度明显升温', fair: [0.0, 0.008], mood: [0.45, 0.95] },
  { tone: 'good', kind: 'analyst', title: '多家机构上调{name}评级，资金关注度上升', fair: [0.0, 0.006], mood: [0.4, 0.9] },
  { tone: 'good', kind: 'order', title: '{name}拿下大额订单，未来产能排期更满', fair: [0.008, 0.022], mood: [0.3, 0.7] },
  { tone: 'bad', kind: 'earnings', title: '{name}业绩预告不及预期，盈利前景蒙上阴影', fair: [-0.022, -0.006], mood: [-0.8, -0.35] },
  { tone: 'bad', kind: 'product', title: '{name}被曝产品质量投诉，品牌口碑承压', fair: [-0.01, 0.0], mood: [-0.95, -0.45] },
  { tone: 'bad', kind: 'cost', title: '{name}原材料成本上涨，利润率受到挤压', fair: [-0.016, -0.005], mood: [-0.7, -0.3] },
  { tone: 'bad', kind: 'analyst', title: '机构下调{name}目标价，短线资金转向谨慎', fair: [-0.008, 0.0], mood: [-0.9, -0.4] },
];

const INDUSTRY_NEWS = {
  consumer: [
    { tone: 'good', title: '消费旺季临近，食品饮料与服饰板块关注度升温' },
    { tone: 'good', title: '居民消费意愿回升，消费板块订单预期改善' },
    { tone: 'bad', title: '消费数据低于预期，消费板块情绪降温' },
    { tone: 'bad', title: '折扣促销增多，消费企业利润率引发担忧' },
  ],
  tech: [
    { tone: 'good', title: '新一波科技产品周期来临，科技板块订单预期改善' },
    { tone: 'good', title: '算力需求持续升温，科技板块获得资金关注' },
    { tone: 'bad', title: '海外需求放缓，科技板块估值承压' },
    { tone: 'bad', title: '研发投入成本上升，科技企业利润预期下调' },
  ],
  energy: [
    { tone: 'good', title: '能源价格上行，电力与燃气板块盈利预期改善' },
    { tone: 'good', title: '稳增长项目提速，能源基建订单预期增加' },
    { tone: 'bad', title: '能源价格回落，能源板块盈利预期下调' },
    { tone: 'bad', title: '成本上升叠加需求走弱，能源板块情绪降温' },
  ],
};

const MARKET_NEWS = [
  { tone: 'good', title: '多项经济数据回暖，市场整体情绪转暖' },
  { tone: 'good', title: '资金面趋于宽松，投资者风险偏好回升' },
  { tone: 'good', title: '外围市场走强，带动今天整体情绪偏暖' },
  { tone: 'bad', title: '经济数据不及预期，市场整体情绪转向谨慎' },
  { tone: 'bad', title: '资金面偏紧，投资者风险偏好下降' },
  { tone: 'bad', title: '外围市场走弱，拖累今天整体情绪偏冷' },
];

function meanReturnPct(returns, n) {
  const list = (returns || []).slice(-n);
  if (!list.length) return 0;
  return (list.reduce((a, b) => a + b, 0) / list.length) * 100;
}

function indexMomentumPct(game) {
  const bars = game.index && game.index.bars ? game.index.bars : [];
  if (bars.length < 2) return 0;
  const last = bars[bars.length - 1].value;
  const back = bars[Math.max(0, bars.length - 6)].value;
  return clamp((last / back - 1) * 100, -15, 15);
}

// 情绪先按 AR(1) 自然衰减/发酵，再用“过去 5 日的涨跌”喂养趋势。
// 市场情绪是正反馈的核心：越涨越乐观、越乐观越涨，直到估值和资金把它拉回。
// 个股人气与行业情绪也带一点惯性，让行情形成板块轮动与持续数周的浪潮。
function decayMoods(game) {
  const idxMom = indexMomentumPct(game);
  const marketFeed = clamp(idxMom * MOOD_TREND_FEED, -0.9, 0.9);
  game.marketMood = clamp(0.94 * game.marketMood + marketFeed + 0.085 * gauss(game), -2.6, 2.6);
  for (const ind of Object.keys(game.industryMood)) {
    const members = game.stocks.filter((s) => s.industry === ind);
    const indMom = members.length ? average(members.map((s) => meanReturnPct(s.retHistory, 5))) : 0;
    const industryFeed = clamp(indMom * INDUSTRY_TREND_FEED, -0.7, 0.7);
    game.industryMood[ind] = clamp(0.94 * game.industryMood[ind] + industryFeed + 0.085 * gauss(game), -2.3, 2.3);
  }
  for (const stock of game.stocks) {
    const stockFeed = clamp(meanReturnPct(stock.retHistory, 5) * STOCK_TREND_FEED, -0.7, 0.7);
    stock.stockMood = clamp(0.90 * stock.stockMood + stockFeed + 0.16 * gauss(game), -2.5, 2.5);
  }
}

function generateNews(game, day) {
  const items = [];
  // 市场级新闻
  if (rand(game) < 0.12) {
    const template = MARKET_NEWS[intBetween(game, 0, MARKET_NEWS.length - 1)];
    const sign = template.tone === 'good' ? 1 : -1;
    const shock = sign * between(game, 0.45, 0.9);
    game.marketMood = clamp(game.marketMood + shock, -2.6, 2.6);
    items.push({
      id: `n-${day}-m`, type: 'market', tone: template.tone, title: template.title,
      detail: template.tone === 'good' ? '这条消息让整个市场的情绪更乐观了一些。' : '这条消息让整个市场的情绪更谨慎了一些。',
      codes: [],
    });
  }
  // 行业级新闻
  for (const ind of Object.keys(INDUSTRY_NEWS)) {
    if (rand(game) < 0.075) {
      const templates = INDUSTRY_NEWS[ind];
      const template = templates[intBetween(game, 0, templates.length - 1)];
      const sign = template.tone === 'good' ? 1 : -1;
      game.industryMood[ind] = clamp(game.industryMood[ind] + sign * between(game, 0.5, 1.0), -2.3, 2.3);
      items.push({
        id: `n-${day}-i-${ind}`, type: 'industry', tone: template.tone, industry: ind,
        title: template.title, detail: `这条消息主要影响${INDUSTRY_NAMES[ind]}行业里的公司。`,
        codes: game.stocks.filter((s) => s.industry === ind).map((s) => s.code),
      });
    }
  }
  // 公司级新闻
  for (const stock of game.stocks) {
    if (rand(game) < 0.08) {
      const template = COMPANY_NEWS[intBetween(game, 0, COMPANY_NEWS.length - 1)];
      const sign = template.tone === 'good' ? 1 : -1;
      const fairRange = template.fair;
      const fLo = Math.min(fairRange[0], fairRange[1]);
      const fHi = Math.max(fairRange[0], fairRange[1]);
      const mRange = template.mood;
      const mLo = Math.min(mRange[0], mRange[1]);
      const mHi = Math.max(mRange[0], mRange[1]);
      stock.fair = Math.max(1, stock.fair * (1 + between(game, fLo, fHi)));
      stock.stockMood = clamp(stock.stockMood + between(game, mLo, mHi), -2.5, 2.5);
      items.push({
        id: `n-${day}-c-${stock.code}`, type: 'company', tone: template.tone, company: stock.code,
        title: template.title.replace('{name}', stock.name),
        detail: template.tone === 'good'
          ? '这条消息既影响大家对这家公司未来盈利的判断，也影响短线情绪。'
          : '这条消息既让投资者下调对公司盈利的判断，也打压了短线情绪。',
        codes: [stock.code],
      });
    }
  }
  return items;
}

// ---------------------------------------------------------------------------
// 建局与盘前准备
// ---------------------------------------------------------------------------

function makeStock(def) {
  const limits = limitPrices(def.price);
  return {
    code: def.code,
    name: def.name,
    industry: def.industry,
    trait: def.trait,
    business: def.business,
    dividendNote: def.dividendNote,
    dividends: [...def.dividends],
    floatShares: def.floatLots * LOT_SIZE,
    totalShares: def.totalLots * LOT_SIZE,
    impact: def.impact,
    beta: def.beta,
    vol: def.vol,
    prevClose: def.price,
    open: def.price,
    high: def.price,
    low: def.price,
    close: def.price,
    price: def.price,
    limitUp: limits.limitUp,
    limitDown: limits.limitDown,
    fair: def.price,
    fTrend: 0,
    stockMood: 0,
    flowPressure: 0,
    retHistory: [],
    volume: 0,
    aiVolume: 0,
    playerVolume: 0,
    dayNet: 0,
    dividendToday: 0,
    bars: [],
  };
}

function prepareMorning(stock) {
  const limits = limitPrices(stock.prevClose);
  stock.open = stock.prevClose;
  stock.high = stock.prevClose;
  stock.low = stock.prevClose;
  stock.price = stock.prevClose;
  stock.limitUp = limits.limitUp;
  stock.limitDown = limits.limitDown;
  stock.volume = 0;
  stock.aiVolume = 0;
  stock.playerVolume = 0;
  stock.dayNet = 0;
  stock.dividendToday = 0;
}

function beginDay(game) {
  const day = game.day + 1;
  for (const stock of game.stocks) {
    stock.prevClose = stock.price;
    prepareMorning(stock);
  }
  for (const code of Object.keys(game.holdings)) {
    const h = game.holdings[code];
    if (!h) continue;
    h.todayBought = 0;
    // 做空同样执行 T+1：今天开空的仓位，下一个交易日才能买回还券。
    h.shortToday = 0;
  }
  ensureFunds(game);
  for (const code of Object.keys(game.fundHoldings)) {
    game.fundHoldings[code].todayBought = 0;
  }
  for (const def of FUND_DEFS) {
    const f = game.funds[def.code];
    f.prevNav = f.nav;
  }
  game.index.prevClose = game.index.value;
  game.activeDay = day;
}

function computeTemperature(game) {
  const bars = game.index.bars;
  const n = bars.length;
  let mom = 0;
  if (n >= 2) {
    const last = bars[n - 1].value;
    const back = bars[Math.max(0, n - 6)].value;
    mom = last / back - 1;
  }
  const warm = game.marketMood * 22 + mom * 100 * 3.2;
  return clamp(Math.round(50 + warm), 0, 100);
}

export function temperatureLabel(value) {
  if (value < 25) return '冰冷';
  if (value < 42) return '偏冷';
  if (value < 58) return '中性';
  if (value < 75) return '偏热';
  return '火热';
}

function buildPregameIndex(game) {
  const n = game.stocks[0].bars.length;
  const bars = [];
  for (let k = 0; k < n; k++) {
    const ratios = game.stocks.map((s) => s.bars[k].close / s.bars[n - 1].close);
    bars.push({ day: game.stocks[0].bars[k].day, value: round2(INDEX_BASE * average(ratios)) });
  }
  game.index = { value: INDEX_BASE, prevClose: INDEX_BASE, bars };
}

export function newGame(options = {}) {
  const seed = normalizeSeed(options && options.seed);
  const rules = normalizeOptions(options && (options.options || options.rules));
  const game = {
    version: SAVE_VERSION,
    seed,
    rules,
    rngState: seed >>> 0,
    createdAt: new Date().toISOString(),
    day: 0,
    activeDay: 1,
    status: 'playing',
    cash: INITIAL_CASH,
    initialCash: INITIAL_CASH,
    holdings: {},
    fundHoldings: {},
    funds: {},
    trades: [],
    tradeSeq: 0,
    totalTrades: 0,
    feesPaid: 0,
    dividendsReceived: 0,
    realizedPnl: 0,
    monthFees: 0,
    monthDividends: 0,
    monthTrades: 0,
    monthStartAssets: INITIAL_CASH,
    monthStartIndex: INDEX_BASE,
    maxAssets: INITIAL_CASH,
    maxDrawdownPct: 0,
    monthMaxAssets: INITIAL_CASH,
    monthMaxDrawdownPct: 0,
    debt: 0,
    interestAccrued: 0,
    monthInterest: 0,
    finishedDay: null,
    finishedBy: null,
    marketMood: 0,
    industryMood: {},
    stocks: [],
    index: { value: INDEX_BASE, prevClose: INDEX_BASE, bars: [] },
    temperature: 50,
    lastReport: null,
    monthReports: [],
    readCards: [],
    finalSummary: null,
  };

  // 初始情绪状态：不全是 0，让每一局开场就有不同的“天气”。
  game.marketMood = clamp(gauss(game) * 0.25, -0.8, 0.8);
  for (const ind of Object.keys(INDUSTRY_NAMES)) {
    game.industryMood[ind] = clamp(gauss(game) * 0.28, -0.8, 0.8);
  }
  game.stocks = STOCK_DEFS.map((def) => makeStock(def));
  for (const stock of game.stocks) {
    stock.fTrend = clamp(gauss(game) * 0.0022, -0.006, 0.006);
    stock.stockMood = clamp(gauss(game) * 0.30, -0.8, 0.8);
  }
  for (const def of FUND_DEFS) {
    game.funds[def.code] = {
      code: def.code, nav: 1, prevNav: 1,
      history: [{ day: -PRE_DAYS, nav: 1 }],
    };
  }

  // 24 个交易日的盘前历史：用同一套规则跑出来，让开局就有 K 线、趋势和估值差。
  for (let i = 0; i < PRE_DAYS; i++) {
    const day = -PRE_DAYS + 1 + i;
    for (const stock of game.stocks) {
      if (i > 0) stock.prevClose = stock.price;
      prepareMorning(stock);
    }
    decayMoods(game);
    generateNews(game, day);
    for (const stock of game.stocks) closeStock(game, stock, day, true);
    closeFunds(game, day, true);
  }

  buildPregameIndex(game);
  game.day = 0;
  game.temperature = computeTemperature(game);
  game.monthStartAssets = INITIAL_CASH;
  game.monthStartIndex = INDEX_BASE;
  game.monthMaxAssets = INITIAL_CASH;
  game.monthMaxDrawdownPct = 0;
  game.status = 'playing';
  beginDay(game);
  return game;
}

// ---------------------------------------------------------------------------
// 日内交易计划（下单前预览与实际成交共用同一套公式）
// ---------------------------------------------------------------------------

function getStock(game, code) {
  const stock = game.stocks.find((s) => s.code === code);
  if (!stock) throw new StockGameError('UNKNOWN_STOCK', '没有找到这只股票，请刷新后重试。');
  return stock;
}

function ensurePlaying(game) {
  if (game.status !== 'playing' || !game.activeDay) {
    throw new StockGameError('GAME_OVER', '本局已经结束，可以查看成绩单，或重新开始一局。');
  }
}

function ensureLots(lots) {
  const n = Number(lots);
  if (!Number.isInteger(n) || n < 1) {
    throw new StockGameError('INVALID_LOTS', '下单数量必须是大于 0 的整数手（1 手 = 100 股）。');
  }
  if (n > 50000) {
    throw new StockGameError('INVALID_LOTS', '单笔最多 50000 手，请分几笔下单。');
  }
  return n;
}

// 把持久化里的持仓规整成统一形状；旧存档没有的融券/融资字段按 0 处理。
function readHolding(game, code) {
  const h = (game.holdings && game.holdings[code]) || {};
  const shares = h.shares || 0;
  const avgCost = h.avgCost || 0;
  return {
    shares,
    todayBought: h.todayBought || 0,
    avgCost,
    debt: h.debt || 0,
    margin: h.margin !== undefined ? h.margin : round2(shares * avgCost),
    shortShares: h.shortShares || 0,
    shortToday: h.shortToday || 0,
    shortAvgPrice: h.shortAvgPrice || 0,
    shortMargin: h.shortMargin || 0,
    shortOpenFee: h.shortOpenFee || 0,
  };
}

// ---------------------------------------------------------------------------
// 基金（指数基金 + 行业组合）：按当日参考净值申购/赎回，不直接冲击个股价格
// ---------------------------------------------------------------------------

function getFundDef(code) {
  const def = FUND_DEFS.find((f) => f.code === code);
  if (!def) throw new StockGameError('UNKNOWN_FUND', '没有找到这只基金，请刷新后重试。');
  return def;
}

function ensureFunds(game) {
  if (!game.holdings || typeof game.holdings !== 'object' || Array.isArray(game.holdings)) game.holdings = {};
  if (!game.fundHoldings || typeof game.fundHoldings !== 'object' || Array.isArray(game.fundHoldings)) game.fundHoldings = {};
  const raw = game.funds && typeof game.funds === 'object' && !Array.isArray(game.funds) ? game.funds : {};
  const lastDay = Number.isFinite(game.day) ? game.day : 0;
  const funds = {};
  for (const def of FUND_DEFS) {
    const old = raw[def.code] || {};
    let nav = Number.isFinite(old.nav) && old.nav > 0 ? round4(old.nav) : 1;
    let prevNav = Number.isFinite(old.prevNav) && old.prevNav > 0 ? round4(old.prevNav) : nav;
    let history = Array.isArray(old.history)
      ? old.history.filter((p) => p && Number.isFinite(p.nav) && Number.isFinite(p.day) && p.nav > 0).map((p) => ({ day: p.day, nav: round4(p.nav) }))
      : [];
    if (!history.length) history = [{ day: lastDay, nav }];
    if (history.length > 400) history = history.slice(-400);
    funds[def.code] = { code: def.code, nav, prevNav, history };
  }
  game.funds = funds;

  // 旧存档没有基金持仓：按空仓处理；未知代码或非正份额丢弃。
  const nextHoldings = {};
  for (const def of FUND_DEFS) {
    const old = game.fundHoldings[def.code];
    if (!old) continue;
    const units = round2(Number(old.units) || 0);
    if (!(units > 0) || !Number.isFinite(units)) continue;
    nextHoldings[def.code] = {
      units,
      todayBought: round2(clamp(Number(old.todayBought) || 0, 0, units)),
      costTotal: round2(Math.max(0, Number(old.costTotal) || 0)),
    };
  }
  game.fundHoldings = nextHoldings;
  return game;
}

function readFundHolding(game, code) {
  const h = (game.fundHoldings && game.fundHoldings[code]) || {};
  const units = round2(Number(h.units) || 0);
  return {
    units,
    todayBought: round2(clamp(Number(h.todayBought) || 0, 0, units)),
    costTotal: round2(Math.max(0, Number(h.costTotal) || 0)),
  };
}

// 基金当天的“底层总回报”：旗下股票今日价格变动（含当天已发放的分红）的等权平均。
// 宽基基金覆盖全部 9 只；行业基金只覆盖对应行业的三只。
function fundUnderlyingReturn(game, def) {
  const members = def.kind === 'index' ? game.stocks : game.stocks.filter((s) => s.industry === def.industry);
  if (!members.length) return 0;
  return average(members.map((s) => (s.price + (s.dividendToday || 0)) / s.prevClose - 1));
}

// 盘中股票成交后，把基金净值按最新价重估（供界面实时展示与总资产计算）。
function refreshFundNavLive(game) {
  ensureFunds(game);
  for (const def of FUND_DEFS) {
    const f = game.funds[def.code];
    const base = f.prevNav > 0 ? f.prevNav : f.nav || 1;
    f.nav = Math.max(0.0001, round4(base * (1 + fundUnderlyingReturn(game, def))));
  }
  return game;
}

// 收盘更新基金净值并写入历史。prehistory=true 时只用于生成盘前历史，不作当日报告。
function closeFunds(game, day, prehistory) {
  const out = [];
  for (const def of FUND_DEFS) {
    const f = game.funds[def.code];
    const base = f.prevNav > 0 ? f.prevNav : f.nav || 1;
    const newNav = Math.max(0.0001, round4(base * (1 + fundUnderlyingReturn(game, def)) * (1 - FUND_MGMT_DAILY_FEE)));
    f.nav = newNav;
    if (prehistory) f.prevNav = newNav;
    f.history.push({ day, nav: newNav });
    if (f.history.length > 400) f.history.shift();
    if (!prehistory) {
      out.push({
        code: def.code, name: def.name, shortName: def.shortName, kind: def.kind, industry: def.industry,
        nav: newNav, prevNav: base, changePct: round2((newNav / base - 1) * 100),
      });
    }
  }
  return out;
}

function currentFundValue(game) {
  if (!game.funds || !game.fundHoldings) return 0;
  let value = 0;
  for (const def of FUND_DEFS) {
    const f = game.funds[def.code];
    const h = readFundHolding(game, def.code);
    if (f && h.units > 0) value += h.units * f.nav;
  }
  return value;
}

// 用户输入的买入“金额”是含手续费之前的上限：份额按净值向下取到 0.01 份，
// 实际成交金额不会超过输入的金额。
export function planFundTrade(game, input) {
  ensurePlaying(game);
  ensureFunds(game);
  const action = input && input.action;
  if (!['buy', 'sell'].includes(action)) {
    throw new StockGameError('INVALID_FUND_ACTION', '基金只能申购（买入）或赎回（卖出）。');
  }
  const def = getFundDef(input && input.code);
  const f = game.funds[def.code];
  const nav = f.nav;
  const h = readFundHolding(game, def.code);
  if (action === 'buy') {
    const rawAmount = Number(input && input.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      throw new StockGameError('INVALID_FUND_AMOUNT', '请输入大于 0 的买入金额。');
    }
    const amount = round2(rawAmount);
    if (amount < 1) {
      throw new StockGameError('INVALID_FUND_AMOUNT', '单笔买入金额至少 1 元。');
    }
    if (amount > 100000000) {
      throw new StockGameError('INVALID_FUND_AMOUNT', '单笔买入金额太大了，请分几笔操作。');
    }
    const units = Math.floor((amount / nav + 1e-9) * 100) / 100;
    if (!(units >= FUND_MIN_UNITS)) {
      throw new StockGameError('FUND_TOO_SMALL', `单笔最少申购 ${FUND_MIN_UNITS} 份基金（按当前净值约 ${moneyText(round2(FUND_MIN_UNITS * nav))}，不含手续费）。`);
    }
    const gross = round2(units * nav);
    const fee = round2(gross * FUND_FEE_RATE);
    const total = round2(gross + fee);
    if (total > game.cash + 1e-9) {
      throw new StockGameError('INSUFFICIENT_CASH', `可用现金不足：这笔申购含手续费共需 ${moneyText(total)}，当前可用 ${moneyText(game.cash)}。`);
    }
    return {
      kind: 'fund', action: 'buy', code: def.code, name: def.name, shortName: def.shortName, nav,
      units: round2(units), gross, amount: gross, fee, total,
      cashBefore: round2(game.cash), cashAfter: round2(game.cash - total),
      minUnits: FUND_MIN_UNITS, requestedAmount: amount,
    };
  }
  const rawUnits = Number(input && input.units);
  if (!Number.isFinite(rawUnits) || rawUnits <= 0) {
    throw new StockGameError('INVALID_FUND_UNITS', '请输入大于 0 的赎回份额。');
  }
  const units = round2(rawUnits);
  if (!(units > 0)) {
    throw new StockGameError('INVALID_FUND_UNITS', '请输入大于 0 的赎回份额。');
  }
  if (units > h.units + 1e-9) {
    throw new StockGameError('INSUFFICIENT_FUND_UNITS', `你只持有 ${h.units.toFixed(2)} 份 ${def.name}，不能赎回 ${units.toFixed(2)} 份。`);
  }
  const sellable = round2(Math.max(0, h.units - h.todayBought));
  if (units > sellable + 1e-9) {
    throw new StockGameError('FUND_T1_LOCKED', `今天申购的 ${h.todayBought.toFixed(2)} 份基金要下一个交易日才能赎回（T+1 规则）；当前可赎回 ${sellable.toFixed(2)} 份。`);
  }
  const gross = round2(units * nav);
  const fee = round2(gross * FUND_FEE_RATE);
  const total = round2(gross - fee);
  const costRemoved = h.units > 0 ? round2(h.costTotal * (units / h.units)) : 0;
  const realizedPnl = round2(total - costRemoved);
  return {
    kind: 'fund', action: 'sell', code: def.code, name: def.name, shortName: def.shortName, nav,
    units, gross, amount: gross, fee, total, proceeds: total, costRemoved, realizedPnl,
    cashBefore: round2(game.cash), cashAfter: round2(game.cash + total),
    minUnits: FUND_MIN_UNITS, sellableUnits: sellable,
  };
}

// 执行基金申购/赎回：现金、持仓、累计费用与成交记录都在这里更新。
export function tradeFund(game, input) {
  ensurePlaying(game);
  const next = clone(game);
  ensureFunds(next);
  const plan = planFundTrade(next, input);
  const def = getFundDef(plan.code);
  const holding = readFundHolding(next, plan.code);
  let realizedPnl = null;
  let note = '';
  let title = '';
  let cashDelta = 0;
  if (plan.action === 'buy') {
    next.cash = round2(next.cash - plan.total);
    cashDelta = round2(-plan.total);
    next.fundHoldings[plan.code] = {
      units: round2(holding.units + plan.units),
      todayBought: round2(holding.todayBought + plan.units),
      costTotal: round2(holding.costTotal + plan.total),
    };
    note = `基金申购成交：${plan.name} ${plan.units.toFixed(2)} 份，成交净值 ${plan.nav.toFixed(4)}，成交金额 ${moneyText(plan.gross)}，手续费 ${moneyText(plan.fee)}，共扣款 ${moneyText(plan.total)}。基金按当日参考净值成交，不直接冲击任何个股的价格。`;
    title = '基金申购成功';
  } else {
    next.cash = round2(next.cash + plan.total);
    cashDelta = plan.total;
    realizedPnl = plan.realizedPnl;
    next.realizedPnl = round2(next.realizedPnl + plan.realizedPnl);
    const remain = round2(holding.units - plan.units);
    if (remain <= 0.0001) {
      delete next.fundHoldings[plan.code];
    } else {
      next.fundHoldings[plan.code] = {
        units: remain,
        todayBought: round2(Math.min(holding.todayBought, remain)),
        costTotal: round2(Math.max(0, holding.costTotal - plan.costRemoved)),
      };
    }
    note = `基金赎回成交：${plan.name} ${plan.units.toFixed(2)} 份，成交净值 ${plan.nav.toFixed(4)}，成交金额 ${moneyText(plan.gross)}，手续费 ${moneyText(plan.fee)}，到账 ${moneyText(plan.total)}；本笔${plan.realizedPnl >= 0 ? '盈利' : '亏损'} ${moneyText(Math.abs(plan.realizedPnl))}。`;
    title = '基金赎回成功';
  }
  next.totalTrades += 1;
  next.monthTrades += 1;
  next.feesPaid = round2(next.feesPaid + plan.fee);
  next.monthFees = round2(next.monthFees + plan.fee);
  next.tradeSeq += 1;
  const impactNote = '基金按参考净值成交，你的申购或赎回不会直接冲击任何一只股票的价格。';
  const record = {
    id: `t${next.tradeSeq}`,
    day: next.activeDay,
    kind: 'fund',
    code: plan.code,
    name: plan.name,
    shortName: def.shortName,
    action: plan.action === 'buy' ? 'fund-buy' : 'fund-sell',
    requestedLots: 0,
    filledLots: 0,
    shares: 0,
    units: plan.units,
    nav: plan.nav,
    avgPrice: plan.nav,
    priceBefore: plan.nav,
    priceAfter: plan.nav,
    impactPct: 0,
    avgSlippagePct: 0,
    gross: plan.gross,
    fee: plan.fee,
    total: plan.total,
    cashDelta,
    partial: false,
    realizedPnl,
    leverage: 1,
    marginRequired: 0,
    loanAmount: 0,
    debtRepaid: 0,
    collateralReleased: 0,
    marginReleased: 0,
    note,
    impactNote,
  };
  next.trades.push(record);
  if (next.trades.length > MAX_TRADE_RECORDS) next.trades.splice(0, next.trades.length - MAX_TRADE_RECORDS);
  markAssets(next);
  return {
    game: next,
    receipt: {
      ...record,
      title,
      message: note,
      impactNote,
      cashAfter: next.cash,
    },
  };
}

// 根据当前价格、流通盘和涨跌停，估算一笔市价单能成交多少、均价多少、会把价格推到哪里。
// action: buy（买入）/ sell（卖出）/ short（开空）/ cover（买回还券）。
// 所有会改变现金的金额都由这里统一计算，实际成交与下单前的预览共用同一套规则。
export function planTrade(game, input) {
  ensurePlaying(game);
  const action = input && input.action;
  if (!['buy', 'sell', 'short', 'cover'].includes(action)) {
    throw new StockGameError('INVALID_ACTION', '未知的交易方向。');
  }
  const rules = getRules(game);
  if ((action === 'short' || action === 'cover') && !rules.short) {
    throw new StockGameError('SHORT_DISABLED', '这一局没有启用做空。想试试的话，可以在“重新开始”时勾选“启用做空”。');
  }
  const stock = getStock(game, input && input.code);
  const lots = ensureLots(input && input.lots);
  const requestedShares = lots * LOT_SIZE;
  const priceBefore = stock.price;
  const holding = readHolding(game, stock.code);
  const floatShares = stock.floatShares;
  const buyerSide = action === 'buy' || action === 'cover';
  let leverage = 1;
  if (action === 'buy') {
    const rawLev = input && input.leverage !== undefined && input.leverage !== null ? Number(input.leverage) : 1;
    if (!Number.isInteger(rawLev) || (rawLev !== 1 && !LEVERAGE_TIERS.includes(rawLev))) {
      throw new StockGameError('INVALID_LEVERAGE', `可以选择的杠杆倍数是 ${LEVERAGE_TIERS.map((n) => `${n}×`).join('、')}（或者不使用杠杆）。`);
    }
    if (rawLev > 1) {
      if (!rules.leverage) {
        throw new StockGameError('LEVERAGE_DISABLED', '这一局没有启用杠杆。想使用杠杆的话，可以在“重新开始”时勾选“启用杠杆”。');
      }
      leverage = rawLev;
    }
  }

  if (action === 'buy' && holding.shortShares > 0) {
    throw new StockGameError('POSITION_CONFLICT', `你正在做空 ${stock.name}，需要先买回还券，才能再买入做多。`);
  }
  if (action === 'sell' && holding.shortShares > 0) {
    throw new StockGameError('POSITION_CONFLICT', `你正在做空 ${stock.name}，不能直接卖出；请用“买回还券”平掉空头。`);
  }
  if (action === 'short' && holding.shares > 0) {
    throw new StockGameError('POSITION_CONFLICT', `你持有 ${stock.name} 的多头仓位，需要先卖出平仓，才能做空。`);
  }

  let fillShares = 0;
  let partial = false;
  let fillReason = null;

  if (action === 'buy') {
    const availableFloat = Math.max(0, floatShares - holding.shares);
    if (availableFloat < LOT_SIZE) {
      throw new StockGameError('NO_FLOAT', '流通盘已经全部在你手里，没有更多股票可以买了。');
    }
    if (priceBefore >= stock.limitUp - 0.0001) {
      throw new StockGameError('LIMIT_UP', `${stock.name} 已经涨停，卖盘很少，这笔买单暂时无法成交。可以等下一个交易日再试。`);
    }
    const capImpact = Math.max(0, stock.limitUp / priceBefore - 1);
    const byLimit = Math.floor((capImpact * floatShares) / stock.impact / LOT_SIZE) * LOT_SIZE;
    const maxShares = Math.max(0, Math.min(availableFloat, byLimit));
    fillShares = Math.min(requestedShares, maxShares);
    if (fillShares < LOT_SIZE) {
      throw new StockGameError('LIMIT_UP', `${stock.name} 已经贴近涨停，再买一手就会把价格推到涨停板之外，暂时无法成交。`);
    }
    partial = fillShares < requestedShares;
    if (partial) fillReason = '涨停附近卖盘不足，只成交了一部分，未成交部分已自动撤销。';
  } else if (action === 'sell') {
    const sellable = Math.max(0, holding.shares - holding.todayBought);
    if (sellable < LOT_SIZE) {
      if (holding.todayBought > 0 && holding.shares > 0) {
        throw new StockGameError('T1_LOCKED', `今天买入的 ${Math.floor(holding.todayBought / LOT_SIZE)} 手要明天才能卖（T+1 规则）。当前没有可卖出的老股。`);
      }
      throw new StockGameError('NO_HOLDING', `你没有持有 ${stock.name}，没有股票可以卖。`);
    }
    if (requestedShares > sellable) {
      throw new StockGameError('INSUFFICIENT_SHARES', `按 T+1 规则，你现在最多可卖 ${Math.floor(sellable / LOT_SIZE)} 手${holding.todayBought > 0 ? `（今天买入的 ${Math.floor(holding.todayBought / LOT_SIZE)} 手明天才能卖）` : ''}。`);
    }
    if (priceBefore <= stock.limitDown + 0.0001) {
      throw new StockGameError('LIMIT_DOWN', `${stock.name} 已经跌停，买盘很少，这笔卖单暂时无法成交。可以等下一个交易日再试。`);
    }
    const capImpact = Math.max(0, 1 - stock.limitDown / priceBefore);
    const byLimit = Math.floor((capImpact * floatShares) / stock.impact / LOT_SIZE) * LOT_SIZE;
    fillShares = Math.min(requestedShares, Math.max(0, byLimit));
    if (fillShares < LOT_SIZE) {
      throw new StockGameError('LIMIT_DOWN', `${stock.name} 已经贴近跌停，再卖一手就会把价格砸到跌停板之外，暂时无法成交。`);
    }
    partial = fillShares < requestedShares;
    if (partial) fillReason = '跌停附近买盘不足，只成交了一部分，未成交部分已自动撤销。';
  } else if (action === 'short') {
    if (priceBefore <= stock.limitDown + 0.0001) {
      throw new StockGameError('LIMIT_DOWN', `${stock.name} 已经跌停，买盘很少，这笔做空卖单暂时无法成交。可以等下一个交易日再试。`);
    }
    const capImpact = Math.max(0, 1 - stock.limitDown / priceBefore);
    const byLimit = Math.floor((capImpact * floatShares) / stock.impact / LOT_SIZE) * LOT_SIZE;
    fillShares = Math.min(requestedShares, Math.max(0, byLimit));
    if (fillShares < LOT_SIZE) {
      throw new StockGameError('LIMIT_DOWN', `${stock.name} 已经贴近跌停，再做空一手就会把价格砸到跌停板之外，暂时无法成交。`);
    }
    partial = fillShares < requestedShares;
    if (partial) fillReason = '跌停附近买盘不足，只成交了一部分，未成交部分已自动撤销。';
  } else {
    // cover：买回还券。受 T+1 限制（当天开空的仓位当天不能买回），并会把价格往上推。
    const coverable = Math.max(0, holding.shortShares - holding.shortToday);
    if (coverable < LOT_SIZE) {
      if (holding.shortShares > 0 && holding.shortToday > 0) {
        throw new StockGameError('T1_LOCKED', `今天开空的 ${Math.floor(holding.shortToday / LOT_SIZE)} 手要明天才能买回还券（T+1 规则）。当前没有可平的空头。`);
      }
      throw new StockGameError('NO_SHORT', `你没有做空 ${stock.name}，不需要买回还券。`);
    }
    if (requestedShares > coverable) {
      throw new StockGameError('INSUFFICIENT_SHARES', `按 T+1 规则，你现在最多可买回 ${Math.floor(coverable / LOT_SIZE)} 手${holding.shortToday > 0 ? `（今天开空的 ${Math.floor(holding.shortToday / LOT_SIZE)} 手要明天才能买回）` : ''}。`);
    }
    if (priceBefore >= stock.limitUp - 0.0001) {
      throw new StockGameError('LIMIT_UP', `${stock.name} 已经涨停，卖盘很少，这笔买回还券单暂时无法成交。可以等下一个交易日再试。`);
    }
    const capImpact = Math.max(0, stock.limitUp / priceBefore - 1);
    const byLimit = Math.floor((capImpact * floatShares) / stock.impact / LOT_SIZE) * LOT_SIZE;
    fillShares = Math.min(requestedShares, Math.max(0, byLimit));
    if (fillShares < LOT_SIZE) {
      throw new StockGameError('LIMIT_UP', `${stock.name} 已经贴近涨停，再买回一手就会把价格推到涨停板之外，暂时无法成交。`);
    }
    partial = fillShares < requestedShares;
    if (partial) fillReason = '涨停附近卖盘不足，只成交了一部分，未成交部分已自动撤销。';
  }

  const actualImpact = (stock.impact * fillShares) / floatShares;
  const avgPrice = round2(buyerSide ? priceBefore * (1 + actualImpact / 2) : priceBefore * (1 - actualImpact / 2));
  const gross = round2(avgPrice * fillShares);
  const fee = round2(gross * FEE_RATE);
  let priceAfter = round2(buyerSide ? priceBefore * (1 + actualImpact) : priceBefore * (1 - actualImpact));
  priceAfter = buyerSide ? Math.min(stock.limitUp, priceAfter) : Math.max(stock.limitDown, priceAfter);
  const impactPct = (priceAfter / priceBefore - 1) * 100;
  const avgSlippagePct = (avgPrice / priceBefore - 1) * 100;
  const filledLots = fillShares / LOT_SIZE;

  // 各动作的现金、保证金与已实现盈亏口径。
  // buy: total = 成交额 + 手续费（含杠杆时其中一部分是借来的）；short: total = 保证金 + 手续费。
  // sell: total = 扣费后到手金额；cover: total = 买回金额 + 手续费。
  let total = 0;
  let proceeds = gross;
  let marginRequired = 0;
  let loanAmount = 0;
  let debtRepaid = 0;
  let collateralReleased = 0;
  let marginReleased = 0;
  let realizedPnl = null;
  let cashAfter = game.cash;

  if (action === 'buy') {
    total = round2(gross + fee);
    marginRequired = leverage > 1 ? round2(total / leverage) : total;
    loanAmount = round2(total - marginRequired);
    cashAfter = round2(game.cash - marginRequired);
    if (marginRequired > game.cash + 0.0001) {
      const needed = round2(marginRequired - game.cash);
      if (leverage > 1) {
        throw new StockGameError('INSUFFICIENT_CASH', `可用现金 ${moneyText(game.cash)} 不够支付这笔 ${filledLots} 手买单的自有保证金（${leverage}× 杠杆约需 ${moneyText(marginRequired)}，其中含手续费 ${moneyText(fee)}，还差 ${moneyText(needed)}）。可以减少手数或降低杠杆再试。`);
      }
      throw new StockGameError('INSUFFICIENT_CASH', `可用现金 ${moneyText(game.cash)} 不够支付这笔 ${Math.floor(fillShares / LOT_SIZE)} 手买单（含手续费约需 ${moneyText(total)}，还差 ${moneyText(needed)}）。可以减少手数再试。`);
    }
  } else if (action === 'sell') {
    total = round2(gross - fee);
    const ratio = holding.shares > 0 ? fillShares / holding.shares : 0;
    debtRepaid = round2(holding.debt * ratio);
    marginReleased = round2(holding.margin * ratio);
    realizedPnl = round2(total - holding.avgCost * fillShares);
    cashAfter = round2(game.cash + total - debtRepaid);
  } else if (action === 'short') {
    total = round2(gross + fee);
    marginRequired = gross;
    cashAfter = round2(game.cash - total);
    if (total > game.cash + 0.0001) {
      const needed = round2(total - game.cash);
      throw new StockGameError('INSUFFICIENT_CASH', `可用现金 ${moneyText(game.cash)} 不够为这笔 ${filledLots} 手做空提供 100% 保证金并支付手续费（约需 ${moneyText(total)}，还差 ${moneyText(needed)}）。可以减少手数再试。`);
    }
  } else {
    total = round2(gross + fee);
    const ratio = holding.shortShares > 0 ? fillShares / holding.shortShares : 0;
    collateralReleased = round2(holding.shortMargin * 2 * ratio);
    marginReleased = round2(holding.shortMargin * ratio);
    const openFeePart = round2(holding.shortOpenFee * ratio);
    realizedPnl = round2((holding.shortAvgPrice - avgPrice) * fillShares - fee - openFeePart);
    cashAfter = round2(game.cash + collateralReleased - total);
  }

  return {
    action,
    code: stock.code,
    name: stock.name,
    requestedLots: lots,
    requestedShares,
    fillShares,
    filledLots,
    partial,
    fillReason,
    priceBefore,
    avgPrice,
    priceAfter,
    impactPct,
    avgSlippagePct,
    gross,
    fee,
    total,
    proceeds,
    leverage,
    marginRequired,
    loanAmount,
    debtRepaid,
    collateralReleased,
    marginReleased,
    realizedPnl,
    cashBefore: game.cash,
    cashAfter,
    availableFloatShares: action === 'buy' ? Math.max(0, floatShares - holding.shares) : 0,
    availableFloatLots: action === 'buy' ? Math.max(0, floatShares - holding.shares) / LOT_SIZE : 0,
    sellableShares: action === 'sell' ? Math.max(0, holding.shares - holding.todayBought) : 0,
    coverableShares: action === 'cover' ? Math.max(0, holding.shortShares - holding.shortToday) : 0,
    holdingShares: holding.shares,
    holdingTodayBought: holding.todayBought,
    holdingDebt: round2(holding.debt),
    holdingMargin: round2(holding.margin),
    shortShares: holding.shortShares,
    shortToday: holding.shortToday,
    shortSellable: Math.max(0, holding.shortShares - holding.shortToday),
    shortMargin: round2(holding.shortMargin),
  };
}

// 真正执行交易：返回新状态（不可变更新）与小票。
export function trade(game, input) {
  ensurePlaying(game);
  const next = clone(game);
  ensureFunds(next);
  const plan = planTrade(next, input);
  const stock = getStock(next, plan.code);
  const holding = readHolding(next, stock.code);
  const fill = plan.fillShares;
  let realizedPnl = null;
  let note = '';
  let title = '';

  if (plan.action === 'buy') {
    next.cash = round2(next.cash - plan.marginRequired);
    const newShares = holding.shares + fill;
    const newCost = holding.avgCost * holding.shares + plan.total;
    next.holdings[stock.code] = {
      shares: newShares,
      todayBought: holding.todayBought + fill,
      avgCost: round4(newCost / newShares),
      debt: round2(holding.debt + plan.loanAmount),
      margin: round2(holding.margin + plan.marginRequired),
    };
    next.debt = round2((next.debt || 0) + plan.loanAmount);
    note = plan.leverage > 1
      ? `买入成交（${plan.leverage}× 杠杆）：${stock.name} ${plan.filledLots} 手，成交均价 ${moneyText(plan.avgPrice)}，含手续费共 ${moneyText(plan.total)}。其中自有保证金 ${moneyText(plan.marginRequired)}，向券商借入 ${moneyText(plan.loanAmount)}；融资欠款按日计息，维持保证金不足时会被强制平仓。`
      : `买入成交：${stock.name} ${plan.filledLots} 手，成交均价 ${moneyText(plan.avgPrice)}，含手续费共 ${moneyText(plan.total)}。`;
    title = '买入成功';
  } else if (plan.action === 'sell') {
    const newShares = holding.shares - fill;
    realizedPnl = plan.realizedPnl;
    next.cash = round2(next.cash + plan.total - plan.debtRepaid);
    next.debt = round2(Math.max(0, (next.debt || 0) - plan.debtRepaid));
    if (newShares === 0) {
      delete next.holdings[stock.code];
    } else {
      next.holdings[stock.code] = {
        shares: newShares,
        todayBought: holding.todayBought,
        avgCost: holding.avgCost,
        debt: round2(holding.debt - plan.debtRepaid),
        margin: round2(holding.margin - plan.marginReleased),
      };
    }
    next.realizedPnl = round2(next.realizedPnl + realizedPnl);
    if (holding.debt > 0) {
      note = `卖出成交：${stock.name} ${plan.filledLots} 手，成交均价 ${moneyText(plan.avgPrice)}，扣手续费后到手 ${moneyText(plan.total)}；先偿还融资欠款 ${moneyText(plan.debtRepaid)}，净到账 ${moneyText(round2(plan.total - plan.debtRepaid))}${newShares === 0 ? '，该仓已结清' : ''}。`;
    } else {
      note = `卖出成交：${stock.name} ${plan.filledLots} 手，成交均价 ${moneyText(plan.avgPrice)}，扣手续费后到账 ${moneyText(plan.total)}。`;
    }
    title = '卖出成功';
  } else if (plan.action === 'short') {
    const newShort = holding.shortShares + fill;
    next.cash = round2(next.cash - plan.total);
    next.holdings[stock.code] = {
      shares: 0,
      todayBought: 0,
      avgCost: 0,
      debt: 0,
      margin: 0,
      shortShares: newShort,
      shortToday: holding.shortToday + fill,
      shortAvgPrice: round4((holding.shortAvgPrice * holding.shortShares + plan.gross) / newShort),
      shortMargin: round2(holding.shortMargin + plan.marginRequired),
      shortOpenFee: round2(holding.shortOpenFee + plan.fee),
    };
    note = `做空成交：${stock.name} ${plan.filledLots} 手，成交均价 ${moneyText(plan.avgPrice)}。你从自有现金冻结 ${moneyText(plan.marginRequired)} 作为保证金（卖出所得也一并作为担保），并支付手续费 ${moneyText(plan.fee)}；合计从可用现金扣除 ${moneyText(plan.total)}。`;
    title = '做空成功';
  } else {
    const newShort = holding.shortShares - fill;
    const openFeePart = round2(holding.shortOpenFee * (fill / holding.shortShares));
    realizedPnl = plan.realizedPnl;
    next.cash = round2(next.cash + plan.collateralReleased - plan.total);
    next.realizedPnl = round2(next.realizedPnl + realizedPnl);
    if (newShort === 0) {
      delete next.holdings[stock.code];
    } else {
      next.holdings[stock.code] = {
        shares: 0,
        todayBought: 0,
        avgCost: 0,
        debt: 0,
        margin: 0,
        shortShares: newShort,
        shortToday: holding.shortToday,
        shortAvgPrice: holding.shortAvgPrice,
        shortMargin: round2(holding.shortMargin - plan.marginReleased),
        shortOpenFee: round2(holding.shortOpenFee - openFeePart),
      };
    }
    const cashDelta = round2(plan.cashAfter - plan.cashBefore);
    note = `买回还券成交：${stock.name} ${plan.filledLots} 手，成交均价 ${moneyText(plan.avgPrice)}，含手续费共 ${moneyText(plan.total)}；释放担保品 ${moneyText(plan.collateralReleased)}，净${cashDelta >= 0 ? '到账' : '支出'} ${moneyText(Math.abs(cashDelta))}，已归还相应借券${newShort === 0 ? '，该空头已全部平仓' : ''}。`;
    title = '买回还券成功';
  }

  // 盘口冲击立即反映到当前价、最高价、最低价、成交量与资金流。
  stock.price = plan.priceAfter;
  stock.high = Math.max(stock.high, plan.priceAfter);
  stock.low = Math.min(stock.low, plan.priceAfter);
  stock.volume += fill;
  stock.playerVolume += fill;
  stock.dayNet += plan.action === 'buy' || plan.action === 'cover' ? fill : -fill;

  next.totalTrades += 1;
  next.monthTrades += 1;
  next.feesPaid = round2(next.feesPaid + plan.fee);
  next.monthFees = round2(next.monthFees + plan.fee);

  // 更新实时指数。
  const mean = average(next.stocks.map((s) => s.price / s.prevClose - 1));
  next.index.value = round2(next.index.prevClose * (1 + mean));
  refreshFundNavLive(next);

  const absImpact = Math.abs(plan.impactPct);
  const verb = plan.action === 'buy' ? '买入' : plan.action === 'sell' ? '卖出' : plan.action === 'short' ? '做空卖出' : '买回还券';
  let impactNote = '';
  if (fill >= 100 && absImpact >= 0.2) {
    impactNote = `你的这笔${verb}让 ${stock.name} 的股价${plan.impactPct >= 0 ? '上涨' : '下跌'}了约 ${absImpact.toFixed(2)}%${plan.partial ? '（已接近涨跌停限制）' : ''}。`;
  } else if (fill >= 100) {
    impactNote = '这笔单子的冲击很小，当前成交量足以吸收它，所以价格几乎没有变化。';
  }

  next.tradeSeq += 1;
  const record = {
    id: `t${next.tradeSeq}`,
    day: next.activeDay,
    code: stock.code,
    name: stock.name,
    action: plan.action,
    requestedLots: plan.requestedLots,
    filledLots: plan.filledLots,
    shares: fill,
    avgPrice: plan.avgPrice,
    priceBefore: plan.priceBefore,
    priceAfter: plan.priceAfter,
    impactPct: round2(plan.impactPct),
    avgSlippagePct: round2(plan.avgSlippagePct),
    gross: plan.gross,
    fee: plan.fee,
    total: plan.total,
    partial: plan.partial,
    realizedPnl,
    leverage: plan.leverage,
    marginRequired: plan.marginRequired,
    loanAmount: plan.loanAmount,
    debtRepaid: plan.debtRepaid,
    collateralReleased: plan.collateralReleased,
    marginReleased: plan.marginReleased,
    note,
    impactNote,
  };
  next.trades.push(record);
  if (next.trades.length > MAX_TRADE_RECORDS) next.trades.splice(0, next.trades.length - MAX_TRADE_RECORDS);

  // 记录成交后资产高水位与回撤。
  const assetsAfter = currentTotalAssets(next);
  if (assetsAfter > next.maxAssets) next.maxAssets = assetsAfter;
  if (assetsAfter > next.monthMaxAssets) next.monthMaxAssets = assetsAfter;
  next.maxDrawdownPct = Math.max(next.maxDrawdownPct, next.maxAssets > 0 ? (next.maxAssets - assetsAfter) / next.maxAssets * 100 : 0);
  next.monthMaxDrawdownPct = Math.max(next.monthMaxDrawdownPct, next.monthMaxAssets > 0 ? (next.monthMaxAssets - assetsAfter) / next.monthMaxAssets * 100 : 0);

  return {
    game: next,
    receipt: {
      ...record,
      title: record.partial ? '部分成交' : title,
      message: record.partial ? `${plan.fillReason}\n${note}` : note,
      impactNote,
      cashAfter: next.cash,
    },
  };
}

// ---------------------------------------------------------------------------
// 收盘：价值、情绪、动量、资金流、噪声共同决定价格
// ---------------------------------------------------------------------------

const DRIVER_DEFS = [
  ['value', '价值回归'],
  ['market', '市场情绪'],
  ['industry', '行业情绪'],
  ['mood', '个股情绪'],
  ['momentum', '趋势动量'],
  ['flow', '资金流延续'],
  ['noise', '零星交易'],
  ['dividend', '除权除息'],
  ['player', '你的交易冲击'],
];

function closeStock(game, stock, day, prehistory) {
  const prevClose = stock.prevClose;
  const rawOpen = stock.open;
  const priceBeforeAI = stock.price;

  // 参考价值（估值锚）：由公司层面的盈利预期类消息与随机经营波动缓慢改写，不是预设的“好公司永远涨”。
  stock.fTrend = clamp(0.975 * stock.fTrend + 0.0008 * gauss(game), -0.01, 0.01);
  stock.fair = Math.max(1, stock.fair * (1 + stock.fTrend + 0.0005 * gauss(game)));

  // 玩家昨天/今天买入留下的资金流压力：会持续几天再慢慢消退。
  const netRatio = stock.floatShares > 0 ? stock.dayNet / stock.floatShares : 0;
  stock.flowPressure = clamp(stock.flowPressure * 0.72 + clamp(netRatio, -0.35, 0.35), -0.35, 0.35);
  // 大额买入/卖出也会影响人气（情绪）。
  stock.stockMood = clamp(stock.stockMood + clamp(netRatio * 2.2, -0.9, 0.9), -2.2, 2.2);

  const mom5 = clamp(stock.retHistory.slice(-5).reduce((a, b) => a + b, 0), -0.25, 0.25);
  // 情绪周期：市场越热，估值约束越容易被暂时忽略；市场转入恐慌后，
  // 除了情绪本身转负，还会出现额外的抛售压力，容易把价格砸到合理价值下方。
  const mania = clamp(game.marketMood / 2, 0, 1);
  const panic = clamp(-game.marketMood / 2, 0, 1);
  const valueSpeed = VALUE_SPEED * (1 - MANIA_VALUE_RELIEF * mania);
  const volFactor = 1 + 0.85 * Math.abs(game.marketMood) + 0.25 * Math.abs(stock.stockMood);
  const r = {
    value: valueSpeed * (stock.fair / prevClose - 1),
    market: stock.beta * MARKET_SENS * game.marketMood - stock.beta * PANIC_SENS * panic,
    industry: INDUSTRY_SENS * game.industryMood[stock.industry],
    mood: MOOD_SENS * stock.stockMood,
    momentum: MOMENTUM_SENS * mom5,
    flow: FLOW_SENS * stock.flowPressure,
    noise: stock.vol * volFactor * gauss(game),
  };
  const rAI = r.value + r.market + r.industry + r.mood + r.momentum + r.flow + r.noise;
  const target = priceBeforeAI * (1 + rAI);
  let closeRaw = round2(clamp(target, stock.limitDown, stock.limitUp));
  closeRaw = clamp(closeRaw, stock.limitDown, stock.limitUp);

  // 日内影线：让 K 线有最高价/最低价，但不改变收盘价。
  let high = Math.max(stock.high, rawOpen, closeRaw);
  let low = Math.min(stock.low, rawOpen, closeRaw);
  const wickUp = round2(closeRaw * (1 + stock.vol * (0.15 + 0.55 * rand(game))));
  const wickDown = round2(closeRaw * (1 - stock.vol * (0.15 + 0.55 * rand(game))));
  high = Math.min(stock.limitUp, Math.max(high, wickUp));
  low = Math.max(stock.limitDown, Math.min(low, wickDown));
  high = Math.max(high, rawOpen, closeRaw);
  low = Math.min(low, rawOpen, closeRaw);
  high = round2(high);
  low = round2(low);

  // 分红：每 60 个交易日收盘后发放一次（第 60、120、180……天），股价除息下调。
  let dps = 0;
  let dividendPaid = 0;
  if (!prehistory) {
    dps = dividendForDay(stock, day);
    if (dps > 0) {
      const held = game.holdings[stock.code] ? game.holdings[stock.code].shares : 0;
      dividendPaid = round2(held * dps);
      if (dividendPaid > 0) {
        game.cash = round2(game.cash + dividendPaid);
        game.dividendsReceived = round2(game.dividendsReceived + dividendPaid);
        game.monthDividends = round2(game.monthDividends + dividendPaid);
      }
      stock.fair = Math.max(1, stock.fair - dps);
    }
  }
  const closeAdj = dps > 0 ? Math.max(0.01, round2(closeRaw - dps)) : closeRaw;
  if (dps > 0) {
    low = Math.min(low, closeAdj);
    high = Math.max(high, closeAdj);
  }

  // 成交量：AI 在自由流通盘里换手，再加玩家的成交。
  const heldShares = game.holdings[stock.code] ? game.holdings[stock.code].shares : 0;
  const freeRatio = clamp(1 - heldShares / stock.floatShares, 0.05, 1);
  const turnover = clamp(
    0.025 + 0.012 * Math.abs(stock.stockMood) + 0.008 * Math.abs(game.industryMood[stock.industry]) + 0.4 * Math.abs(rAI),
    0.015, 0.11,
  );
  const aiLots = Math.max(1, Math.round((stock.floatShares * freeRatio * turnover * (0.65 + 0.7 * rand(game))) / LOT_SIZE));
  const aiVolume = aiLots * LOT_SIZE;
  const playerVolume = prehistory ? 0 : stock.playerVolume;
  const volume = aiVolume + playerVolume;

  const totalReturn = (closeAdj + dps) / prevClose - 1;
  const rawChange = closeAdj / prevClose - 1;
  const limitHit = Math.abs(closeRaw - stock.limitUp) < 0.0001 ? 'up' : Math.abs(closeRaw - stock.limitDown) < 0.0001 ? 'down' : null;

  stock.open = rawOpen;
  stock.high = high;
  stock.low = low;
  stock.close = closeAdj;
  stock.price = closeAdj;
  stock.volume = volume;
  stock.aiVolume = aiVolume;
  stock.playerVolume = playerVolume;
  stock.dividendToday = dps;
  stock.retHistory = [...stock.retHistory, totalReturn].slice(-6);
  stock.bars.push({ day, open: rawOpen, high, low, close: closeAdj, volume });
  if (stock.bars.length > 160) stock.bars.shift();

  if (prehistory) return null;

  // 归因：把今天的涨跌拆成几股力量，和实际涨跌幅对齐（残差并入“零星交易”）。
  const baseFactor = priceBeforeAI / prevClose;
  const contrib = {
    value: baseFactor * r.value * 100,
    market: baseFactor * r.market * 100,
    industry: baseFactor * r.industry * 100,
    mood: baseFactor * r.mood * 100,
    momentum: baseFactor * r.momentum * 100,
    flow: baseFactor * r.flow * 100,
    noise: baseFactor * r.noise * 100,
  };
  const playerPct = (baseFactor - 1) * 100;
  const dividendPct = -(dps / prevClose) * 100;
  const rawPct = rawChange * 100;
  const accounted = playerPct + dividendPct + Object.values(contrib).reduce((a, b) => a + b, 0);
  contrib.noise += rawPct - accounted;
  const pctByKey = { ...contrib, player: playerPct, dividend: dividendPct };
  const drivers = DRIVER_DEFS.map(([key, label]) => ({ key, label, pct: round2(pctByKey[key] || 0) }));

  return {
    code: stock.code,
    name: stock.name,
    prevClose,
    open: rawOpen,
    high,
    low,
    price: closeAdj,
    rawClose: closeRaw,
    changePct: round2(rawChange * 100),
    totalReturnPct: round2(totalReturn * 100),
    volume,
    volumeLots: volume / LOT_SIZE,
    limitUp: stock.limitUp,
    limitDown: stock.limitDown,
    limitHit,
    dividendPerShare: dps,
    dividendPaid,
    drivers,
    playerImpactPct: round2(playerPct),
    valuationGapPct: round2((priceBeforeAI / stock.fair - 1) * 100),
    r,
    reason: '',
  };
}

function buildReason(report, stock, newsForToday, game, state) {
  const { r, playerImpactPct, dividendPerShare, changePct } = report;
  const companyNews = newsForToday.find((n) => (n.type === 'company' || n.type === 'industry') && n.codes.includes(stock.code));
  const marketNews = newsForToday.find((n) => n.type === 'market');
  const parts = [];
  const rising = changePct >= 0;
  const dirWord = rising ? '上涨' : '下跌';

  // 1. 涨跌归因：方向词按各力量的实际贡献描述，不按当天整体涨跌“反推”。
  const dm = Object.fromEntries(report.drivers.map((d) => [d.key, d.pct]));
  const stockDayTrades = (game.trades || []).filter((t) => t.day === report.day && t.code === stock.code && t.kind !== 'fund');
  const lastStockAction = stockDayTrades.length ? stockDayTrades[stockDayTrades.length - 1].action : null;
  const playerWord = dm.player > 0
    ? (lastStockAction === 'cover' ? '你的买回还券' : '你的买入')
    : dm.player < 0
      ? (lastStockAction === 'short' ? '你的做空卖出' : '你的卖出')
      : '你的交易';
  const pushes = [
    ['player', dm.player, playerWord],
    ['value', dm.value, dm.value >= 0 ? '估值向合理价值回归' : '估值偏高，向合理价值回归'],
    ['market', dm.market, dm.market >= 0 ? '市场情绪偏暖' : '市场情绪偏冷'],
    ['industry', dm.industry, dm.industry >= 0 ? '行业情绪回暖' : '行业情绪降温'],
    ['mood', dm.mood, dm.mood >= 0 ? '个股人气升温' : '个股人气降温'],
    ['momentum', dm.momentum, dm.momentum >= 0 ? '近期上涨趋势延续' : '近期下跌趋势延续'],
    ['flow', dm.flow, dm.flow >= 0 ? '前期资金流入延续' : '前期资金流出延续'],
  ];
  pushes.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));

  if (companyNews) {
    const isGood = companyNews.tone === 'good';
    parts.push(`${isGood ? '利好' : '利空'}消息「${companyNews.title}」${isGood ? '提振了' : '打压了'}情绪`);
  } else if (marketNews) {
    const isGood = marketNews.tone === 'good';
    parts.push(`「${marketNews.title}」${isGood ? '带动' : '拖累'}了整体氛围`);
  }

  const top = pushes.filter((p) => Math.abs(p[1]) >= 0.2).slice(0, 2);
  if (top.length) {
    const fmt = (p) => `${p[2]}（${p[1] >= 0 ? '+' : ''}${p[1].toFixed(2)}%）`;
    const gain = top.filter((p) => p[1] >= 0);
    const drag = top.filter((p) => p[1] < 0);
    const segments = [];
    if (gain.length) segments.push(`支撑主要来自${gain.map(fmt).join('、')}`);
    if (drag.length) segments.push(`拖累主要来自${drag.map(fmt).join('、')}`);
    parts.push(segments.join('；'));
  }

  if (dividendPerShare > 0) {
    parts.push(`每股分红 ${dividendPerShare.toFixed(2)} 元，除息让股价下调 ${((dividendPerShare / state.prevClose) * 100).toFixed(2)}%`);
  }

  if (!parts.length) {
    parts.push(`${rising ? '买盘略占上风' : '卖盘略占上风'}，没有特别突出的单一消息`);
  }

  // 补充特殊状态
  if (report.limitHit === 'up') parts.push('收盘封在涨停板，情绪很热');
  if (report.limitHit === 'down') parts.push('收盘封在跌停板，卖压很重');
  if (Math.abs(stock.flowPressure) > 0.05 && Math.abs(r.flow) > 0.005 && playerImpactPct === 0) {
    parts.push('前几天的大额买入/卖出留下的资金流仍在影响价格');
  }
  if (game.marketMood > 1.2 && rising) parts.push('市场情绪火热，追涨资金继续推高价格');
  if (game.marketMood < -0.6 && !rising) parts.push('市场情绪转冷，恐慌抛售放大了跌幅');
  if (state.valuationGapPct > 20) parts.push('但股价已明显高于合理价值，长期有回归压力');
  if (state.valuationGapPct < -20) parts.push('股价已明显低于合理价值，长期有修复动力');

  const suffix = `${stock.name}今日${dirWord} ${Math.abs(changePct).toFixed(2)}%。`;
  return `${suffix}${parts.join('；')}。`;
}

function closeAll(game, day, prehistory) {
  const previousIndex = game.index.prevClose;
  const reports = {};
  const dividends = [];
  for (const stock of game.stocks) {
    const report = closeStock(game, stock, day, prehistory);
    if (!prehistory) reports[stock.code] = report;
  }
  if (prehistory) return { reports: null, dividends: [], funds: [] };
  const meanTR = average(game.stocks.map((s) => (s.close + s.dividendToday) / s.prevClose - 1));
  game.index.value = round2(previousIndex * (1 + meanTR));
  game.index.bars.push({ day, value: game.index.value });
  game.temperature = computeTemperature(game);
  for (const stock of game.stocks) {
    if (game.holdings[stock.code] && stock.dividendToday > 0) {
      dividends.push({
        code: stock.code, name: stock.name, shares: game.holdings[stock.code].shares,
        perShare: stock.dividendToday, amount: round2(game.holdings[stock.code].shares * stock.dividendToday),
      });
    }
  }
  const funds = closeFunds(game, day, false);
  return { reports, dividends, funds };
}

// ---------------------------------------------------------------------------
// 推进一个交易日
// ---------------------------------------------------------------------------

function currentMarketValue(game) {
  let value = 0;
  for (const [code, h] of Object.entries(game.holdings)) {
    const stock = game.stocks.find((s) => s.code === code);
    if (stock && h) value += stock.price * h.shares;
  }
  return value;
}

function currentLongDebt(game) {
  if (isFiniteNumber(game.debt)) return Math.max(0, game.debt);
  let debt = 0;
  for (const h of Object.values(game.holdings)) {
    if (h) debt += h.debt || 0;
  }
  return debt;
}

function currentShortStats(game) {
  let collateral = 0;
  let liability = 0;
  for (const [code, h] of Object.entries(game.holdings)) {
    if (!h || !(h.shortShares > 0)) continue;
    const stock = game.stocks.find((s) => s.code === code);
    if (!stock) continue;
    collateral += (h.shortMargin || 0) * 2;
    liability += h.shortShares * stock.price;
  }
  return { collateral: round2(collateral), liability: round2(liability) };
}

function currentTotalAssets(game) {
  const shorts = currentShortStats(game);
  return round2(game.cash + currentMarketValue(game) + currentFundValue(game) + shorts.collateral - shorts.liability - currentLongDebt(game));
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

// 融资利息：只对还有欠款的仓位收取，按日利率计入欠款；每个仓位的欠款按比例分摊，和总欠款对齐。
function accrueInterest(game) {
  const positions = Object.values(game.holdings).filter((h) => h && h.shares > 0 && (h.debt || 0) > 0);
  const totalDebt = round2(positions.reduce((sum, h) => sum + (h.debt || 0), 0));
  if (!(totalDebt > 0)) return 0;
  const interest = round2(totalDebt * MARGIN_DAILY_RATE);
  if (!(interest > 0)) return 0;
  let remaining = interest;
  positions.forEach((h, i) => {
    const add = i === positions.length - 1 ? remaining : round2(interest * (h.debt / totalDebt));
    h.debt = round2(h.debt + add);
    remaining = round2(remaining - add);
  });
  game.debt = round2(currentLongDebt(game) + interest);
  game.interestAccrued = round2((game.interestAccrued || 0) + interest);
  game.monthInterest = round2((game.monthInterest || 0) + interest);
  return interest;
}

function markAssets(game) {
  const assetsAfter = currentTotalAssets(game);
  if (assetsAfter > game.maxAssets) game.maxAssets = assetsAfter;
  if (assetsAfter > game.monthMaxAssets) game.monthMaxAssets = assetsAfter;
  game.maxDrawdownPct = Math.max(game.maxDrawdownPct, game.maxAssets > 0 ? (game.maxAssets - assetsAfter) / game.maxAssets * 100 : 0);
  game.monthMaxDrawdownPct = Math.max(game.monthMaxDrawdownPct, game.monthMaxAssets > 0 ? (game.monthMaxAssets - assetsAfter) / game.monthMaxAssets * 100 : 0);
}

// 每日收盘后检查维持保证金；不足就按最新收盘价强制平仓。
// 多头融资：权益 = 市值 - 欠款，跌破初始本金的 20% 强平。
// 做空：担保品 = 2 × 自有保证金（现金保证金 + 卖出所得），权益 = 担保品 - 借券市值，跌破自有保证金的 25% 强平。
function processMarginCalls(game, day) {
  const events = [];
  const forced = [];
  for (const [code, h] of Object.entries(game.holdings)) {
    if (!h) continue;
    let stock;
    try { stock = getStock(game, code); } catch { continue; }
    if (h.shares > 0 && (h.debt || 0) > 0) {
      const equity = round2(h.shares * stock.price - h.debt);
      const threshold = round2((h.margin || 0) * LONG_MAINTENANCE_RATIO);
      if (equity <= threshold) forced.push({ code, type: 'long', equity, threshold });
    }
    if ((h.shortShares || 0) > 0) {
      const collateral = round2((h.shortMargin || 0) * 2);
      const liability = round2(h.shortShares * stock.price);
      const equity = round2(collateral - liability);
      const threshold = round2((h.shortMargin || 0) * SHORT_MAINTENANCE_RATIO);
      if (equity <= threshold) forced.push({ code, type: 'short', equity, threshold });
    }
  }

  for (const item of forced) {
    const stock = getStock(game, item.code);
    const h = game.holdings[item.code];
    if (!h) continue;
    if (item.type === 'long') {
      if (!(h.shares > 0)) continue;
      const shares = h.shares;
      const price = stock.price;
      const gross = round2(price * shares);
      const fee = round2(gross * FEE_RATE);
      const total = round2(gross - fee);
      const debtRepaid = round2(h.debt || 0);
      const cashDelta = round2(total - debtRepaid);
      const realizedPnl = round2(total - h.avgCost * shares);
      game.cash = round2(game.cash + cashDelta);
      game.debt = round2(Math.max(0, currentLongDebt(game) - debtRepaid));
      game.realizedPnl = round2((game.realizedPnl || 0) + realizedPnl);
      game.totalTrades += 1;
      game.monthTrades += 1;
      game.feesPaid = round2(game.feesPaid + fee);
      game.monthFees = round2(game.monthFees + fee);
      delete game.holdings[item.code];
      stock.volume += shares;
      stock.playerVolume += 0;
      stock.dayNet -= shares;
      game.tradeSeq += 1;
      const leverage = h.margin > 0 ? round2((shares * price) / h.margin) : null;
      const record = {
        id: `t${game.tradeSeq}`, day, code: stock.code, name: stock.name, action: 'sell', forced: true,
        forcedReason: '维持保证金不足', requestedLots: shares / LOT_SIZE, filledLots: shares / LOT_SIZE, shares,
        avgPrice: price, priceBefore: price, priceAfter: price, impactPct: 0, avgSlippagePct: 0,
        gross, fee, total, partial: false, realizedPnl, leverage,
        marginRequired: round2(h.margin || 0), loanAmount: debtRepaid, debtRepaid,
        collateralReleased: 0, marginReleased: round2(h.margin || 0),
        note: `强制平仓：${stock.name} 的维持保证金不足，券商按最新价 ${moneyText(price)} 卖出 ${Math.floor(shares / LOT_SIZE)} 手，成交额 ${moneyText(gross)}，扣手续费 ${moneyText(fee)} 后偿还融资欠款 ${moneyText(debtRepaid)}，净到账 ${moneyText(cashDelta)}。`,
        impactNote: '强制平仓由券商按最新价执行，不计入你的主动下单冲击。',
      };
      game.trades.push(record);
      if (game.trades.length > MAX_TRADE_RECORDS) game.trades.splice(0, game.trades.length - MAX_TRADE_RECORDS);
      events.push({
        type: 'long', code: stock.code, name: stock.name, shares, price, fee, realizedPnl,
        debtRepaid, cashDelta, leverage, threshold: item.threshold, equity: item.equity, note: record.note,
      });
    } else {
      if (!(h.shortShares > 0)) continue;
      const shares = h.shortShares;
      const price = stock.price;
      const gross = round2(price * shares);
      const fee = round2(gross * FEE_RATE);
      const total = round2(gross + fee);
      const collateralReleased = round2((h.shortMargin || 0) * 2);
      const realizedPnl = round2((h.shortAvgPrice - price) * shares - fee - (h.shortOpenFee || 0));
      const cashDelta = round2(collateralReleased - total);
      game.cash = round2(game.cash + cashDelta);
      game.realizedPnl = round2((game.realizedPnl || 0) + realizedPnl);
      game.totalTrades += 1;
      game.monthTrades += 1;
      game.feesPaid = round2(game.feesPaid + fee);
      game.monthFees = round2(game.monthFees + fee);
      delete game.holdings[item.code];
      stock.volume += shares;
      stock.dayNet += shares;
      game.tradeSeq += 1;
      const record = {
        id: `t${game.tradeSeq}`, day, code: stock.code, name: stock.name, action: 'cover', forced: true,
        forcedReason: '维持保证金不足', requestedLots: shares / LOT_SIZE, filledLots: shares / LOT_SIZE, shares,
        avgPrice: price, priceBefore: price, priceAfter: price, impactPct: 0, avgSlippagePct: 0,
        gross, fee, total, partial: false, realizedPnl, leverage: null,
        marginRequired: 0, loanAmount: 0, debtRepaid: 0, collateralReleased,
        marginReleased: round2(h.shortMargin || 0),
        note: `强制平仓：${stock.name} 的维持保证金不足，券商按最新价 ${moneyText(price)} 买回 ${Math.floor(shares / LOT_SIZE)} 手还券，含手续费共 ${moneyText(total)}；释放担保品 ${moneyText(collateralReleased)}，净到账 ${moneyText(cashDelta)}。`,
        impactNote: '强制平仓由券商按最新价执行，不计入你的主动下单冲击。',
      };
      game.trades.push(record);
      if (game.trades.length > MAX_TRADE_RECORDS) game.trades.splice(0, game.trades.length - MAX_TRADE_RECORDS);
      events.push({
        type: 'short', code: stock.code, name: stock.name, shares, price, fee, realizedPnl,
        cashDelta, threshold: item.threshold, equity: item.equity, note: record.note,
      });
    }
    markAssets(game);
  }
  return events;
}

function buildMonthReport(game, day, month, report) {
  const monthIndexReturn = (game.index.value / game.monthStartIndex - 1) * 100;
  const totalAssets = currentTotalAssets(game);
  const monthReturn = (totalAssets / game.monthStartAssets - 1) * 100;
  const startBar = game.index.bars.find((b) => b.day === (month - 1) * MONTH_DAYS);
  const startDay = (month - 1) * MONTH_DAYS;
  const stockMonthly = game.stocks.map((s) => {
    const start = s.bars.find((b) => b.day === startDay);
    const end = s.bars[s.bars.length - 1];
    let divs = 0;
    for (let d = Math.ceil((startDay + 1) / 60) * 60; d <= day; d += 60) {
      divs = round2(divs + dividendForDay(s, d));
    }
    const base = start ? start.close : s.prevClose;
    return {
      code: s.code, name: s.name, industry: s.industry,
      returnPct: round2(((end.close + divs) / base - 1) * 100),
      price: end.close,
    };
  }).sort((a, b) => b.returnPct - a.returnPct);
  const chapter = CHAPTERS[month - 1] || null;
  const readSet = new Set(game.readCards);
  const unread = chapter ? chapter.cards.filter((c) => !readSet.has(c.id)) : [];
  const rules = getRules(game);
  const fundMonthly = FUND_DEFS.map((def) => {
    const f = game.funds && game.funds[def.code];
    if (!f || !Array.isArray(f.history) || !f.history.length) return null;
    const end = f.history[f.history.length - 1];
    const start = f.history.find((p) => p.day === startDay);
    const base = start ? start.nav : end.nav;
    return {
      code: def.code, name: def.name, shortName: def.shortName, kind: def.kind, industry: def.industry,
      nav: end.nav, returnPct: round2((end.nav / base - 1) * 100),
    };
  }).filter(Boolean);
  return {
    month,
    title: chapter ? chapter.title : '继续观察',
    tagline: chapter ? chapter.tagline : '官方课程已经读完，继续复盘自己的交易',
    day,
    startDay,
    endDay: day,
    totalAssets: round2(totalAssets),
    cash: game.cash,
    fundValue: round2(currentFundValue(game)),
    monthReturnPct: round2(monthReturn),
    indexReturnPct: round2(monthIndexReturn),
    excessReturnPct: round2(monthReturn - monthIndexReturn),
    monthFees: game.monthFees,
    monthDividends: game.monthDividends,
    monthInterest: round2(game.monthInterest || 0),
    interestAccrued: round2(game.interestAccrued || 0),
    monthTrades: game.monthTrades,
    maxDrawdownPct: round2(game.monthMaxDrawdownPct),
    stockMonthly,
    fundMonthly,
    best: stockMonthly[0] || null,
    worst: stockMonthly[stockMonthly.length - 1] || null,
    reviewQuestion: chapter ? chapter.reviewQuestion : '这个月你的收益来自哪里？哪些决定事后看仍然成立？',
    unreadCards: unread.map((c) => ({ id: c.id, title: c.title })),
    chapterComplete: chapter ? unread.length === 0 : true,
    nextMonthTitle: (rules.infinite || day < rules.totalDays)
      ? (month < TOTAL_MONTHS ? MONTH_TITLES[month] : `第 ${month + 1} 月`)
      : null,
  };
}

// 推进一天：返回全新状态（不修改入参），以及当日/月度报告。
export function advanceDay(game) {
  ensurePlaying(game);
  const next = clone(game);
  ensureFunds(next);
  const day = next.activeDay;
  const month = Math.ceil(day / MONTH_DAYS);
  const rules = getRules(next);

  decayMoods(next);
  const news = generateNews(next, day);
  const { reports, dividends, funds: fundReports } = closeAll(next, day, false);

  for (const stock of next.stocks) {
    const report = reports[stock.code];
    const state = { prevClose: report.prevClose, valuationGapPct: report.valuationGapPct };
    report.reason = buildReason(report, stock, news, next, state);
  }

  next.day = day;
  const interestCharged = accrueInterest(next);
  const forcedLiquidations = processMarginCalls(next, day);
  for (const item of forcedLiquidations) {
    const stockReport = reports[item.code];
    if (stockReport) {
      stockReport.volume += item.shares;
      stockReport.volumeLots = round2(stockReport.volume / LOT_SIZE);
      stockReport.forcedLiquidation = true;
    }
  }
  const indexChangePct = round2((next.index.value / next.index.prevClose - 1) * 100);
  let upCount = 0;
  let downCount = 0;
  let flatCount = 0;
  for (const s of next.stocks) {
    if (s.dividendToday > 0) {
      // 用总回报判断涨跌家数，避免除息日全部被算成下跌。
      const tr = reports[s.code].totalReturnPct;
      if (tr > 0.005) upCount += 1; else if (tr < -0.005) downCount += 1; else flatCount += 1;
    } else if (s.close > s.prevClose) upCount += 1; else if (s.close < s.prevClose) downCount += 1; else flatCount += 1;
  }
  const totalAssets = currentTotalAssets(next);
  // 记录收盘时的资产高水位与回撤（不只在成交时记录）。
  if (totalAssets > next.maxAssets) next.maxAssets = totalAssets;
  if (totalAssets > next.monthMaxAssets) next.monthMaxAssets = totalAssets;
  next.maxDrawdownPct = Math.max(next.maxDrawdownPct, next.maxAssets > 0 ? ((next.maxAssets - totalAssets) / next.maxAssets) * 100 : 0);
  next.monthMaxDrawdownPct = Math.max(next.monthMaxDrawdownPct, next.monthMaxAssets > 0 ? ((next.monthMaxAssets - totalAssets) / next.monthMaxAssets) * 100 : 0);
  const topStock = next.stocks.slice().sort((a, b) => Math.abs(reports[b.code].changePct) - Math.abs(reports[a.code].changePct))[0];

  const report = {
    day,
    month,
    monthDay: ((day - 1) % MONTH_DAYS) + 1,
    totalDays: rules.infinite ? null : rules.totalDays,
    index: {
      prevClose: next.index.prevClose,
      value: next.index.value,
      changePct: indexChangePct,
      totalReturnPct: round2((next.index.value / INDEX_BASE - 1) * 100),
    },
    temperature: { value: next.temperature, label: temperatureLabel(next.temperature) },
    upCount,
    downCount,
    flatCount,
    news,
    dividends,
    stocks: reports,
    topMover: topStock ? reports[topStock.code].code : null,
    totalAssets: round2(totalAssets),
    cash: next.cash,
    fundValue: round2(currentFundValue(next)),
    funds: fundReports,
    totalReturnPct: round2((totalAssets / (next.initialCash || INITIAL_CASH) - 1) * 100),
    realizedPnl: next.realizedPnl,
    feesPaid: next.feesPaid,
    dividendsReceived: next.dividendsReceived,
    interestCharged,
    forcedLiquidations,
    isMonthEnd: day % MONTH_DAYS === 0,
    isFinalDay: !rules.infinite && day >= rules.totalDays,
    isInfinite: rules.infinite,
  };

  let monthReport = null;
  if (report.isMonthEnd) {
    monthReport = buildMonthReport(next, day, month, report);
    next.monthReports.push(monthReport);
    next.monthStartAssets = totalAssets;
    next.monthStartIndex = next.index.value;
    next.monthMaxAssets = totalAssets;
    next.monthMaxDrawdownPct = 0;
    next.monthFees = 0;
    next.monthDividends = 0;
    next.monthInterest = 0;
    next.monthTrades = 0;
  }

  next.lastReport = report;

  if (report.isFinalDay) {
    next.status = 'finished';
    next.activeDay = null;
    next.finishedDay = day;
    next.finishedBy = 'completed';
    next.finalSummary = buildFinalSummary(next, { endedBy: 'completed', endedDay: day });
  } else {
    beginDay(next);
  }
  return { game: next, report, monthReport };
}

// 每局结束后给一个简短、具体的复盘点评。
function buildFinalSummary(game, opts = {}) {
  const totalAssets = currentTotalAssets(game);
  const totalReturnPct = (totalAssets / (game.initialCash || INITIAL_CASH) - 1) * 100;
  const indexReturnPct = (game.index.value / INDEX_BASE - 1) * 100;
  const excess = totalReturnPct - indexReturnPct;
  const rules = getRules(game);
  const endedBy = opts.endedBy || game.finishedBy || 'completed';
  const endedDay = opts.endedDay || game.finishedDay || game.day || (rules.infinite ? 1 : rules.totalDays);
  const closingTrades = game.trades.filter((t) => t.realizedPnl !== null && t.realizedPnl !== undefined);
  const winTrades = closingTrades.filter((t) => t.realizedPnl > 0);
  const loseTrades = closingTrades.filter((t) => t.realizedPnl < 0);
  const bestTrade = closingTrades.slice().sort((a, b) => (b.realizedPnl || 0) - (a.realizedPnl || 0))[0] || null;
  const worstTrade = closingTrades.slice().sort((a, b) => (a.realizedPnl || 0) - (b.realizedPnl || 0))[0] || null;
  const forcedLiquidationCount = game.trades.filter((t) => t.forced).length;
  const chapterTitles = CHAPTERS.map((c) => c.title);
  let style = '';
  if (game.totalTrades === 0) style = '这一局你没有下单，所以成绩只是初始现金。空仓能避开下跌，但也会错过上涨和分红；下一局不妨拿一小部分资金试一试。';
  else if (excess > 3) style = '你在这段旅程中明显跑赢了星海指数——记得用复盘问题检查：这是判断力，还是运气？';
  else if (excess > -3) style = '你的成绩和星海指数很接近。对大多数投资者来说，长期跟上市场已经不容易。';
  else style = '这局你暂时落后于星海指数。别急着否定自己，先看看最大回撤和亏损交易，找出可以改进的一两个决定。';
  let lesson = '';
  if (game.totalTrades === 0) lesson = '你一整局没有交易。观察也是一种选择，但只有真正下过单，才会理解手续费和冲击成本。';
  else if (game.maxDrawdownPct > 35) lesson = '你的最大回撤较大，可能是仓位太集中或追在了情绪高点。下一次试着把单只股票的上限控制住。';
  else if (game.totalTrades > 40) lesson = '你交易得很频繁，手续费和冲击成本可能悄悄吃掉了收益。试着减少没有理由的买卖。';
  else if (game.dividendsReceived > 0) lesson = '你吃到过分红：分红是公司把真金白银交给股东，但别忘了当天股价会除息下调。';
  else lesson = '试着在下一局里多看一眼“估值温度”和每天涨跌的原因，而不只是盯着价格曲线。';
  return {
    endedDay,
    endedBy,
    infinite: rules.infinite,
    rules,
    totalDays: rules.infinite ? null : rules.totalDays,
    totalAssets: round2(totalAssets),
    totalReturnPct: round2(totalReturnPct),
    indexReturnPct: round2(indexReturnPct),
    excessReturnPct: round2(excess),
    maxDrawdownPct: round2(game.maxDrawdownPct),
    totalTrades: game.totalTrades,
    feesPaid: game.feesPaid,
    dividendsReceived: game.dividendsReceived,
    realizedPnl: game.realizedPnl,
    interestAccrued: round2(game.interestAccrued || 0),
    forcedLiquidationCount,
    winSellCount: winTrades.length,
    loseSellCount: loseTrades.length,
    closedSellCount: winTrades.length + loseTrades.length,
    bestTrade,
    worstTrade,
    readCardCount: game.readCards.length,
    totalCards: CHAPTERS.reduce((n, c) => n + c.cards.length, 0),
    chapterTitles,
    styleComment: style,
    lesson,
    seed: game.seed,
  };
}

function currentMonthFor(game) {
  const rules = getRules(game);
  let day;
  if (game.status === 'finished') day = game.finishedDay || game.day || rules.totalDays || 1;
  else day = game.activeDay || 1;
  return Math.max(1, Math.ceil(day / MONTH_DAYS));
}

// 主动结束游戏：不推进行情，按当前最新价立即结算并生成成绩单。
export function finishGame(game) {
  ensurePlaying(game);
  const next = clone(game);
  ensureFunds(next);
  const endedDay = next.activeDay;
  next.status = 'finished';
  next.activeDay = null;
  next.finishedDay = endedDay;
  next.finishedBy = 'manual';
  next.finalSummary = buildFinalSummary(next, { endedBy: 'manual', endedDay });
  return { game: next, finalSummary: next.finalSummary };
}

// 只读：标记学习卡片已读（会保存，但不会推进行情）。
export function markCardRead(game, cardId) {
  const found = getCard(game, cardId);
  if (!found) throw new StockGameError('UNKNOWN_CARD', '没有找到这张知识卡。');
  const rules = getRules(game);
  const currentMonth = currentMonthFor(game);
  if (!rules.cardsUnlocked && found.chapter.month > currentMonth) {
    throw new StockGameError('CARD_LOCKED', `这张知识卡属于第 ${found.chapter.month} 个月，当前还没有解锁。完成当月进度后再来读吧。`);
  }
  const next = clone(game);
  if (!next.readCards.includes(cardId)) next.readCards.push(cardId);
  return next;
}

// ---------------------------------------------------------------------------
// 给界面用的只读快照
// ---------------------------------------------------------------------------

export function buildView(game) {
  ensureFunds(game);
  const rules = getRules(game);
  const stocks = game.stocks.map((s) => {
    const h = readHolding(game, s.code);
    const marketValue = round2(h.shares * s.price);
    const costValue = round2(h.shares * h.avgCost);
    const pnl = round2(marketValue - costValue);
    const shortLiability = round2(h.shortShares * s.price);
    const shortCollateral = round2(h.shortMargin * 2);
    const shortEquity = round2(shortCollateral - shortLiability);
    const shortPnl = h.shortShares > 0 ? round2(shortEquity - h.shortMargin) : 0;
    const last = s.bars[s.bars.length - 1];
    return {
      code: s.code,
      name: s.name,
      industry: s.industry,
      industryName: INDUSTRY_NAMES[s.industry],
      trait: s.trait,
      business: s.business,
      dividendNote: s.dividendNote,
      dividends: s.dividends,
      price: s.price,
      prevClose: s.prevClose,
      changePct: round2((s.price / s.prevClose - 1) * 100),
      open: s.open,
      high: s.high,
      low: s.low,
      limitUp: s.limitUp,
      limitDown: s.limitDown,
      volume: s.volume,
      volumeLots: s.volume / LOT_SIZE,
      floatShares: s.floatShares,
      floatLots: s.floatShares / LOT_SIZE,
      totalShares: s.totalShares,
      totalLots: s.totalShares / LOT_SIZE,
      impact: s.impact,
      shares: h.shares,
      availableShares: Math.max(0, h.shares - h.todayBought),
      todayBought: h.todayBought,
      avgCost: round4(h.avgCost),
      marketValue,
      costValue,
      pnl,
      pnlPct: costValue > 0 ? round2((pnl / costValue) * 100) : 0,
      ownershipPct: round2((h.shares / s.floatShares) * 100),
      valuationGapPct: round2((s.price / s.fair - 1) * 100),
      bars: s.bars,
      historyVolume: last ? last.volume : 0,
      fair: s.fair,
      // 融资做多
      debt: round2(h.debt),
      margin: round2(h.margin),
      leverage: h.debt > 0 && h.margin > 0 ? round2((h.shares * s.price) / h.margin) : 1,
      // 融券做空
      shortShares: h.shortShares,
      shortToday: h.shortToday,
      shortSellable: Math.max(0, h.shortShares - h.shortToday),
      shortAvgPrice: round4(h.shortAvgPrice),
      shortMargin: round2(h.shortMargin),
      shortCollateral,
      shortLiability,
      shortEquity,
      shortPnl,
      shortPnlPct: h.shortMargin > 0 ? round2((shortPnl / h.shortMargin) * 100) : 0,
    };
  });

  const funds = FUND_DEFS.map((def) => {
    const f = game.funds[def.code];
    const h = readFundHolding(game, def.code);
    const nav = f.nav;
    const prevNav = f.prevNav;
    const marketValue = round2(h.units * nav);
    const pnl = round2(marketValue - h.costTotal);
    const members = def.kind === 'index'
      ? game.stocks.map((s) => ({ code: s.code, name: s.name, industryName: INDUSTRY_NAMES[s.industry], weight: `${(100 / game.stocks.length).toFixed(1)}%` }))
      : game.stocks.filter((s) => s.industry === def.industry).map((s) => ({ code: s.code, name: s.name, industryName: INDUSTRY_NAMES[s.industry], weight: '等权' }));
    return {
      ...def,
      industryName: def.industry ? INDUSTRY_NAMES[def.industry] : '宽基',
      nav,
      prevNav,
      changePct: round2((nav / prevNav - 1) * 100),
      totalReturnPct: round2((nav / 1 - 1) * 100),
      history: f.history,
      units: h.units,
      todayBought: h.todayBought,
      sellableUnits: round2(Math.max(0, h.units - h.todayBought)),
      avgCost: h.units > 0 ? round4(h.costTotal / h.units) : 0,
      costTotal: h.costTotal,
      marketValue,
      pnl,
      pnlPct: h.costTotal > 0 ? round2((pnl / h.costTotal) * 100) : 0,
      members,
      minUnits: FUND_MIN_UNITS,
    };
  });
  const holdingsValue = round2(stocks.reduce((sum, s) => sum + s.marketValue, 0));
  const fundValue = round2(funds.reduce((sum, f) => sum + f.marketValue, 0));
  const shortCollateral = round2(stocks.reduce((sum, s) => sum + s.shortCollateral, 0));
  const shortLiability = round2(stocks.reduce((sum, s) => sum + s.shortLiability, 0));
  const debt = round2(currentLongDebt(game));
  const totalAssets = round2(game.cash + holdingsValue + fundValue + shortCollateral - shortLiability - debt);
  const totalReturnPct = round2((totalAssets / game.initialCash - 1) * 100);
  const indexReturnPct = round2((game.index.value / INDEX_BASE - 1) * 100);
  const readSet = new Set(game.readCards);
  const isFinished = game.status === 'finished';
  const currentDay = isFinished
    ? (game.finishedDay || game.day || (rules.infinite ? 1 : rules.totalDays) || 1)
    : (game.activeDay || 1);
  const currentMonth = Math.max(1, Math.ceil(currentDay / MONTH_DAYS));
  const totalDays = rules.infinite ? null : rules.totalDays;
  const totalMonths = rules.infinite ? null : Math.ceil(rules.totalDays / MONTH_DAYS);
  const finishedDay = isFinished ? (game.finishedDay || game.day || currentDay) : null;
  const finishedBy = isFinished ? (game.finishedBy || 'completed') : null;
  const curriculum = CHAPTERS.map((c) => {
    const unlocked = rules.cardsUnlocked || c.month <= currentMonth;
    return {
      month: c.month,
      title: c.title,
      tagline: c.tagline,
      intro: c.intro,
      reviewQuestion: c.reviewQuestion,
      unlocked,
      cards: c.cards.map((card) => ({
        ...card,
        unlocked,
        read: readSet.has(card.id),
      })),
    };
  });
  const unreadCount = curriculum.reduce((sum, c) => sum + (c.unlocked ? c.cards.filter((x) => !x.read).length : 0), 0);
  const currentChapter = CHAPTERS[currentMonth - 1] || null;
  return {
    version: game.version,
    seed: game.seed,
    status: game.status,
    rules,
    day: game.day,
    activeDay: game.activeDay,
    currentDay,
    totalDays,
    month: currentMonth,
    monthDay: ((currentDay - 1) % MONTH_DAYS) + 1,
    totalMonths,
    monthTitle: currentChapter ? currentChapter.title : `第 ${currentMonth} 月 · 继续观察`,
    finishedDay,
    finishedBy,
    initialCash: game.initialCash,
    cash: game.cash,
    holdingsValue,
    fundValue,
    shortCollateral,
    shortLiability,
    shortEquity: round2(shortCollateral - shortLiability),
    debt,
    interestAccrued: round2(game.interestAccrued || 0),
    totalAssets,
    totalReturnPct,
    indexReturnPct,
    excessReturnPct: round2(totalReturnPct - indexReturnPct),
    realizedPnl: game.realizedPnl,
    feesPaid: game.feesPaid,
    dividendsReceived: game.dividendsReceived,
    totalTrades: game.totalTrades,
    maxDrawdownPct: round2(game.maxDrawdownPct),
    trading: {
      lotSize: LOT_SIZE,
      feeRatePct: FEE_RATE * 100,
      limitPct: LIMIT_RATE * 100,
      tPlusOne: true,
      majorHolderPct: MAJOR_HOLDER_PCT,
      fundFeeRatePct: FUND_FEE_RATE * 100,
      fundManagementFeeDailyPct: Number((FUND_MGMT_DAILY_FEE * 100).toFixed(3)),
      fundMinUnits: FUND_MIN_UNITS,
      leverageEnabled: rules.leverage,
      shortEnabled: rules.short,
      cardsUnlocked: rules.cardsUnlocked,
      infinite: rules.infinite,
      leverageTiers: [...LEVERAGE_TIERS],
      marginDailyRatePct: round2(MARGIN_DAILY_RATE * 100),
      longMaintenancePct: round2(LONG_MAINTENANCE_RATIO * 100),
      shortMarginPct: 100,
      shortMaintenancePct: round2(SHORT_MAINTENANCE_RATIO * 100),
      minDays: MIN_DAYS,
      maxDays: MAX_DAYS,
      defaultDays: TOTAL_DAYS,
    },
    index: {
      name: '星海综合指数',
      value: game.index.value,
      prevClose: game.index.prevClose,
      changePct: round2((game.index.value / game.index.prevClose - 1) * 100),
      totalReturnPct: indexReturnPct,
      bars: game.index.bars,
    },
    temperature: game.temperature,
    temperatureLabel: temperatureLabel(game.temperature),
    stocks,
    funds,
    trades: game.trades.slice().reverse(),
    lastReport: game.lastReport,
    monthReports: game.monthReports,
    finalSummary: game.finalSummary,
    curriculum,
    readCards: game.readCards,
    unreadCount,
    majorHolders: stocks.filter((s) => s.ownershipPct >= MAJOR_HOLDER_PCT).map((s) => ({ code: s.code, name: s.name, ownershipPct: s.ownershipPct })),
  };
}

export default {
  SAVE_VERSION, TOTAL_DAYS, MONTH_DAYS, TOTAL_MONTHS, INITIAL_CASH, LOT_SIZE, FEE_RATE, FUND_FEE_RATE,
  FUND_MGMT_DAILY_FEE, FUND_MIN_UNITS, LIMIT_RATE,
  MAJOR_HOLDER_PCT, INDEX_BASE, MIN_DAYS, MAX_DAYS, LEVERAGE_TIERS, MARGIN_DAILY_RATE,
  LONG_MAINTENANCE_RATIO, SHORT_MAINTENANCE_RATIO, FUND_DEFS, INDUSTRY_NAMES, STOCK_DEFS,
  StockGameError, normalizeOptions, getRules, newGame, planTrade, trade, planFundTrade, tradeFund,
  advanceDay, finishGame, markCardRead, buildView, getCard, temperatureLabel,
};
