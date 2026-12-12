import {
  PATTERN_KEYS,
  createTechnicalState,
  nextTechnicalCandle,
  validTechnicalState,
} from './technical.js';
import { REPORTS, reportEvents } from './fundamentals.js';
import { createScenario } from './scenarios.js';
import { createCompetition, advanceCompetition, validCompetition } from './competition.js';
export const INITIAL_CASH = 1_000_000;
export const TOTAL_DAYS = 60;
export const MAX_ORDER_SHARES = 10_000_000;
export const STOCKS = [
  {
    id: '2801',
    name: '晶曜半導體',
    sector: '半導體',
    short: '晶',
    price: 186.5,
    color: '#a6c6ff',
    risk: 1.2,
  },
  {
    id: '2802',
    name: '雲端智能',
    sector: 'AI 科技',
    short: '雲',
    price: 128.8,
    color: '#c4b6ff',
    risk: 1.4,
  },
  {
    id: '2803',
    name: '光域精密',
    sector: '半導體',
    short: '光',
    price: 64.2,
    color: '#ffd995',
    risk: 1.1,
  },
  {
    id: '2804',
    name: '森活零售',
    sector: '民生消費',
    short: '森',
    price: 92.6,
    color: '#8bdbc9',
    risk: 0.7,
  },
  {
    id: '2805',
    name: '日常餐飲',
    sector: '民生消費',
    short: '日',
    price: 43.8,
    color: '#f7b7a8',
    risk: 0.8,
  },
  {
    id: '2806',
    name: '遠洋航運',
    sector: '航運',
    short: '遠',
    price: 71.4,
    color: '#9ccafa',
    risk: 1.5,
  },
  {
    id: '2807',
    name: '磐石金控',
    sector: '金融',
    short: '磐',
    price: 28.6,
    color: '#dbce9c',
    risk: 0.6,
  },
  {
    id: '2808',
    name: '新葉生技',
    sector: '生技',
    short: '葉',
    price: 58.3,
    color: '#b7cda0',
    risk: 1.8,
  },
  {
    id: '0050',
    name: '未來 50 ETF',
    sector: 'ETF',
    short: '50',
    price: 156.8,
    color: '#c6c9d0',
    risk: 0.55,
    etf: true,
  },
  {
    id: '0056',
    name: '穩健高息 ETF',
    sector: 'ETF',
    short: '息',
    price: 36.4,
    color: '#d1c2a8',
    risk: 0.4,
    etf: true,
  },
];
export const EVENTS = [
  {
    day: 5,
    id: '2801',
    change: 0.08,
    title: '晶曜新製程通過驗證，接獲長期訂單',
    body: '公司正式公告新製程通過主要客戶認證。新增訂單挹注營收，市場重新評估成長動能。',
    category: '產業快訊',
  },
  {
    day: 9,
    id: '2806',
    change: -0.09,
    title: '主要航線運價回落，遠洋營運承壓',
    body: '最新運價指數下修，供給增加使航商議價空間縮小。短期獲利預期遭到調降。',
    category: '全球市場',
  },
  {
    day: 14,
    id: '2804',
    change: 0.065,
    title: '森活同店銷售成長，展店計畫如期推進',
    body: '網路上流傳的關店消息未獲證實。公司公告同店銷售成長，新據點如期開幕。',
    category: '企業公告',
  },
  {
    day: 22,
    id: '2807',
    change: -0.065,
    title: '磐石增提呆帳準備，短期獲利受影響',
    body: '金控提高風險準備，資本仍充足，但本期獲利低於市場預期。',
    category: '企業公告',
  },
  {
    day: 28,
    id: '2803',
    change: 0.1,
    title: '光域獲新一代光通訊大單',
    body: '資料中心擴建帶動精密零件需求，供應鏈可望受益。實際貢獻仍取決於量產進度。',
    category: '產業快訊',
  },
  {
    day: 35,
    id: '2808',
    change: -0.14,
    title: '新葉臨床試驗延期，研發時程拉長',
    body: '主要試驗需要補充資料，產品上市時程延後。生技研發的高不確定性再次受到關注。',
    category: '企業公告',
  },
  {
    day: 43,
    id: '2802',
    change: -0.1,
    title: 'AI 資本支出放緩，雲端智能下修展望',
    body: '大型客戶調整建置進度。長期需求仍在，短期訂單遞延使股價承壓。',
    category: '科技觀察',
  },
  {
    day: 50,
    id: '0050',
    change: 0.04,
    title: '市場風險偏好回升，大型股資金回流',
    body: '多個產業基本面改善，分散布局的大型股 ETF 受資金青睞。',
    category: '市場觀察',
  },
  {
    day: 56,
    id: '2806',
    change: 0.1,
    title: '航線需求復甦，遠洋調升營運展望',
    body: '旺季訂單改善，先前回落的運價出現反彈。產業循環仍須持續追蹤。',
    category: '全球市場',
  },
];
export const CLUES = {
  source: {
    title: '留在註解裡的備忘錄',
    text: '晶曜的工程團隊最近都在加班，聽說第 5 日會公布新製程認證。也許是好消息。',
    source: '原始碼備忘錄',
    stock: '2801',
    target: 5,
    direction: 1,
  },
  logo: {
    title: '交易所的未接來電',
    text: '航運圈的朋友說，第 9 日的運價報告恐怕不好看。遠洋的風向，可能要變了。',
    source: '隱藏接線員',
    stock: '2806',
    target: 9,
    direction: -1,
  },
  clock: {
    title: '鐘面背後的便條',
    text: '磐石的風控會議開得特別久。第 22 日公告前，留意銀行的風險準備。',
    source: '鐘面暗格',
    stock: '2807',
    target: 22,
    direction: -1,
  },
  konami: {
    title: '老玩家的秘密頻道',
    text: '新葉的研究時程似乎卡住了，第 35 日可能傳出延期。這次要先想好最壞的情況。',
    source: '復古遊戲頻道',
    stock: '2808',
    target: 35,
    direction: -1,
  },
  paid: {
    title: '咖啡廳裡的低語',
    text: '有人很肯定地說：森活會在第 14 日宣布大量關店，股價一定大跌。消息沒有附上任何資料。',
    source: '匿名耳語 · 未經查證',
    stock: '2804',
    target: 14,
    direction: -1,
  },
};
export const FINANCIAL_EVENTS = reportEvents(STOCKS);
const LEGACY_SCENARIO = {
  events: EVENTS,
  reports: REPORTS,
  financialEvents: FINANCIAL_EVENTS,
  clues: CLUES,
};
const SCENARIO_VERSION = 1;
const scenarioCache = new WeakMap();

