// Fictional quarterly figures, in NT$ millions except EPS (NT$/share).
// Each quarter stores revenue, direct costs, operating expenses, other income,
// tax, assets, liabilities, cash, operating cash flow and capital expenditure.
function quarter(
  shares,
  [revenue, costs, expenses, other, tax, assets, liabilities, cash, operatingCash, capex],
) {
  const gross = revenue - costs;
  const operating = gross - expenses;
  const net = operating + other - tax;
  return {
    revenue,
    costs,
    gross,
    expenses,
    operating,
    other,
    tax,
    net,
    eps: net / shares,
    margin: gross / revenue,
    assets,
    liabilities,
    equity: assets - liabilities,
    cash,
    operatingCash,
    capex,
    freeCash: operatingCash - capex,
  };
}

const scenarios = [
  [
    '2801',
    18,
    100,
    6.3,
    [5100, 3020, 1510, -15, 105, 19400, 8200, 4800, 720, 510],
    [5660, 3150, 1570, -20, 170, 20100, 8350, 4990, 910, 670],
    '認證帶動高毛利產品出貨，營益率改善。部分新增訂單仍待後續交付。',
  ],
  [
    '2802',
    54,
    100,
    1.49,
    [3810, 2390, 1190, -15, 35, 12800, 5600, 2800, 330, 240],
    [3750, 2290, 1240, -20, 40, 13210, 5910, 2690, 250, 300],
    '客戶遞延採購，營收與現金流轉弱。產品組合改善，讓 EPS 略高於原本較低的市場預期。',
  ],
  [
    '2803',
    38,
    100,
    1.22,
    [2110, 1450, 525, -10, 25, 6330, 2810, 1080, 170, 115],
    [2360, 1540, 610, -12, 38, 6740, 3060, 1090, 235, 210],
    '光通訊訂單已有部分交付，本季毛利率提高；擴產也拉高資本支出。',
  ],
  [
    '2804',
    25,
    100,
    1.8,
    [4200, 3060, 1000, -6, 24, 7800, 4300, 1050, 290, 160],
    [4550, 3290, 1080, -7, 33, 8250, 4570, 1030, 305, 260],
    '同店銷售與本季獲利均成長，但開店費用超出市場原先估計，EPS 低於預期。',
  ],
  [
    '2805',
    8,
    80,
    0.76,
    [1820, 1100, 650, -3, 11, 5150, 2740, 780, 155, 100],
    [1890, 1120, 692, -4, 13, 5290, 2820, 805, 166, 108],
    '來客增加，食材採購成本改善。人事費用上升，EPS 約符合預期。',
  ],
  [
    '2806',
    12,
    100,
    0.88,
    [5940, 4420, 1175, -35, 60, 21200, 11800, 4110, 550, 380],
    [5330, 4130, 1120, -35, 15, 21500, 12270, 3860, 215, 430],
    '運價下滑使本季獲利與營業現金流明顯縮水，船隊支出仍高。',
  ],
  [
    '2807',
    31,
    200,
    0.69,
    [2790, 1010, 1490, -12, 52, 86200, 73100, 12800, 340, 60],
    [2820, 1050, 1600, -10, 40, 87800, 74700, 12900, 280, 63],
    '利息與手續費淨收益微增，但增提信用減損推高營業費用。金控收入採淨收益口徑，與一般企業毛利不宜直接比較。',
  ],
  [
    '2808',
    47,
    100,
    -0.72,
    [310, 112, 244, 1, 0, 3900, 1470, 1750, -65, 55],
    [302, 119, 320, 2, 0, 3760, 1480, 1590, -142, 48],
    '臨床延期拉長研發支出，虧損擴大，現金消耗加快。',
  ],
];

export const REPORTS = Object.fromEntries(
  scenarios.map(([id, day, shares, expectedEps, previous, current, note]) => {
    previous = quarter(shares, previous);
    current = quarter(shares, current);
    // Use the absolute forecast as the denominator so a wider loss is a miss.
    const surprise = (current.eps - expectedEps) / Math.max(Math.abs(expectedEps), 0.25);
    const change = Math.abs(surprise) < 0.05 ? 0 : Math.max(-0.085, Math.min(0.085, surprise * 0.35));
    const result = change > 0 ? '優於預期' : change < 0 ? '低於預期' : '大致符合預期';
    return [id, { id, day, previous, current, expectedEps, surprise, change, result, note }];
  }),
);

