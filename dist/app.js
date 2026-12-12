import { competitionStandings } from './competition.js';
import { ClassroomClient } from './classroom-client.js';
import { renderClassroom, classroomCsv } from './classroom-ui.js';
import { renderReports } from './reports-ui.js';
import {
  STOCKS,
  INITIAL_CASH,
  MAX_ORDER_SHARES,
  createGame,
  upgradeGame,
  scenarioFor,
  totalAssets,
  stockValue,
  benchmark,
  changePercent,
  quote,
  maxBuy,
  trade,
  bank,
  cancelDeposit,
  unlock,
  clueOutcome,
  advanceDay,
  news,
  validateSave,
} from './engine.js';
import { renderPortfolio, renderBank, renderCompetition, renderJournal } from './account-ui.js';
import { $, money, percent, signClass, esc, icon, drawSpark } from './ui.js';
import {
  chartSvg,
  chartLegend,
  bindCandleInspection,
  mountEquityChart,
  disconnectEquityChart,
  resetCharts,
} from './charts.js';
import { DAY_DURATION_MS, createTradingClock } from './clock.js';

document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
const SOLO_SAVES = { regular: 'future-exchange-save-v1', competition: 'future-exchange-competition-v1' };
const SOLO_MODE = 'future-exchange-solo-mode';
let storageAvailable = true,
  invalidSave = false,
  soloMode = 'regular';
const savedGames = {};
for (const [mode, key] of Object.entries(SOLO_SAVES)) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    const data = JSON.parse(raw);
    if (validateSave(data) && Boolean(data.competition) === (mode === 'competition'))
      savedGames[mode] = upgradeGame(data);
    else invalidSave = true;
  } catch {
    storageAvailable = false;
  }
}
try {
  if (savedGames.competition && localStorage.getItem(SOLO_MODE) === 'competition')
    soloMode = 'competition';
} catch {
  /* Optional UI preference. */
}
const restored = Boolean(savedGames[soloMode]);
let state = savedGames[soloMode] ?? createGame();
let view = 'market',
  selected = '2801',
  side = 'buy',
  orderQty = 1000,
  range = 30,
  watchOnly = false,
  sector = 'all',
  query = '',
  toastTimer,
  pendingOrder,
  logoClicks = [],
  clockClicks = [],
  konami = [],
  journalFilter = 'all';
const tradingClock = createTradingClock({ onDay: nextDay, onTick: updateClockUI });
let soloGame = state,
  selectedStudent = '',
  activeClassKey = '';
const classroom = new ClassroomClient({ onUpdate: applyClassroom, onStatus: classroomStatus });
let reportCompany = '2801',
  marketPane = 'quotes',
  introStep = -1;
