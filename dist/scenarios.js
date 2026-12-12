import { reportEvents, scenarioReports } from './fundamentals.js';

// The scenario stream is separate from the daily candle stream.
function scenarioRandom(seed) {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    let value = (state = (state + 0x6d2b79f5) >>> 0);
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const stories = {
  2801: {
    good: [
      '晶曜新製程通過驗證，接獲長期訂單',
      '公司公告新製程通過客戶認證，新增訂單有助產品出貨，實際貢獻仍取決於交付進度。',
    ],
    bad: [
      '晶曜新製程驗證延後，客戶訂單遞延',
      '公司公告新製程尚待補充驗證，部分客戶調整採購進度，短期出貨面臨壓力。',
    ],
  },
  2802: {
    good: [
      'AI 建置需求回升，雲端智能調升展望',
      '客戶加快資料中心建置，帶動軟體及雲端服務需求，公司上修營運展望。',
    ],
    bad: ['AI 資本支出放緩，雲端智能下修展望', '大型客戶調整建置進度，短期訂單遞延，公司下修營運展望。'],
  },
  2803: {
    good: [
      '光域獲新一代光通訊大單',
      '資料中心擴建帶動精密零件需求，供應鏈可望受益，實際貢獻仍取決於量產進度。',
    ],
    bad: [
      '光域光通訊訂單縮減，擴產進度調整',
      '主要客戶延後設備採購，公司調整光通訊零件生產與擴產計畫。',
    ],
  },
  2804: {
    good: [
      '森活同店銷售成長，展店計畫如期推進',
      '公司公告同店銷售成長，新據點如期開幕，後續仍須留意展店成本。',
    ],
    bad: [
      '森活同店銷售下滑，部分門市將調整',
      '公司公告來客減少，將檢討部分門市營運，後續影響仍須觀察。',
    ],
  },
  2805: {
    good: [
      '日常餐飲來客增加，本季營運改善',
      '公司表示門市來客與餐飲需求增加，原料及人事成本仍值得留意。',
    ],
    bad: ['日常餐飲來客減少，門市營運承壓', '公司表示門市來客減少，固定成本使短期營運受到影響。'],
  },
  2806: {
    good: ['主要航線需求升溫，遠洋營運改善', '最新運價指數走升，航線需求增加，航商營運展望改善。'],
    bad: [
      '主要航線運價回落，遠洋營運承壓',
      '最新運價指數下修，供給增加使航商議價空間縮小，短期營運展望轉弱。',
    ],
  },
  2807: {
    good: [
      '磐石信用風險趨穩，準備提列減少',
      '金控公告信用減損提列減少，資產品質改善，後續仍須觀察景氣與逾放變化。',
    ],
    bad: ['磐石增提呆帳準備，短期獲利受影響', '金控提高風險準備，資本仍充足，但短期獲利受到影響。'],
  },
  2808: {
    good: [
      '新葉試驗進度順利，研發計畫推進',
      '公司公告主要試驗進度符合規劃，後續仍須完成審查及研究程序。',
    ],
    bad: [
      '新葉臨床試驗延期，研發時程拉長',
      '主要試驗需要補充資料，產品上市時程延後，研發支出與不確定性增加。',
    ],
  },
};

const clueText = {
  source: (direction) =>
    direction > 0 ? '晶曜的工程團隊傳出新製程認證進展順利。' : '晶曜的工程團隊傳出新製程驗證可能延後。',
  logo: (direction) =>
    direction > 0 ? '航運圈的朋友說，遠洋近期運價可能走升。' : '航運圈的朋友說，遠洋近期運價可能走低。',
  clock: (direction) =>
    direction > 0 ? '磐石的風控會議傳出信用準備可能減少。' : '磐石的風控會議傳出信用準備可能增加。',
  konami: (direction) =>
    direction > 0 ? '新葉的研究時程似乎取得進展。' : '新葉的研究時程似乎需要延長。',
  paid: (direction) =>
    direction > 0 ? '有人說森活的銷售改善，展店會如期推進。' : '有人說森活的銷售下滑，部分門市將調整。',
};

export function createScenario(seed, { baseEvents, baseClues, stocks }) {
  const random = scenarioRandom(seed >>> 0);
  const profiles = Object.fromEntries(Object.keys(stories).map((id) => [id, random() < 0.5 ? -1 : 1]));
  const startingDays = { 2801: 5, 2802: 43, 2803: 28, 2804: 14, 2805: 4, 2806: 9, 2807: 22, 2808: 35 };
  const categories = {
    2801: '產業快訊',
    2802: '科技觀察',
    2803: '產業快訊',
    2804: '企業公告',
    2805: '企業公告',
    2806: '全球市場',
    2807: '企業公告',
    2808: '企業公告',
  };
  const events = Object.entries(startingDays).map(([id, day]) => {
    const direction = profiles[id];
    const [title, body] = stories[id][direction > 0 ? 'good' : 'bad'];
    const base = baseEvents.find((event) => event.id === id);
    const magnitude = Math.abs(base?.change || 0.055) * (0.88 + random() * 0.24);
    return {
      day: day + Math.floor(random() * 3) - 1,
      id,
      change: direction * magnitude,
      title,
      body,
      category: categories[id],
    };
  });

  // A later shipping update describes a new period, independent of the quarter.
  const shippingDirection = random() < 0.5 ? -1 : 1;
  events.push({
    day: 55 + Math.floor(random() * 3),
    id: '2806',
    change: shippingDirection * (0.075 + random() * 0.03),
    title:
      shippingDirection > 0
        ? profiles['2806'] > 0
          ? '航線需求持續增加，遠洋調升後續展望'
          : '航線需求回升，遠洋調升後續展望'
        : profiles['2806'] < 0
          ? '航線需求持續轉弱，遠洋下修後續展望'
          : '航線需求轉弱，遠洋下修後續展望',
    body:
      shippingDirection > 0
        ? '新一期航線需求改善，公司調升後續展望。運價仍可能隨供需變動。'
        : '新一期航線需求轉弱，公司下修後續展望。運價仍可能隨供需變動。',
    category: '全球市場',
  });
  const marketDirection = random() < 0.5 ? -1 : 1;
  events.push({
    day: 49 + Math.floor(random() * 3),
    id: '0050',
    change: marketDirection * (0.025 + random() * 0.02),
    title: marketDirection > 0 ? '市場風險偏好回升，大型股資金回流' : '市場風險偏好轉弱，大型股資金流出',
    body:
      marketDirection > 0
        ? '投資人增加大型股配置，市場氣氛轉趨樂觀。'
        : '投資人降低大型股配置，市場氣氛轉趨保守。',
    category: '市場觀察',
  });
  events.sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));

  const reportBaseDays = {
    2801: 18,
    2802: 54,
    2803: 38,
    2804: 25,
    2805: 8,
    2806: 12,
    2807: 31,
    2808: 47,
  };
  const usedDays = new Set();
  const days = {};
  for (const [id, baseDay] of Object.entries(reportBaseDays)) {
    const event = events.find((item) => item.id === id);
    const choices = [-1, 0, 1]
      .map((offset) => baseDay + offset)
      .filter((day) => day > event.day && !usedDays.has(day));
    const day = choices[Math.floor(random() * choices.length)];
    usedDays.add(day);
    days[id] = day;
  }
  const reports = scenarioReports(profiles, days, random);
  const financialEvents = reportEvents(stocks, reports);
  const clues = Object.fromEntries(
    Object.entries(baseClues).map(([key, base]) => {
      const event = events.find((item) => item.id === base.stock);
      const direction = Math.sign(event.change) * (random() < (key === 'paid' ? 0.5 : 0.75) ? 1 : -1);
      return [
        key,
        {
          ...base,
          target: event.day,
          direction,
          text: `${clueText[key](direction)} 留意第 ${event.day} 日消息；傳聞仍待查證。`,
        },
      ];
    }),
  );
  const sectors = Object.fromEntries(
    [...new Set(stocks.map((stock) => stock.sector))].map((sector) => [
      sector,
      (random() - 0.5) * 0.001,
    ]),
  );
  return {
    events,
    clues,
    reports,
    financialEvents,
    market: { bias: (random() - 0.5) * 0.001, sectors },
  };
}