export function reportEvents(stocks, reports = REPORTS) {
  return stocks
    .filter((stock) => reports[stock.id])
    .map((stock) => {
      const report = reports[stock.id];
      return {
        id: stock.id,
        day: report.day,
        change: report.change,
        category: '財報公告',
        report: true,
        title: `${stock.name}公布本季財報，EPS ${report.current.eps.toFixed(2)} 元`,
        body: `上季 EPS 為 ${report.previous.eps.toFixed(2)} 元。公告後的市場解讀顯示，本季 EPS ${report.result}（公告前模擬法人共識 ${report.expectedEps.toFixed(2)} 元）。${report.note}`,
      };
    });
}

const operatingNotes = {
  2801: [
    '認證後出貨增加。長期訂單仍須依交付進度認列。',
    '認證時程延後，部分出貨遞延。仍需等客戶確認新的交期。',
  ],
  2802: ['資料中心需求加快，雲端服務營運改善。', '客戶延後建置，軟體及雲端服務收入受影響。'],
  2803: ['光通訊訂單開始交付，後續仍要觀察擴產進度。', '主要客戶縮減光通訊採購，產能利用率承壓。'],
  2804: ['來客增加帶動同店銷售，仍須追蹤新店的營運表現。', '同店銷售轉弱，公司正檢討低效益門市。'],
  2805: ['門市來客增加，帶動餐飲收入與營業利益。', '門市來客減少，固定成本放大了營收下滑的影響。'],
  2806: ['運價回升帶動航線收入，仍須留意燃料與營運成本。', '運價走低壓縮航線收入，船隊支出仍待觀察。'],
  2807: [
    '信用減損準備提列減少，營業利益改善。金控收入採淨收益口徑。',
    '信用減損準備提列增加，營業利益下滑。金控收入採淨收益口徑。',
  ],
  2808: [
    '試驗按計畫推進，營業利益較上季改善。後續仍須完成審查。',
    '試驗延期拉長支出期程，營業利益與營業現金流轉弱。',
  ],
};

// Generate each statement from its previous quarter so its arithmetic remains
// consistent even when the business environment changes between games.
export function scenarioReports(profiles, days, random) {
  const round = (value) => Math.round(value);
  return Object.fromEntries(
    scenarios.map(([id, , shares, , previous]) => {
      const direction = profiles[id];
      const scale = 0.92 + random() * 0.16;
      const last = quarter(
        shares,
        previous.map((value) => round(value * scale)),
      );
      const growth = direction * (0.04 + random() * 0.065);
      const revenue = round(last.revenue * (1 + growth));
      const costs = round(last.costs * (1 + growth * 0.65));
      const expenses = round(last.expenses * (1 - direction * (0.005 + random() * 0.02)));
      const other = round(last.other * (1 + (random() - 0.5) * 0.2));
      const tax = Math.max(0, round((revenue - costs - expenses + other) * 0.18));
      const assets = round(last.assets * (1 + direction * (0.005 + random() * 0.02)));
      const liabilities = Math.min(
        assets - 1,
        round(last.liabilities * (1 - direction * (0.002 + random() * 0.008))),
      );
      const cash = Math.min(
        assets,
        Math.max(0, round(last.cash * (1 + direction * (0.015 + random() * 0.04)))),
      );
      const operatingCash = round(
        last.operatingCash +
          direction * Math.max(20, Math.abs(last.operatingCash) * (0.1 + random() * 0.2)),
      );
      const capex = Math.max(0, round(last.capex * (0.9 + random() * 0.2)));
      const current = quarter(shares, [
        revenue,
        costs,
        expenses,
        other,
        tax,
        assets,
        liabilities,
        cash,
        operatingCash,
        capex,
      ]);
      // Analysts can be overly optimistic or pessimistic irrespective of whether
      // the underlying business improved. The pre-release consensus stays private.
      const forecast = random(),
        size = random();
      const surpriseRate =
        forecast < 0.4 ? 0.09 + size * 0.13 : forecast < 0.8 ? -0.09 - size * 0.13 : (size - 0.5) * 0.04;
      const expectedEps =
        Math.round((current.eps - Math.max(Math.abs(current.eps), 0.3) * surpriseRate) * 100) / 100;
      const surprise = (current.eps - expectedEps) / Math.max(Math.abs(expectedEps), 0.25);
      const change = Math.abs(surprise) < 0.05 ? 0 : Math.max(-0.085, Math.min(0.085, surprise * 0.35));
      const result = change > 0 ? '優於預期' : change < 0 ? '低於預期' : '大致符合預期';
      const note = operatingNotes[id][direction > 0 ? 0 : 1];
      return [
        id,
        { id, day: days[id], previous: last, current, expectedEps, surprise, change, result, note },
      ];
    }),
  );
}