try {
  if (!restored && !classroom.active && !localStorage.getItem('future-exchange-intro-v1')) introStep = 0;
} catch {
  /* Optional UI preference. */
}
const infoViews = ['news', 'reports', 'intel'];
const mobileMarket = window.matchMedia('(max-width: 760px)');
const viewMeta = {
  market: ['市場總覽', '', '', 'grid'],
  portfolio: ['投資組合', '', '', 'wallet'],
  bank: ['數位銀行', '', '', 'bank'],
  news: ['市場新聞', '', '', 'news'],
  reports: ['公司財報', '', '', 'chart'],
  intel: ['小道消息', '', '', 'spy'],
  journal: ['投資紀錄', '', '', 'journal'],
  competition: ['單人競賽', '', '', 'game'],
  classroom: ['課堂', '', '', 'bank'],
};
function save() {
  if (!classroom.active) {
    soloGame = savedGames[soloMode] = state;
    try {
      localStorage.setItem(SOLO_SAVES[soloMode], JSON.stringify(state));
      localStorage.setItem(SOLO_MODE, soloMode);
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
  }
  updateSaveStatus();
}
function updateSaveStatus() {
  if (classroom.active) {
    $('#save-status').innerHTML =
      `${icon(classroom.connected ? 'shield' : 'info')}${classroom.connected ? '課堂已同步' : '課堂同步中'}`;
    return;
  }
  $('#save-status').innerHTML =
    `${icon(storageAvailable ? 'shield' : 'info')}${storageAvailable ? '進度已自動儲存' : '無法存檔 · 請保留此頁'}`;
}
function notify(message, error = false, action = null) {
  const toast = $('#toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  if (action) {
    const button = document.createElement('button');
    button.className = 'text-button';
    button.dataset.view = action.view;
    button.textContent = action.label;
    toast.append(' ', button);
  }
  toast.className = `toast visible${error ? ' error' : ''}`;
  toastTimer = setTimeout(() => toast.classList.remove('visible'), action ? 8500 : 4500);
}
async function safeAction(fn, action) {
  try {
    if (classroom.active) {
      if (!action) throw new Error('課堂操作需由伺服器確認。');
      await classroom.action({ ...action, expectedDay: state.day });
      notify('操作已完成。');
    } else fn();
    save();
    render();
    return true;
  } catch (e) {
    notify(e.message, true);
    return false;
  }
}
const hostViews = ['market', 'news', 'reports', 'classroom'];
function setView(next) {
  if (!viewMeta[next] || (next === 'competition' && (classroom.active || !state.competition))) return;
  if (classroom.role === 'teacher' && !hostViews.includes(next)) next = 'classroom';
  view = next;
  render();
  if (next === 'classroom' && !classroom.active) classroom.loadRooms();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
function loadSoloGame(mode, { restart = false, destination = 'market' } = {}) {
  if (classroom.active) return;
  if (mode !== soloMode) save();
  soloMode = mode;
  state =
    (restart ? null : savedGames[mode]) ??
    createGame(undefined, { competition: mode === 'competition' });
  pause();
  tradingClock.reset();
  pendingOrder = null;
  resetCharts();
  selected = '2801';
  side = 'buy';
  orderQty = 1000;
  query = '';
  sector = 'all';
  watchOnly = false;
  marketPane = 'quotes';
  logoClicks = [];
  clockClicks = [];
  konami = [];
  $('#modal').close();
  save();
  setView(destination);
}
function renderNav() {
  const entries =
    classroom.role === 'teacher'
      ? ['market', 'news', 'classroom']
      : ['market', 'portfolio', 'news', 'bank'];
  const labels = { market: '市場', portfolio: '持股', news: '消息', bank: '銀行', classroom: '課堂' };
  $('#nav').innerHTML =
    entries
      .map((key) => {
        const active = key === 'news' ? infoViews.includes(view) : view === key;
        return `<button class="nav-button ${active ? 'active' : ''}" data-view="${key}" ${active ? 'aria-current="page"' : ''}>${icon(viewMeta[key][3])}<span>${labels[key]}</span></button>`;
      })
      .join('') +
    `<button class="nav-button ${['journal', 'classroom', 'competition'].includes(view) && !entries.includes(view) ? 'active' : ''}" data-action="more">${icon('grid')}<span>更多</span></button>`;
}
function informationTabs() {
  const tabs = [
    ['news', '公開新聞'],
    ['reports', '公司財報'],
    ['intel', '小道消息'],
  ];
  return `<nav class="information-tabs" aria-label="消息來源">${tabs
    .filter(([id]) => id !== 'intel' || classroom.role !== 'teacher')
    .map(
      ([id, label]) =>
        `<button class="text-button" data-view="${id}" ${view === id ? 'aria-current="page"' : ''}>${label}</button>`,
    )
    .join('')}</nav>`;
}
function renderIntro() {
  const root = $('#intro');
  root.hidden = introStep < 0 || view !== 'market' || classroom.role === 'teacher';
  if (root.hidden) return;
  const steps = [
    ['你有 100 萬模擬資金，挑戰 60 個交易日。', '開始看盤', 'quotes'],
    ['從行情選一檔股票，查看 K 線和相關消息。', '看一檔股票', 'chart'],
    ['輸入股數並試算費用，準備好再推進交易日。', '前往下單', 'trade'],
  ];
  const [copy, label, target] = steps[introStep];
  root.innerHTML = `<p><strong>新手引導 ${introStep + 1}／3</strong> ${copy}</p><div><button class="button secondary" data-intro-target="${target}">${label}</button><button class="text-button" data-action="skip-intro">略過</button></div>`;
}
function setMarketPane(next, focus = false) {
  marketPane = next;
  const layout = $('.market-layout');
  if (!layout) return;
  layout.dataset.pane = next;
  document
    .querySelectorAll('.market-panes button')
    .forEach((button) =>
      button.setAttribute('aria-pressed', String(button.dataset.marketPane === next)),
    );
  if (focus) layout.querySelector(`[data-market-block="${next}"]`)?.focus({ preventScroll: true });
}
function finishIntro() {
  introStep = -1;
  try {
    localStorage.setItem('future-exchange-intro-v1', 'done');
  } catch {
    /* Optional UI preference. */
  }
  renderIntro();
}
function renderStats() {
  const assets = totalAssets(state),
    profit = assets - INITIAL_CASH;
  const deposits = state.savings + state.deposits.reduce((sum, item) => sum + item.amount, 0);
  $('#stats').innerHTML =
    `<article class="asset-lead">
    <div class="asset-balance">
      <span>總資產</span><strong><span class="asset-currency">$</span>${money(assets)}</strong>
      ` +
    `<p>比起始資金 <b class="${signClass(profit)}">${profit > 0 ? '+' : profit < 0 ? '−' : ''}$${money(Math.abs(profit))}（${profit === 0 ? '0.00%' : percent((profit / INITIAL_CASH) * 100)}）</b></p>
    </div>
    ` +
    `<dl>
      <div><dt>現金</dt><dd>$${money(state.cash)}</dd></div>
      <div><dt>持股</dt><dd>$${money(stockValue(state))}</dd></div>
      ` +
    `<div><dt>存款</dt><dd>$${money(deposits)}</dd></div>
    </dl>
  </article>`;
}
function render() {
  disconnectEquityChart(view === 'portfolio');
  const meta = viewMeta[view];
  renderNav();
  renderIntro();
  $('.brand-text small').textContent =
    !classroom.active && state.competition ? '60 天單人競賽' : '60 天投資挑戰';
  $('#breadcrumb').textContent = meta[0];
  $('#page-title').textContent =
    view === 'classroom' && classroom.role === 'teacher' ? '主辦模式' : meta[0];
  const compactHeading = view === 'market';
  $('.page-heading').classList.toggle('is-compact', compactHeading);
  $('#page-title').classList.toggle('sr-only', compactHeading);
  $('.page-heading button').hidden = compactHeading;
  $('#next-button').disabled = state.finished;
  $('#auto-button').disabled = state.finished;
  updateClockUI();
  renderStats();
  $('#stats').hidden = view !== 'portfolio' || classroom.role === 'teacher';
  updateSaveStatus();
  updateClassBanner();
  $('#content').innerHTML =
    (infoViews.includes(view) ? informationTabs() : '') +
    {
      market: renderMarket,
      portfolio: () => renderPortfolio(state),
      bank: () => renderBank(state),
      news: renderNews,
      reports: () => renderReports(state, STOCKS, reportCompany),
      intel: () => '<p class="rumor-note">傳聞可以當線索，等公開消息再查證。</p>' + renderIntel(),
      journal: () => renderJournal(state, journalFilter),
      competition: () => renderCompetition(state),
      classroom: () => renderClassroom(classroom, selectedStudent),
    }[view]();
  if (view === 'market') {
    setMarketPane(marketPane);
    bindCandleInspection(state, selected, range);
    renderTable();
    updateQuote();
  }
  if (view === 'portfolio') mountEquityChart(state);
}
function renderMarket() {
  const st = STOCKS.find((st) => st.id === selected),
    m = state.market[selected],
    c = m.history.at(-1),
    change = changePercent(state, selected);
  return (
    `<div class="market-panes" aria-label="看盤區塊">${[
      ['quotes', '行情'],
      ['chart', '圖表'],
      ['trade', '交易'],
    ]
      .map(
        ([key, label]) =>
          `<button class="button secondary" data-market-pane="${key}" aria-pressed="${marketPane === key}">${label}</button>`,
      )
      .join('')}</div>
    ` +
    `<div class="market-layout" data-pane="${marketPane}">
      <section class="market-quotes" data-market-block="quotes" tabindex="-1">` +
    `<div class="panel-header"><h2>行情列表</h2></div><div class="table-toolbar"><div class="segmented">` +
    `<button data-filter="all" class="${!watchOnly ? 'active' : ''}">全部標的</button><button data-filter="watch" class="watchlist-toggle ${watchOnly ? 'active' : ''}">${icon('star')} 我的關注</button></div>` +
    `<select id="sector-filter" aria-label="產業篩選"><option value="all">所有產業</option>${[...new Set(STOCKS.map((st) => st.sector))].map((s) => `<option value="${s}" ${sector === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` +
    `<div class="search-box">${icon('search')}<input id="stock-search" type="search" placeholder="搜尋名稱 / 代號" aria-label="搜尋股票" value="${esc(query)}"></div></div>` +
    `<div id="stock-table" class="table-container"></div></section>
      <section class="chart-panel" data-market-block="chart" tabindex="-1">` +
    `<div class="panel-header"><div class="stock-identity"><div><h2>${st.name}</h2><p>${st.id} · ${st.sector} · 收盤行情</p></div></div>` +
    `<button class="star ${state.watchlist.includes(st.id) ? 'on' : ''}" data-watch="${st.id}" aria-label="${state.watchlist.includes(st.id) ? '移出' : '加入'}關注清單">${icon('star')}</button></div>` +
    `<div class="chart-top"><div><div class="stock-price-row"><span class="stock-price">${money(m.price, 2)}</span>` +
    `<span class="change-pill ${change >= 0 ? 'positive-bg' : 'negative-bg'}">${change > 0 ? '▲ ' : change < 0 ? '▼ ' : ''}${percent(change)}</span></div>` +
    `<small>收盤價 · TWD</small></div><div class="chart-tools"><div class="segmented" aria-label="圖表期間">${[
      [7, '1 週'],
      [30, '1 月'],
      [90, '全部'],
    ]
      .map(
        ([r, label]) =>
          `<button data-range="${r}" class="${range === r ? 'active' : ''}" aria-pressed="${range === r}">${label}</button>`,
      )
      .join('')}</div></div></div>${chartLegend(state, selected)}` +
    `<div class="chart-wrap" id="market-chart" tabindex="0" role="region" aria-label="K 線查價" aria-describedby="candle-help">
        ${chartSvg(state, selected, range, mobileMarket.matches)}
        ` +
    `<span id="candle-help" class="sr-only">用滑鼠或手指選取，亦可用左右方向鍵查看各交易日。</span><span class="sr-only" aria-live="polite"></span>
        ` +
    `<div class="candle-tooltip" hidden><strong></strong><dl><dt>開盤</dt><dd></dd><dt>最高</dt><dd></dd><dt>最低</dt><dd></dd><dt>收盤</dt><dd></dd></dl></div>
      </div>` +
    `<div class="chart-caption"><span>開盤 <b>${money(c.open, 2)}</b>　最高 <b>${money(c.high, 2)}</b>　最低 <b>${money(c.low, 2)}</b></span>` +
    `<span class="chart-legend"><i></i> 紅漲 · 綠跌</span></div>${renderStockContext(st)}</section>
      ` +
    `<aside class="market-order" data-market-block="trade" tabindex="-1">${renderTrade()}</aside>
    </div>`
  );
}
function renderStockContext(stock) {
  const article = news(state).find(
    (item) => item.id === stock.id && item.day > 0 && (item.change || item.report),
  );
  return (
    `<div class="stock-context">${article ? newsItem(article, false) : '<p>目前沒有這檔標的的最新公告。</p>'}<div class="form-actions">${stock.etf ? '' : `<button class="text-button" data-report="${stock.id}">查看財報</button>`}` +
    `<button class="text-button" data-view="news">市場新聞</button><button class="button secondary mobile-order-link" data-market-pane="trade">${classroom.role === 'teacher' ? '交易資訊' : '前往下單'}</button></div></div>`
  );
}
function renderTable() {
  const matches = STOCKS.filter(
    (st) =>
      (!watchOnly || state.watchlist.includes(st.id)) &&
      (sector === 'all' || st.sector === sector) &&
      `${st.name}${st.id}`.includes(query.trim()),
  );
  $('#stock-table').innerHTML =
    `<table class="market-table"><thead><tr><th aria-label="關注"></th><th>股票名稱 / 代號</th><th class="sector-column">產業</th>` +
    `<th class="right">現價</th><th class="right">漲跌幅</th><th class="right">近七日</th></tr></thead><tbody>${matches
      .map((st) => {
        const c = changePercent(state, st.id),
          m = state.market[st.id];
        return (
          `<tr class="${selected === st.id ? 'selected' : ''}"><td><button class="star ${state.watchlist.includes(st.id) ? 'on' : ''}" data-watch="${st.id}" aria-label="${state.watchlist.includes(st.id) ? '取消關注' : '關注'}${st.name}">${icon('star')}</button></td>` +
          `<td><button class="stock-pick stock-cell" data-select="${st.id}" aria-label="查看${st.name}"><span>` +
          `<strong>${st.name}</strong><small>${st.id} · ${st.sector}</small></span></button></td><td class="sector-column neutral">${st.sector}</td>` +
          `<td class="right">${money(m.price, 2)}</td><td class="right ${signClass(c)}">${c > 0 ? '▲ ' : c < 0 ? '▼ ' : ''}${percent(c)}</td>` +
          `<td class="right">${drawSpark(
            m.history.slice(-7).map((c) => c.close),
            c >= 0,
          )}</td></tr>`
        );
      })
      .join(
        '',
      )}</tbody></table>${!matches.length ? '<div class="table-empty">沒有符合條件的標的，試著調整搜尋或篩選。</div>' : ''}`;
}
function renderTrade() {
  const stock = STOCKS.find((item) => item.id === selected);
  const holding = state.holdings[selected]?.qty || 0;
  const buying = side === 'buy';
  return (
    `<section class="panel trade-panel" id="order-panel">
    <div class="panel-header"><h2>${buying ? '買進' : '賣出'} ${stock.name}</h2></div>
    ` +
    `<div class="trade-body">
      <div class="trade-tabs" aria-label="買賣方向">
        <button data-side="buy" class="buy ${buying ? 'active' : ''}" aria-pressed="${buying}">買進</button>
        ` +
    `<button data-side="sell" class="sell ${buying ? '' : 'active'}" aria-pressed="${!buying}">賣出</button>
      </div>
      ` +
    `<div class="trade-stock"><span>${stock.id}</span><strong>$${money(state.market[selected].price, 2)}</strong></div>
      ` +
    `<label class="input-label" for="quantity">交易股數<span>持有 ${money(holding)} 股</span></label>
      ` +
    `<div class="quantity-control">
        <button class="button secondary" data-quantity-step="-1" aria-label="減少一股">−</button>
        ` +
    `<div class="input-suffix"><input id="quantity" aria-describedby="order-limit order-error" type="number" inputmode="numeric" min="1" step="1" value="${esc(orderQty)}" ${state.finished ? 'disabled' : ''}>` +
    `<span>股</span></div>
        <button class="button secondary" data-quantity-step="1" aria-label="增加一股">+</button>
      </div>
      ` +
    `<p id="order-limit" class="order-limit" role="status" aria-atomic="true"></p>
      <p id="order-error" class="form-error" role="alert"></p>
      ` +
    `<div id="order-estimate"></div>
      <button id="order-submit" class="button ${buying ? 'primary' : 'danger'} trade-submit" data-action="order" ${state.finished ? 'disabled' : ''}>${buying ? '確認買進' : '確認賣出'}</button>
      ` +
    `<p class="trade-note"><span>手續費 0.1425%（最低 $20）</span><span>證交稅（賣出）：股票 0.3% · ETF 0.1%</span></p>
    </div>
  </section>`
  );
}
function updateQuote() {
  const input = $('#quantity');
  if (!input) return;
  const buying = side === 'buy';
  const limit = buying
    ? maxBuy(state, selected)
    : Math.min(MAX_ORDER_SHARES, state.holdings[selected]?.qty || 0);
  input.max = String(limit);
  const entered = input.value === '' ? NaN : Number(input.value);
  if (entered > limit) input.value = String(limit);
  orderQty = input.value;
  const qty = Number(orderQty);
  const limitHint = orderQty !== '' && qty === limit && !state.finished ? '已達最高交易股數' : '';
  const hint = $('#order-limit');
  if (hint.textContent !== limitHint) hint.textContent = limitHint;

  const q = Number.isSafeInteger(qty) && qty > 0 ? quote(state, selected, side, qty) : null;
  let error = !limit
    ? buying
      ? '可用現金不足以買進一股。'
      : '目前沒有可賣出的持股。'
    : !q
      ? '請輸入大於 0 的整數股數。'
      : '';
  if (!buying && q && state.cash + q.total < 0) error = '現金不足以支付最低交易手續費。';
  if (state.finished) error = '挑戰已結算，可以開啟新的一局。';
  if (
    classroom.active &&
    (classroom.role === 'teacher' || !classroom.connected || classroom.room?.status !== 'active')
  ) {
    error =
      classroom.role === 'teacher'
        ? '主辦看盤模式不提供下單。'
        : !classroom.connected
          ? '請等待課堂同步後再下單。'
          : '請等待老師開放交易。';
  }
  const balance = q && !error ? state.cash + (buying ? -q.total : q.total) : null;
  const amount = (value) => (value === null ? '—' : `$${money(value, 2)}`);
  $('#order-estimate').innerHTML =
    `<div class="cost-rows">
    ${quoteRow('可用現金', `$${money(state.cash)}`)}
    ${quoteRow('交易金額', amount(q?.amount ?? null))}
    ${quoteRow(buying ? '手續費（預估）' : '手續費 + 證交稅', q ? `$${money(q.fee + q.tax)}` : '—')}
    </div>` +
    `<div class="order-total"><span>${buying ? '預計支出' : '預計入帳'}</span><strong>${amount(q?.total ?? null)}</strong></div>
    ${quoteRow('交易後現金', amount(balance))}`;
  const errorNode = $('#order-error');
  if (errorNode.textContent !== error) errorNode.textContent = error;
  input.setAttribute('aria-invalid', String(Boolean(error) && !state.finished));
  $('#order-submit').disabled = Boolean(error);
}
function newsItem(n, links = true) {
  return (
    `<article class="news-item"><div class="news-meta"><span>${n.day ? `第 ${n.day} 日` : '準備日'}</span>` +
    `<span>${n.category}</span></div>
    <details><summary>${n.title}</summary><p>${n.body}</p>${links ? `<div class="form-actions">${n.report ? `<button class="text-button guide-link" data-report="${n.id}">查看財報</button>` : ''}${n.id ? `<button class="text-button guide-link" data-select="${n.id}">查看相關標的</button>` : ''}</div>` : ''}</details></article>`
  );
}
function renderNews() {
  const items = news(state);
  const lead = items.find((item) => item.day > 0 && (item.change || item.report)) || items[0];
  return (
    `<div class="news-edition">
    <article class="edition-lead">
      <div class="news-meta"><span>${lead.day ? `第 ${lead.day} 日` : '準備日'}</span>` +
    `<span>${lead.category}</span></div>
      <h2>${lead.title}</h2>
      <p>${lead.body}</p>
      ` +
    `<div class="edition-links">${lead.report ? `<button class="text-button" data-report="${lead.id}">查看財報</button>` : ''}` +
    `<button class="text-button" data-select="${lead.id}">查看相關標的</button></div>
    </article>
    ` +
    `<section class="edition-list" aria-label="其他公開新聞">${items
      .filter((n) => n !== lead)
      .map(
        (n) =>
          `<div class="edition-story">${newsItem(n)}<p class="edition-deck">${n.body.split('。')[0]}。</p></div>`,
      )
      .join('')}</section>
  </div>`
  );
}
function renderIntel() {
  const { clues } = scenarioFor(state);
  return (
    `<div class="stack"><section class="panel rumor-progress"><div class="progress-meta"><span>小道消息</span>` +
    `<span>${state.clues.length} / 5</span></div><div class="progress-track"><span style="width:${(state.clues.length / 5) * 100}%"></span></div></section>` +
    `<div class="wide-layout"><section class="panel"><div class="panel-header"><h2>已取得消息</h2></div>` +
    `<div class="panel-body">${
      state.clues.length
        ? [...state.clues]
            .reverse()
            .map((found) => {
              const c = clues[found.key],
                outcome = clueOutcome(state, found.key);
              return (
                `<article class="clue-card"><div class="clue-top"><span>第 ${found.foundDay} 日取得</span><b class="badge ${outcome}">${outcome === 'pending' ? '待驗證' : outcome === 'confirmed' ? '方向應驗' : '消息落空'}</b></div>` +
                `<h3>${c.title}</h3><p>${c.text}</p><div class="clue-bottom"><span>${c.stock} · 第 ${c.target} 日</span>` +
                `<span>${found.foundDay >= c.target ? '取得時已過事件日' : outcome === 'pending' ? '未經證實' : '可與公開新聞核對'}</span></div></article>`
              );
            })
            .join('')
        : '<div class="empty-state">尚未取得消息。</div>'
    }</div></section>` +
    `<div class="stack"><section class="panel"><div class="panel-header"><h2>消息代碼</h2></div><div class="panel-body">` +
    `<form id="clue-form" class="clue-input"><input id="clue-code" placeholder="輸入代碼" aria-label="線索代碼" autocomplete="off" maxlength="40" required>` +
    `<button class="button primary" ${state.finished ? 'disabled' : ''}>確認</button></form></div></section>` +
    `<section class="panel"><div class="panel-header"><h2>街角咖啡廳</h2><span class="rate-badge">$3,000</span></div>` +
    `<div class="panel-body"><button class="button secondary" data-action="coffee" ${state.finished || state.clues.some((c) => c.key === 'paid') ? 'disabled' : ''}>${state.clues.some((c) => c.key === 'paid') ? '已取得消息' : '購買消息'}</button>` +
    `<p class="muted-copy">匿名耳語，每局一次。</p></div></section></div></div></div>`
  );
}
function updateClockUI() {
  const room = classroom.room,
    day = room?.day ?? state.day;
  const activeMonth = Math.min(3, Math.floor(day / 20) + 1);
  const remaining =
    day === 0
      ? '距離結算還有 60 個交易日'
      : day === 60
        ? '60 個交易日已完成'
        : activeMonth === 3
          ? `距離期末結算還有 ${60 - day} 天`
          : `距離月底結算還有 ${activeMonth * 20 - day} 天`;
  const label = day === 0 ? '準備日' : `第 ${day}／60 天`;
  const headline = classroom.active && !room ? '課堂同步中' : label;
  if ($('#day-label').textContent !== headline) $('#day-label').textContent = headline;
  $('#day-until').textContent = classroom.active && !room ? '' : remaining;
  $('#day-progress').value = day;
  const auto = $('#auto-button'),
    next = $('#next-button'),
    status = $('#day-countdown');
  auto.hidden = next.hidden = classroom.active;
  if (classroom.active) {
    status.textContent =
      !classroom.connected || !room
        ? '課堂同步中'
        : room.status === 'active'
          ? `下一日 ${Math.ceil(classroom.remainingMs / 1000)} 秒`
          : { waiting: '等待老師開盤', paused: '老師已暫停', finished: '已結算' }[room.status] ||
            '同步中';
    return;
  }
  const running = tradingClock.running;
  auto.textContent = running
    ? '暫停'
    : tradingClock.remainingMs < DAY_DURATION_MS
      ? '繼續計時'
      : '自動推進';
  next.textContent = state.finished ? '挑戰已完成' : day === 0 ? '開始第 1 天' : '下一交易日';
  const seconds = Math.ceil(tradingClock.remainingMs / 1000);
  status.textContent = state.finished
    ? '已結算'
    : running
      ? `下一日 ${seconds} 秒`
      : `自動推進暫停 · ${seconds} 秒`;
}
function pause() {
  tradingClock.pause();
}
function nextDay() {
  if (classroom.active) return;
  try {
    const result = advanceDay(state);
    tradingClock.reset();
    save();
    if (result.monthEnd) pause();
    render();
    if (result.finished) showResult();
    else if (result.monthEnd) showMonth();
  } catch (e) {
    pause();
    notify(e.message, true);
    render();
  }
}
function openModal(title, content, actions = '') {
  pause();
  $('#modal-body').innerHTML =
    `<div class="modal-top"><div><h2 id="modal-title">${title}</h2></div><button class="modal-close" data-action="close" aria-label="關閉視窗">${icon('close')}</button></div>${content}${actions ? `<div class="modal-actions">${actions}</div>` : ''}`;
  if (!$('#modal').open) $('#modal').showModal();
}
function showGuide() {
  openModal(
    '遊戲規則與費率',
    `<div class="modal-copy"><p>你有 <strong>$1,000,000</strong> 模擬資金、<strong>60 個交易日</strong>（每 20 日為一個月）。目標是累積資產，也學會辨別消息與承擔風險。</p><ol>` +
      `<li><strong>觀察市場：</strong>點選股票查看 K 線、5／10／20 日均線與成交量。紅漲綠跌。非新聞行情可能呈現趨勢、回檔、雙底／雙頂、頭肩及整理突破，也可能出現假突破；型態不保證後續方向。</li>` +
      `<li><strong>配置資金：</strong>現股以「股」為單位交易，不可放空或借款。也可存入銀行。</li><li><strong>探索情報：</strong>小道消息可能失實，請與公開資訊交叉核對。</li>` +
      `<li><strong>推進時間：</strong>自動推進固定每交易日 45 秒，無速度切換；可隨時暫停或手動前進一日。下單輸入、確認視窗、月底及切至背景時自動暫停，恢復後接續剩餘秒數。</li>` +
      `<li><strong>完成挑戰：</strong>第 60 日按現金、持股市值與存款總和結算，不強制賣出。可查看報酬、費用與最大回落。</li></ol><h3>費率與存款</h3><p>交易手續費 0.1425%，最低 $20。賣出另收股票 0.3%、ETF 0.1% 證交稅。活存每月底付 0.1%；20 日定存期滿 0.4%，40 日定存期滿 1.0%；提前解約僅退本金。以上均為遊戲設定。</p>` +
      `<h3>儲存與操作</h3><p>單人進度儲存於本機；課堂交易由伺服器保存，交易日由老師控制。所有行情與公司皆為虛構，本遊戲不提供真實投資建議。</p></div>`,
    `<button class="button secondary" data-action="${classroom.active ? 'class-show' : 'reset'}">${classroom.active ? '返回課堂' : '開啟新的一局'}</button><button class="button primary" data-action="close">關閉</button>`,
  );
}
function showOrder() {
  try {
    pendingOrder = { ...quote(state, selected, side, Number($('#quantity').value)), day: state.day };
    const q = pendingOrder,
      st = STOCKS.find((st) => st.id === q.id);
    openModal(
      `確認${side === 'buy' ? '買進' : '賣出'}`,
      `<div class="modal-copy">${st.name} <span class="neutral">${st.id}</span><br>第 ${state.day} 日報價 · 送出後立即成交。</div>` +
        `<div class="modal-quote">${quoteRow('交易股數', `${money(q.qty)} 股`)}${quoteRow('成交價格', `$${money(q.price, 2)}`)}${quoteRow('交易金額', `$${money(q.amount, 2)}`)}${quoteRow('手續費', `$${money(q.fee)}`)}${q.tax ? quoteRow('證交稅', `$${money(q.tax)}`) : ''}${quoteRow(side === 'buy' ? '合計支出' : '合計入帳', `$${money(q.total, 2)}`)}</div>` +
        `<div id="modal-error" class="modal-error" role="alert"></div>`,
      '<button class="button secondary" data-action="close">再想一下</button><button class="button primary" data-action="execute">送出交易</button>',
    );
  } catch (e) {
    notify(e.message, true);
  }
}
function quoteRow(label, val) {
  return `<div class="cost-row"><span>${label}</span><strong>${val}</strong></div>`;
}
function showMonth() {
  openModal(
    `第 ${state.day / 20} 月結算`,
    `<div class="modal-copy">本月已結束，利息及到期定存已入帳。可調整配置後繼續。</div><div class="result-grid"><div><span>目前總資產</span>` +
      `<strong>$${money(totalAssets(state))}</strong></div><div><span>累計報酬</span><strong class="${signClass(totalAssets(state) - INITIAL_CASH)}">${percent((totalAssets(state) / INITIAL_CASH - 1) * 100)}</strong></div></div>`,
    '<button class="button secondary" data-action="portfolio">查看投資組合</button><button class="button primary" data-action="close">繼續挑戰</button>',
  );
}
function showResult() {
  const returns = (totalAssets(state) / INITIAL_CASH - 1) * 100;
  const standings = competitionStandings(state, totalAssets);
  const player = standings.find((row) => row.isPlayer);
  const rank = player ? standings.findIndex((row) => row.assets === player.assets) + 1 : null;
  openModal(
    '挑戰結算',
    `<div class="modal-copy">60 個交易日已完成，以下依期末持股市值結算。${rank ? `你的總資產排名第 ${rank} 名，共 4 人。` : ''}</div>` +
      `<div class="result-label">期末總資產</div><div class="result-number">$${money(totalAssets(state))}</div>` +
      `<div class="result-grid"><div><span>挑戰報酬率</span><strong class="${signClass(returns)}">${percent(returns)}</strong></div>` +
      `<div><span>同期未來 50 ETF</span><strong>${percent(benchmark(state))}</strong></div><div><span>最大資產回落</span>` +
      `<strong>${money(state.maxDrawdown, 2)}%</strong></div><div><span>發現的秘密</span><strong>${state.clues.length} / 5</strong></div></div>` +
      `<p class="muted-copy">持股以第 60 日市價計入資產，未扣除尚未發生的賣出費稅。交易共 ${state.trades} 筆，費稅 $${money(state.fees)}，銀行利息 $${money(state.interest, 2)}。</p>`,
    `<button class="button secondary" data-action="portfolio">查看投資組合</button>${rank ? '<button class="button secondary" data-view="competition">查看競賽排名</button>' : ''}<button class="button primary" data-action="export">匯出紀錄</button>`,
  );
}
async function foundClue(key) {
  try {
    let clue;
    if (classroom.active) {
      const payload = await classroom.action({ type: 'clue', key, expectedDay: state.day });
      clue = scenarioFor(payload.game).clues[key];
    } else clue = unlock(state, key);
    save();
    render();
    openModal(
      '已取得消息',
      `<div class="modal-copy"><h3>${clue.title}</h3><p>${clue.text}</p></div>`,
      '<button class="button primary" data-action="intel">查看消息</button>',
    );
  } catch (e) {
    notify(e.message, true);
  }
}
function countSecret(which) {
  const now = Date.now();
  if (which === 'logo') {
    logoClicks = [...logoClicks.filter((t) => now - t < 4500), now];
    if (logoClicks.length >= 5) {
      logoClicks = [];
      foundClue('logo');
    }
  } else {
    clockClicks = [...clockClicks.filter((t) => now - t < 3000), now];
    if (clockClicks.length >= 3) {
      clockClicks = [];
      foundClue('clock');
    }
  }
}
function secretKey(key) {
  const seq = [
    'ArrowUp',
    'ArrowUp',
    'ArrowDown',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ArrowLeft',
    'ArrowRight',
    'b',
    'a',
  ];
  konami.push(key.length === 1 ? key.toLowerCase() : key);
  konami = konami.slice(-seq.length);
  if (konami.join(',') === seq.join(',')) {
    konami = [];
    foundClue('konami');
  }
}
function exportJournal() {
  const header = ['交易日', '類型', '事項', '現金異動', '備註'];
  const rows = state.journal.map((j) => [j.day, j.type, j.title, j.amount, j.detail]);
  const csv =
    '\uFEFF' +
    [header, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' })),
    link = document.createElement('a');
  link.href = url;
  link.download = `未來交易所-第${state.day}日-決策紀錄.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify('決策紀錄已匯出。');
}
async function handleClassroomClick(d) {
  if (Object.hasOwn(d, 'student')) {
    selectedStudent = d.student;
    render();
    return;
  }
  if (d.openRoom) {
    try {
      await classroom.openTeacher(d.openRoom);
    } catch (e) {
      notify(e.message, true);
    }
    return;
  }
  if (d.classCommand) {
    try {
      await classroom.control(d.classCommand);
    } catch (e) {
      notify(e.message, true);
    }
    return;
  }
  if (d.action === 'class-show') {
    $('#modal').close();
    setView('classroom');
    return;
  }
  if (d.action === 'class-leave') {
    classroom.leave();
    activeClassKey = '';
    state = soloGame;
    tradingClock.reset();
    selectedStudent = '';
    view = 'classroom';
    render();
    classroom.loadRooms();
    return;
  }
  if (d.action === 'class-copy') {
    const link = location.origin + '/?room=' + classroom.session.code;
    try {
      await navigator.clipboard.writeText(link);
      notify('加入連結已複製。');
    } catch {
      notify(link);
    }
    return;
  }
  if (d.action === 'class-export') {
    const url = URL.createObjectURL(
      new Blob([classroomCsv(classroom.payload)], { type: 'text/csv;charset=utf-8;' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = classroom.session.code + '-班級紀錄.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
}

async function executePendingOrder() {
  try {
    if (!pendingOrder) return;
    const q = pendingOrder;
    if (classroom.active)
      await classroom.action({
        type: 'trade',
        stock: q.id,
        side: q.side,
        qty: q.qty,
        expectedDay: q.day,
      });
    else trade(state, q.id, q.side, q.qty);
    pendingOrder = null;
    save();
    $('#modal').close();
    render();
    notify(
      `已${q.side === 'buy' ? '買進' : '賣出'} ${money(q.qty)} 股${STOCKS.find((st) => st.id === q.id).name}`,
      false,
      { view: 'portfolio', label: '查看投資組合' },
    );
  } catch (err) {
    $('#modal-error').textContent = err.message;
  }
}

function handleButtonClick(el) {
  const d = el.dataset;
  if (el.id === 'brand') return countSecret('logo');
  if (el.id === 'session-clock') return countSecret('clock');
  if (Object.hasOwn(d, 'student') || d.openRoom || d.classCommand || d.action?.startsWith('class-')) {
    return handleClassroomClick(d);
  }
  if (d.introTarget) {
    if (++introStep >= 3) finishIntro();
    else renderIntro();
    setMarketPane(d.introTarget);
    const target = document.querySelector(`[data-market-block="${d.introTarget}"]`);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (d.marketPane) {
    setMarketPane(d.marketPane, true);
    return;
  }
  if (d.quantityStep) {
    const input = $('#quantity');
    if (input.disabled) return;
    input.value = String(Math.max(1, Math.trunc(Number(input.value) || 0) + Number(d.quantityStep)));
    updateQuote();
    return;
  }
  if (d.view) {
    if (el.closest('#toast')) $('#toast').classList.remove('visible');
    if ($('#modal').open) $('#modal').close();
    return setView(d.view);
  }
  if (d.report) {
    reportCompany = d.report;
    return setView('reports');
  }
  if (d.select) {
    selected = d.select;
    side = 'buy';
    marketPane = 'chart';
    setView('market');
    if (mobileMarket.matches) setMarketPane('chart', true);
    return;
  }
  if (d.watch) {
    const i = state.watchlist.indexOf(d.watch);
    i < 0 ? state.watchlist.push(d.watch) : state.watchlist.splice(i, 1);
    save();
    render();
    return;
  }
  if (d.range) {
    range = Number(d.range);
    render();
    return;
  }
  if (d.side) {
    side = d.side;
    $('.trade-panel').outerHTML = renderTrade();
    updateQuote();
    return;
  }
  if (d.filter) {
    watchOnly = d.filter === 'watch';
    render();
    return;
  }
  if (d.journalFilter) {
    journalFilter = d.journalFilter;
    render();
    return;
  }
  if (d.secretKey) return secretKey(d.secretKey);
  if (d.cancel) {
    const depositId = Number(d.cancel);
    openModal(
      '提前解約定存？',
      '<div class="modal-copy">本金會退回可用現金，這筆定存不會產生利息。</div>',
      `<button class="button secondary" data-action="close">繼續存放</button><button class="button primary" data-action="cancel-deposit" data-deposit="${depositId}">退回本金</button>`,
    );
    return;
  }
  return handleAction(d);
}

async function handleAction(d) {
  switch (d.action) {
    case 'guide':
      showGuide();
      break;
    case 'skip-intro':
      finishIntro();
      break;
    case 'restart-intro':
      $('#modal').close();
      introStep = 0;
      marketPane = 'quotes';
      setView('market');
      break;
    case 'competition-open':
      if (classroom.active) break;
      if (state.competition) {
        $('#modal').close();
        setView('competition');
        break;
      }
      if (savedGames.competition) {
        loadSoloGame('competition', { destination: 'competition' });
        break;
      }
      openModal(
        '單人競賽',
        '<div class="modal-copy">和趨勢交易員、價值投資員、波段交易員比賽。每位參賽者都有 100 萬元，60 個交易日後依總資產排名。一般單人進度會另外保留。</div>',
        '<button class="button secondary" data-action="close">取消</button><button class="button primary" data-action="competition-start">開始競賽</button>',
      );
      break;
    case 'competition-start':
      loadSoloGame('competition', { destination: 'competition' });
      break;
    case 'competition-leave':
      loadSoloGame('regular');
      break;
    case 'more':
      openModal(
        '更多',
        `<div class="more-links"><button class="button secondary" data-view="classroom">課堂</button>${classroom.role === 'teacher' ? '' : '<button class="button secondary" data-view="journal">投資紀錄</button><button class="button secondary" data-action="restart-intro">新手引導</button>'}` +
          `<button class="button secondary" data-action="guide">遊戲指南</button>${classroom.active ? '' : `<button class="button secondary" data-action="competition-open">${state.competition ? '競賽排名' : savedGames.competition ? '繼續單人競賽' : '單人競賽'}</button><button class="button secondary" data-action="reset">${state.competition ? '開啟新一局競賽' : '開啟新的一局'}</button>`}</div>`,
      );
      break;
    case 'close':
      $('#modal').close();
      pendingOrder = null;
      break;
    case 'next':
      pause();
      nextDay();
      break;
    case 'auto':
      if (classroom.active) break;
      if (tradingClock.running) pause();
      else if (!state.finished) tradingClock.start();
      break;
    case 'order':
      showOrder();
      break;
    case 'execute':
      return executePendingOrder();
    case 'cancel-deposit':
      if (
        await safeAction(
          () => {
            cancelDeposit(state, Number(d.deposit));
            notify('定存已解約，本金退回可用現金。');
          },
          { type: 'cancel', depositId: Number(d.deposit) },
        )
      )
        $('#modal').close();
      break;
    case 'portfolio':
      $('#modal').close();
      setView('portfolio');
      break;
    case 'intel':
      $('#modal').close();
      setView('intel');
      break;
    case 'coffee':
      openModal(
        '一杯咖啡，一段耳語',
        `<div class="modal-copy">取得這段消息將從現金扣除 <strong>$3,000</strong>。匿名消息可能有誤，也可能已過時。要留下來聽聽嗎？</div>`,
        '<button class="button secondary" data-action="close">先離開</button><button class="button primary" data-action="buy-coffee">支付 $3,000</button>',
      );
      break;
    case 'buy-coffee':
      $('#modal').close();
      foundClue('paid');
      break;
    case 'logo-hint':
      countSecret('logo');
      break;
    case 'result':
      showResult();
      break;
    case 'export':
      exportJournal();
      break;
    case 'reset':
      if (classroom.active) {
        notify('課堂紀錄由老師管理；可在課堂頁返回單人模式。');
        break;
      }
      openModal(
        '準備迎接新的市場？',
        '<div class="modal-copy">目前這局的進度將被取代，新的一局會重新給你 $1,000,000 與不同的價格波動。你可以先到投資紀錄匯出這次的決策。</div>',
        '<button class="button secondary" data-action="close">保留這一局</button><button class="button primary" data-action="confirm-reset">開始新的一局</button>',
      );
      break;
    case 'confirm-reset':
      if (classroom.active) break;
      loadSoloGame(soloMode, { restart: true });
      notify('已建立新的一局。');
      break;
  }
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button && !button.disabled) return handleButtonClick(button);
});
document.addEventListener('pointerdown', (event) => {
  const chart = $('#market-chart, #equity-chart');
  if (chart && !chart.contains(event.target)) chart.dispatchEvent(new Event('dismiss-chart'));
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'quantity') updateQuote();
  if (e.target.id === 'stock-search') {
    query = e.target.value;
    renderTable();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'sector-filter') {
    sector = e.target.value;
    renderTable();
  }
  if (e.target.id === 'report-company') {
    reportCompany = e.target.value;
    renderWithDrafts();
  }
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (['class-create-form', 'class-join-form'].includes(e.target.id)) {
    if (classroom.busy) return;
    classroom.busy = true;
    try {
      if (e.target.id === 'class-create-form') await classroom.create($('#class-name').value);
      else await classroom.join($('#class-code').value, $('#class-student-name').value);
    } catch (err) {
      notify(err.message, true);
    } finally {
      classroom.busy = false;
      classroomStatus();
    }
    return;
  }
  if (e.target.id === 'savings-form') {
    const op = e.submitter?.value || 'save',
      amount = Number($('#savings-amount').value);
    await safeAction(
      () => {
        bank(state, op, amount);
        notify('操作已完成。');
      },
      { type: 'bank', action: op, amount },
    );
  }
  if (e.target.id === 'fixed-form') {
    const amount = Number($('#fixed-amount').value),
      term = Number($('#fixed-term').value);
    await safeAction(
      () => {
        bank(state, 'fixed', amount, term);
        notify('定存已建立，到期會自動入帳。');
      },
      { type: 'bank', action: 'fixed', amount, term },
    );
  }
  if (e.target.id === 'clue-form') {
    const code = $('#clue-code').value.trim().toUpperCase();
    if (code === 'SOURCE-07') foundClue('source');
    else notify('暗號還差一點。再看看你發現的線索？', true);
  }
});
document.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) || $('#modal').open)
    return;
  secretKey(e.key);
});
document.addEventListener('focusin', (e) => {
  if (e.target.matches('input,select') && tradingClock.running) pause();
});
mobileMarket.addEventListener('change', () => {
  if (view === 'market') renderWithDrafts();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && tradingClock.running) pause();
});
window.addEventListener('pagehide', () => {
  pause();
  save();
});
$('#modal').addEventListener('close', () => {
  pendingOrder = null;
  updateClockUI();
});
save();
render();
classroom.startPolling();
if (classroom.active) {
  view = 'classroom';
  render();
  classroom.refresh();
} else if (
  new URLSearchParams(location.search).has('room') ||
  new URLSearchParams(location.search).has('classroom')
)
  setView('classroom');
if (invalidSave) notify('先前的存檔無法讀取，已建立新的一局。', true);
else if (restored && state.day > 0 && !classroom.active) notify(`已恢復第 ${state.day} 日的投資進度。`);

function updateClassBanner() {
  const banner = $('#classroom-banner');
  banner.hidden = !classroom.active || view === 'classroom';
  if (!banner.hidden)
    banner.innerHTML = `<span>${esc(classroom.room?.name || '課堂')} · ${classroom.role === 'teacher' ? '教師檢視' : esc(classroom.payload?.member?.name || '學生')} · ${classroom.connected ? '由老師控制進度' : '連線中斷，交易暫停'}</span><button class="text-button" data-view="classroom">課堂</button>`;
}
function renderWithDrafts() {
  const focus = document.activeElement?.id,
    values = [...document.querySelectorAll('#content input[id],#content select[id]')].map((el) => [
      el.id,
      el.value,
    ]);
  const expanded = new Set(
    [...document.querySelectorAll('#content details[open]')].map(
      (el) => el.querySelector('summary')?.textContent,
    ),
  );
  render();
  for (const [id, value] of values) {
    const el = document.getElementById(id);
    if (el) el.value = value;
  }
  document.querySelectorAll('#content details').forEach((el) => {
    if (expanded.has(el.querySelector('summary')?.textContent)) el.open = true;
  });
  if (focus && document.getElementById(focus))
    document.getElementById(focus).focus({ preventScroll: true });
  if (view === 'market') updateQuote();
}
function applyClassroom(payload) {
  const key = classroom.session.role + ':' + classroom.session.code + ':' + (classroom.session.id || '');
  const watch = state.watchlist;
  state = payload.game;
  state.watchlist = watch || state.watchlist;
  pause();
  if (activeClassKey !== key) {
    activeClassKey = key;
    view = 'classroom';
    selectedStudent = '';
  }
  if (pendingOrder && pendingOrder.day !== state.day && $('#modal-error'))
    $('#modal-error').textContent = '交易日已更新，請關閉後依新報價重新確認。';
  renderWithDrafts();
}
function classroomStatus(tick = false) {
  updateClockUI();
  if (tick) return;
  updateSaveStatus();
  updateClassBanner();
  if (view === 'classroom') renderWithDrafts();
  else if (view === 'market') updateQuote();
}