export function scenarioFor(s) {
  if (s.scenarioView) return s.scenarioView;
  if (s.scenarioVersion !== SCENARIO_VERSION) return LEGACY_SCENARIO;
  if (!scenarioCache.has(s)) {
    scenarioCache.set(
      s,
      createScenario(s.seed, { baseEvents: EVENTS, baseClues: CLUES, stocks: STOCKS }),
    );
  }
  return scenarioCache.get(s);
}

export function publicScenarioFor(s) {
  const { events, reports, financialEvents, clues } = scenarioFor(s);
  return {
    events: events.filter((event) => event.day <= s.day),
    financialEvents: financialEvents.filter(
      (event) => event.day <= s.day && event.day >= (s.financialsFrom ?? s.day + 1),
    ),
    reports: Object.fromEntries(
      Object.entries(reports).map(([id, report]) => [
        id,
        s.day >= report.day ? report : { id, day: report.day, previous: report.previous },
      ]),
    ),
    clues: Object.fromEntries(s.clues.map(({ key }) => [key, clues[key]])),
  };
}
const round = (n) => Math.round(n * 100) / 100;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function random(state) {
  let t = (state.rng += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  state.rng >>>= 0;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function createGame(
  seed = crypto.getRandomValues(new Uint32Array(1))[0],
  { scenario = true, competition = false } = {},
) {
  seed >>>= 0;
  const s = {
    version: 1,
    seed,
    rng: seed,
    day: 0,
    cash: INITIAL_CASH,
    savings: 0,
    deposits: [],
    holdings: {},
    market: {},
    journal: [],
    clues: [],
    watchlist: ['2801', '2802', '0050'],
    equity: [INITIAL_CASH],
    peak: INITIAL_CASH,
    maxDrawdown: 0,
    realized: 0,
    interest: 0,
    fees: 0,
    trades: 0,
    nextId: 1,
    finished: false,
  };
  if (scenario) s.scenarioVersion = SCENARIO_VERSION;
  s.financialsFrom = 1;
  STOCKS.forEach((stock, index) => {
    const rng = () => random(s);
    const kind = PATTERN_KEYS[(index + ((seed >>> 0) % PATTERN_KEYS.length)) % PATTERN_KEYS.length];
    const m = {
      price: stock.price,
      history: [],
      start: stock.price,
      technical: createTechnicalState(rng, stock, stock.price, kind, true, { natural: scenario }),
    };
    for (let day = -29; day <= 0; day++) m.history.push(nextTechnicalCandle(rng, m, stock, { day }));
    const factor = stock.price / m.price;
    m.history.forEach((c) =>
      ['open', 'close', 'high', 'low'].forEach((k) => (c[k] = round(c[k] * factor))),
    );
    m.history.at(-1).close = stock.price;
    m.price = stock.price;
    m.technical.origin += Math.log(factor);
    s.market[stock.id] = m;
  });
  if (competition) {
    s.competition = createCompetition();
    runOpponents(s);
  }
  return s;
}
function runOpponents(s) {
  if (s.competition && !s.finished)
    advanceCompetition(s, { stocks: STOCKS, quote, maxBuy, reports: scenarioFor(s).reports });
}
export function upgradeGame(s) {
  // Preserve existing cash, holdings, history and completed days when upgrading old saves.
  s.financialsFrom ??= s.day + 1;
  STOCKS.forEach((st) => {
    if (!s.market[st.id].technical)
      s.market[st.id].technical = createTechnicalState(
        () => random(s),
        st,
        s.market[st.id].price,
        undefined,
        false,
        { natural: s.scenarioVersion === SCENARIO_VERSION },
      );
  });
  return s;
}
export function totalAssets(s) {
  return round(
    s.cash +
      s.savings +
      s.deposits.reduce((a, d) => a + d.amount, 0) +
      STOCKS.reduce((a, st) => a + (s.holdings[st.id]?.qty || 0) * s.market[st.id].price, 0),
  );
}
export function stockValue(s) {
  return round(STOCKS.reduce((a, st) => a + (s.holdings[st.id]?.qty || 0) * s.market[st.id].price, 0));
}
export function benchmark(s) {
  return (s.market['0050'].price / s.market['0050'].start - 1) * 100;
}
export function changePercent(s, id) {
  const h = s.market[id].history;
  return (h.at(-1).close / h.at(-2).close - 1) * 100;
}
export function quote(s, id, side, qty) {
  if (!STOCKS.some((st) => st.id === id)) throw new Error('請選擇有效的股票。');
  if (!Number.isSafeInteger(qty) || qty <= 0 || qty > MAX_ORDER_SHARES)
    throw new Error('請輸入有效的正整數股數。');
  if (!['buy', 'sell'].includes(side)) throw new Error('交易方向錯誤。');
  const amount = round(s.market[id].price * qty),
    fee = Math.max(20, Math.round(amount * 0.001425));
  const tax =
    side === 'sell' ? Math.round(amount * (STOCKS.find((st) => st.id === id).etf ? 0.001 : 0.003)) : 0;
  return {
    id,
    side,
    qty,
    price: s.market[id].price,
    amount,
    fee,
    tax,
    total: round(side === 'buy' ? amount + fee : amount - fee - tax),
  };
}
export function maxBuy(s, id) {
  let low = 0;
  let high = Math.min(MAX_ORDER_SHARES, Math.floor(s.cash / s.market[id].price));
  while (low < high) {
    const shares = Math.ceil((low + high) / 2);
    if (quote(s, id, 'buy', shares).total <= s.cash) low = shares;
    else high = shares - 1;
  }
  return low;
}
function log(s, type, title, amount, detail = '') {
  s.journal.unshift({ id: s.nextId++, day: s.day, type, title, amount: round(amount), detail });
}
function track(s) {
  const assets = totalAssets(s);
  s.peak = Math.max(s.peak, assets);
  s.maxDrawdown = Math.max(s.maxDrawdown, ((s.peak - assets) / s.peak) * 100);
  s.equity[s.day] = assets;
}
export function trade(s, id, side, qty) {
  if (s.finished) throw new Error('本次挑戰已結束，請開啟新的一局。');
  const q = quote(s, id, side, qty),
    st = STOCKS.find((st) => st.id === id),
    h = s.holdings[id] || { qty: 0, cost: 0 };
  if (side === 'buy') {
    if (q.total > s.cash) throw new Error('可用現金不足，請減少股數或從銀行提領。');
    s.cash = round(s.cash - q.total);
    h.qty += qty;
    h.cost = round(h.cost + q.total);
    s.holdings[id] = h;
  } else {
    if (h.qty < qty) throw new Error('持有股數不足，不能放空。');
    if (q.total < 0 && s.cash + q.total < 0) throw new Error('現金不足以支付最低交易手續費。');
    const basis = (h.cost / h.qty) * qty;
    h.qty -= qty;
    h.cost = round(h.cost - basis);
    s.cash = round(s.cash + q.total);
    s.realized = round(s.realized + q.total - basis);
    if (!h.qty) delete s.holdings[id];
  }
  s.trades++;
  s.fees += q.fee + q.tax;
  log(
    s,
    side,
    `${side === 'buy' ? '買進' : '賣出'} ${st.name}`,
    side === 'buy' ? -q.total : q.total,
    `${qty.toLocaleString('en-US')} 股 × $${q.price.toFixed(2)} · 手續費 $${q.fee}${q.tax ? ` · 證交稅 $${q.tax}` : ''}`,
  );
  track(s);
  return q;
}
function validAmount(amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1_000_000_000)
    throw new Error('請輸入有效的正整數金額。');
}
export function bank(s, action, amount, term = 20) {
  if (s.finished) throw new Error('挑戰已結束。');
  validAmount(amount);
  if (!['save', 'withdraw', 'fixed'].includes(action)) throw new Error('銀行操作無效。');
  if (action === 'withdraw') {
    if (amount > s.savings) throw new Error('活存餘額不足。');
    s.savings = round(s.savings - amount);
    s.cash = round(s.cash + amount);
    log(s, 'bank', '活存提領', amount);
  } else {
    if (amount > s.cash) throw new Error('可用現金不足。');
    if (action === 'fixed') {
      if (![20, 40].includes(term) || s.day + term > TOTAL_DAYS)
        throw new Error('定存必須在挑戰結束前到期，請選擇較短期限。');
      const d = {
        id: s.nextId++,
        amount,
        term,
        maturity: s.day + term,
        rate: term === 20 ? 0.004 : 0.01,
      };
      s.deposits.push(d);
      log(
        s,
        'bank',
        `${term === 20 ? '一' : '二'}個月定存`,
        -amount,
        `第 ${d.maturity} 日到期 · 期滿利息 ${(d.rate * 100).toFixed(1)}%`,
      );
    } else {
      s.savings = round(s.savings + amount);
      log(s, 'bank', '存入活存', -amount);
    }
    s.cash = round(s.cash - amount);
  }
  track(s);
}
export function cancelDeposit(s, id) {
  if (s.finished) throw new Error('挑戰已結束。');
  const i = s.deposits.findIndex((d) => d.id === id);
  if (i < 0) throw new Error('找不到這筆定存。');
  const [d] = s.deposits.splice(i, 1);
  s.cash = round(s.cash + d.amount);
  log(s, 'bank', '定存提前解約', d.amount, '退回本金，利息不計。');
  track(s);
}
export function unlock(s, key) {
  if (!Object.hasOwn(CLUES, key)) throw new Error('這組線索代碼沒有回應。');
  if (s.clues.some((c) => c.key === key)) throw new Error('這條情報已經在你的筆記裡了。');
  if (s.finished) throw new Error('挑戰已結束，下一局再繼續探索。');
  if (key === 'paid') {
    if (s.cash < 3000) throw new Error('可用現金不足 $3,000。');
    s.cash -= 3000;
    log(s, 'intel', '咖啡廳情報費', -3000, '消息不保證正確。');
  }
  const clue = scenarioFor(s).clues[key];
  s.clues.push({ key, foundDay: s.day });
  log(s, 'intel', `發現情報：${clue.title}`, 0, clue.source);
  track(s);
  return clue;
}
export function clueOutcome(s, key) {
  const { clues, events } = scenarioFor(s);
  const clue = clues[key];
  if (!clue || s.day < clue.target) return 'pending';
  const event = events.find((event) => event.id === clue.stock && event.day === clue.target);
  return Math.sign(event?.change || 0) === clue.direction ? 'confirmed' : 'false';
}
export function advanceDay(s, { events, reports } = {}) {
  if (s.finished) throw new Error('本次挑戰已經結算。');
  const scenario = scenarioFor(s);
  events ??= scenario.events;
  reports ??= scenario.financialEvents;
  s.financialsFrom ??= s.day + 1;
  s.day++;
  const releases = reports.filter((report) => report.day === s.day && report.day >= s.financialsFrom);
  const sentiment = (random(s) - 0.5) * 0.0018 + (scenario.market?.bias ?? 0);
  const sectors = Object.fromEntries(
    [...new Set(STOCKS.map((st) => st.sector))].map((sector) => [sector, (random(s) - 0.5) * 0.0012]),
  );
  STOCKS.forEach((st) => {
    const m = s.market[st.id],
      event = events.find((e) => e.day === s.day && e.id === st.id);
    const report = releases.find((e) => e.id === st.id);
    const shock = (event?.change || 0) + (report?.change || 0);
    m.history.push(
      nextTechnicalCandle(() => random(s), m, st, {
        day: s.day,
        event: shock,
        earnings: !!report?.change,
        sentiment: sentiment + sectors[st.sector] + (scenario.market?.sectors?.[st.sector] ?? 0),
      }),
    );
  });
  if (s.day % 20 === 0) {
    const interest = round(s.savings * 0.001);
    s.savings = round(s.savings + interest);
    s.interest = round(s.interest + interest);
    if (interest) log(s, 'interest', '活存月底付息', interest);
  }
  s.deposits = s.deposits.filter((d) => {
    if (d.maturity > s.day) return true;
    const interest = round(d.amount * d.rate);
    s.cash = round(s.cash + d.amount + interest);
    s.interest = round(s.interest + interest);
    log(
      s,
      'interest',
      '定存到期入帳',
      d.amount + interest,
      `本金 $${d.amount.toLocaleString('en-US')} · 利息 $${interest.toLocaleString('en-US')}`,
    );
    return false;
  });
  [...events.filter((e) => e.day === s.day), ...releases].forEach((e) => log(s, 'news', e.title, 0));
  s.finished = s.day === TOTAL_DAYS;
  track(s);
  runOpponents(s);
  return { monthEnd: s.day % 20 === 0, finished: s.finished };
}
export function news(s) {
  const base = [
    {
      day: 0,
      id: '0050',
      category: '交易所公告',
      title: '未來交易所開盤，十檔標的開放模擬交易',
      body: '八家企業與兩檔 ETF 進入本期交易名單。參賽者從 100 萬模擬資金起步，60 個交易日後以現金、存款及持股市值結算。',
    },
    {
      day: 0,
      id: '2801',
      category: '市場觀察',
      title: '科技股波動較大，消費及金融股相對平穩',
      body: '開局可比較各公司的近期 K 線、成交量及上季財報。半導體和 AI 個股波動較大，適合和其他產業並排觀察。',
    },
    {
      day: 0,
      id: '2806',
      category: '財報日程',
      title: '八家公司將分批公布本季財報',
      body: '各家公司開局已有上季財報可查。本季數字將在各自的公告日公布，交易所會同步刊出市場消息。',
    },
  ];
  const fillers = [
    [
      '市場觀察',
      '多空觀望，投資人等待下一份企業公告',
      '市場每天的波動未必有明確原因。先衡量風險，再決定是否追價。',
    ],
    [
      '投資筆記',
      '高報酬伴隨高波動，留意持股集中度',
      '同產業持股可能一起漲跌。現金與存款能降低組合波動，但也可能錯過漲幅。',
    ],
    [
      '交易提醒',
      '頻繁進出之前，把交易成本也算進去',
      '手續費設有最低 20 元，賣出另計證交稅。少量高頻交易可能侵蝕獲利。',
    ],
  ];
  const { events, financialEvents } = scenarioFor(s);
  const published = [
    ...events,
    ...financialEvents.filter((e) => e.day >= (s.financialsFrom ?? s.day + 1)),
  ].filter((e) => e.day <= s.day);
  for (let d = 3; d <= s.day; d += 4) {
    if (published.some((e) => e.day === d)) continue;
    const f = fillers[Math.floor(d / 4) % fillers.length];
    base.push({ day: d, category: f[0], title: f[1], body: f[2], id: '0050' });
  }
  return [...base, ...published].sort((a, b) => b.day - a.day);
}
export function validateSave(value) {
  if (
    !value ||
    value.version !== 1 ||
    !Number.isInteger(value.day) ||
    value.day < 0 ||
    value.day > 60 ||
    !Number.isInteger(value.rng) ||
    value.finished !== (value.day === 60)
  )
    return false;
  if (
    'scenarioView' in value ||
    (value.scenarioVersion !== undefined &&
      (value.scenarioVersion !== SCENARIO_VERSION ||
        !Number.isInteger(value.seed) ||
        value.seed < 0 ||
        value.seed > 0xffffffff))
  )
    return false;
  if (value.competition !== undefined && !validCompetition(value.competition, value.day, value.market))
    return false;
  if (
    value.financialsFrom !== undefined &&
    (!Number.isInteger(value.financialsFrom) ||
      value.financialsFrom < 1 ||
      value.financialsFrom > TOTAL_DAYS + 1)
  )
    return false;
  if (
    !['cash', 'savings', 'peak', 'maxDrawdown', 'realized', 'fees', 'interest'].every((k) =>
      Number.isFinite(value[k]),
    ) ||
    value.cash < 0 ||
    value.savings < 0
  )
    return false;
  if (
    !Array.isArray(value.deposits) ||
    !Array.isArray(value.journal) ||
    !Array.isArray(value.clues) ||
    !Array.isArray(value.equity) ||
    !Array.isArray(value.watchlist) ||
    !value.holdings
  )
    return false;
  if (
    value.clues.some((c) => !Object.hasOwn(CLUES, c.key)) ||
    value.watchlist.some((id) => !STOCKS.some((st) => st.id === id))
  )
    return false;
  if (value.equity.length !== value.day + 1 || value.equity.some((n) => !Number.isFinite(n) || n < 0))
    return false;
  if (
    value.deposits.some(
      (d) =>
        !Number.isFinite(d.amount) ||
        d.amount <= 0 ||
        ![20, 40].includes(d.term) ||
        d.maturity <= value.day ||
        d.maturity > 60 ||
        ![0.004, 0.01].includes(d.rate),
    )
  )
    return false;
  if (
    !Object.entries(value.holdings).every(
      ([id, h]) =>
        STOCKS.some((st) => st.id === id) &&
        Number.isSafeInteger(h.qty) &&
        h.qty > 0 &&
        Number.isFinite(h.cost) &&
        h.cost > 0,
    )
  )
    return false;
  return STOCKS.every((st) => {
    const m = value.market?.[st.id];
    return (
      Number.isFinite(m?.price) &&
      m.price > 0 &&
      m.start === st.price &&
      (!m.technical || validTechnicalState(m.technical)) &&
      Array.isArray(m.history) &&
      m.history.length === 30 + value.day &&
      m.history.every((c) =>
        ['open', 'close', 'high', 'low', 'volume'].every((k) => Number.isFinite(c[k]) && c[k] > 0),
      )
    );
  });
}
