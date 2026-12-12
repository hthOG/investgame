import { scenarioFor } from './engine.js';

const number = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 });
const signed = (n) => `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;

export function renderReports(state, stocks, id) {
  const companies = stocks.filter((stock) => !stock.etf);
  const stock = companies.find((company) => company.id === id) || companies[0];
  const { reports } = scenarioFor(state);
  const report = reports[stock.id];
  const released = state.day >= report.day;
  const historical = report.day < (state.financialsFrom ?? state.day + 1);
  const prices = state.market[stock.id].history;
  const releaseIndex = released && !historical ? prices.findIndex((c) => c.day === report.day) : -1;
  const dayReturn =
    releaseIndex > 0 ? (prices[releaseIndex].close / prices[releaseIndex - 1].close - 1) * 100 : null;
  const rows = [
    [
      '損益表',
      [
        [stock.id === '2807' ? '營業淨收益' : '營業收入', 'revenue'],
        ['直接成本', 'costs'],
        ['毛利', 'gross'],
        ['毛利率', 'margin'],
        ['營業費用', 'expenses'],
        ['營業利益', 'operating'],
        ['業外損益', 'other'],
        ['所得稅', 'tax'],
        ['稅後淨利', 'net'],
        ['每股盈餘（EPS）', 'eps'],
      ],
    ],
    [
      '資產負債表',
      [
        ['總資產', 'assets'],
        ['總負債', 'liabilities'],
        ['股東權益', 'equity'],
        ['現金及約當現金', 'cash'],
      ],
    ],
    [
      '現金流量摘要',
      [
        ['營業活動現金流', 'operatingCash'],
        ['資本支出', 'capex'],
        ['自由現金流', 'freeCash'],
      ],
    ],
  ];
  const format = (key, n) =>
    key === 'eps' ? n.toFixed(2) : key === 'margin' ? `${(n * 100).toFixed(1)}%` : number.format(n);
  const statement = (
    groups,
    label,
  ) => `<div class="panel table-container"><table class="report-table" aria-label="${label}">
    <thead><tr><th scope="col">科目</th><th scope="col" class="right">上季</th><th scope="col" class="right">本季</th></tr></thead>
    ${groups
      .map(
        ([title, metrics]) => `<tbody>
      <tr><th class="report-section" colspan="3" scope="rowgroup">${title}</th></tr>
      ${metrics
        .map(([item, key]) => {
          const highlight = ['operating', 'net', 'eps', 'equity', 'freeCash'].includes(key);
          return `<tr${highlight ? ' class="report-total"' : ''}><th scope="row">${item}</th><td class="right">${format(key, report.previous[key])}</td><td class="right${released ? '' : ' neutral'}">${released ? format(key, report.current[key]) : '—'}</td></tr>`;
        })
        .join('')}
    </tbody>`,
      )
      .join('')}
  </table></div>`;
  const announcement = released ? `第 ${report.day} 日公布` : `預計第 ${report.day} 日公布`;
  const status = released
    ? `<strong>${announcement}</strong><span>${historical ? '既有存檔補列財報，歷史價格保留。' : dayReturn === null ? '' : `公告日收盤漲跌 ${signed(dayReturn)}`}</span>`
    : `<strong>${announcement}</strong><span>本季實際數字於公告後揭露</span>`;
  const calendar = [...companies]
    .sort((a, b) => reports[a.id].day - reports[b.id].day)
    .map((company) => {
      const date = reports[company.id].day;
      return `<li><button class="owned-room" data-report="${company.id}" aria-pressed="${company.id === stock.id}"><span>${company.name}<small>${company.id}</small></span><span>第 ${date} 日 · ${state.day >= date ? '已公布' : '待公布'}</span></button></li>`;
    })
    .join('');
  return `<div class="reports-layout">
    <section class="panel report-overview">
      <div class="report-toolbar">
        <label class="sr-only" for="report-company">公司</label>
        <select id="report-company">${companies.map((company) => `<option value="${company.id}" ${company.id === stock.id ? 'selected' : ''}>${company.id} ${company.name}</option>`).join('')}</select>
        <button class="button secondary" data-select="${stock.id}">查看行情</button>
        <div class="report-status">${status}</div>
      </div>
      <details class="report-schedule"><summary>公布日程</summary><ul class="report-calendar">${calendar}</ul></details>
    </section>
    <p class="report-units">模擬財報 · 金額為新臺幣百萬元，EPS 為元／股</p>
    <div class="report-statements">
      ${statement(rows.slice(0, 1), '損益表')}
      ${statement(rows.slice(1), '資產負債表與現金流量')}
    </div>
  </div>`;
}
