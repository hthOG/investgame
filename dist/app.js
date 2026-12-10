import { ClassroomClient } from './classroom-client.js';
import { renderClassroom, classroomCsv } from './classroom-ui.js';
import { renderReports } from './reports-ui.js';
import { STOCKS, INITIAL_CASH, TOTAL_DAYS, MAX_ORDER_SHARES, createGame, upgradeGame, scenarioFor, totalAssets, stockValue, benchmark, changePercent, quote, maxBuy, trade, bank, cancelDeposit, unlock, clueOutcome, advanceDay, news, validateSave } from './engine.js';
import { competitionStandings } from './competition.js';
import { movingAverage } from './technical.js';
import { DAY_DURATION_MS, createTradingClock } from './clock.js';

const $ = s => document.querySelector(s);
const money = (n, digits = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const percent = n => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
const signClass = n => n > 0 ? 'up' : n < 0 ? 'down' : 'neutral';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iconPaths = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
  wallet: '<path d="M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h15v11H6a3 3 0 0 1-3-3V6"/><path d="M21 12h-5v5h5"/><path d="M17 14.5h.1"/>',
  bank: '<path d="m3 8 9-5 9 5H3Zm0 13h18M5 10v8m7-8v8m7-8v8"/>',
  news: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M7 8h10M7 12h4m3 0h3M7 16h4m3 0h3"/>',
  spy: '<path d="M3 10h18M6 10l2-6h8l2 6M4 15h6v4H4zm10 0h6v4h-6M10 16h4"/>',
  journal: '<path d="M6 3h14v18H6a3 3 0 0 1 0-6h14M6 3a3 3 0 0 0-3 3v12M9 7h7m-7 4h5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 8.5a2.5 2.5 0 0 1 5 .5c0 2-2.5 2-2.5 4m0 3h.01"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.3 6a8 8 0 0 1 13.3 4M4.4 14A8 8 0 0 0 17.7 18"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  chart: '<path d="M3 3v18h18M6 15l4-5 4 2 6-7"/>',
  coins: '<ellipse cx="9" cy="6" rx="6" ry="3"/><path d="M3 6v5c0 1.7 2.7 3 6 3 1 0 2-.1 3-.4M3 11v5c0 1.7 2.7 3 6 3 1 0 2-.1 3-.4"/><ellipse cx="17" cy="12" rx="4" ry="2"/><path d="M13 12v7c0 1.1 1.8 2 4 2s4-.9 4-2v-7m-8 4c0 1.1 1.8 2 4 2s4-.9 4-2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
  play: '<path d="m8 5 11 7-11 7V5Z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/>',
  key: '<circle cx="8" cy="8" r="5"/><path d="m12 12 9 9m-5-5 3-3m-6 0 3-3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  game: '<path d="M7 7h10c3 0 6 12 3 13-2 1-5-4-6-4h-4c-1 0-4 5-6 4-3-1 0-13 3-13Z"/><path d="M7 10v5m-2-2.5h4m7-1h.01m2 2h.01"/>',
  coffee: '<path d="M4 8h13v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm13 1h2a3 3 0 0 1 0 6h-2M7 3v2m4-2v2m4-2v2"/>',
  check: '<path d="m5 12 4 4L19 6"/>', download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
};
const icon = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.chart}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
const SOLO_SAVES = { regular: 'future-exchange-save-v1', competition: 'future-exchange-competition-v1' };
const SOLO_MODE = 'future-exchange-solo-mode';
let storageAvailable = true, invalidSave = false, soloMode = 'regular';
const savedGames = {};
for (const [mode, key] of Object.entries(SOLO_SAVES)) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    const data = JSON.parse(raw);
    if (validateSave(data) && Boolean(data.competition) === (mode === 'competition')) savedGames[mode] = upgradeGame(data);
    else invalidSave = true;
  } catch { storageAvailable = false; }
}
try { if (savedGames.competition && localStorage.getItem(SOLO_MODE) === 'competition') soloMode = 'competition'; } catch { /* Optional UI preference. */ }
const restored = Boolean(savedGames[soloMode]);
let state = savedGames[soloMode] ?? createGame();
let view = 'market', selected = '2801', side = 'buy', orderQty = 1000, range = 30, watchOnly = false, sector = 'all', query = '', toastTimer, pendingOrder, logoClicks = [], clockClicks = [], konami = [], journalFilter = 'all';
const tradingClock = createTradingClock({ onDay: nextDay, onTick: updateClockUI });
let soloGame = state, selectedStudent = '', activeClassKey = '';
const classroom = new ClassroomClient({ onUpdate: applyClassroom, onStatus: classroomStatus });
let reportCompany = '2801', marketPane = 'quotes', introStep = -1;
let chartInspection = null;
let equityInspection = null;
let equityObserver;
try { if (!restored && !classroom.active && !localStorage.getItem('future-exchange-intro-v1')) introStep = 0; } catch { /* Optional UI preference. */ }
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
    } catch { storageAvailable = false; }
  }
  updateSaveStatus();
}
function updateSaveStatus() { if (classroom.active) { $('#save-status').innerHTML = `${icon(classroom.connected ? 'shield' : 'info')}${classroom.connected ? '課堂已同步' : '課堂同步中'}`; return; } $('#save-status').innerHTML = `${icon(storageAvailable ? 'shield' : 'info')}${storageAvailable ? '進度已自動儲存' : '無法存檔 · 請保留此頁'}`; }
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
async function safeAction(fn, action) { try { if (classroom.active) { if (!action) throw new Error('課堂操作需由伺服器確認。'); await classroom.action({ ...action, expectedDay: state.day }); notify('操作已完成。'); } else fn(); save(); render(); return true; } catch (e) { notify(e.message, true); return false; } }
const hostViews = ['market', 'news', 'reports', 'classroom'];
function setView(next) { if (!viewMeta[next] || (next === 'competition' && (classroom.active || !state.competition))) return; if (classroom.role === 'teacher' && !hostViews.includes(next)) next = 'classroom'; view = next; render(); if (next === 'classroom' && !classroom.active) classroom.loadRooms(); window.scrollTo({ top: 0, behavior: 'instant' }); }
function loadSoloGame(mode, { restart = false, destination = 'market' } = {}) {
  if (classroom.active) return;
  if (mode !== soloMode) save();
  soloMode = mode;
  state = (restart ? null : savedGames[mode]) ?? createGame(undefined, { competition: mode === 'competition' });
  pause();
  tradingClock.reset();
  pendingOrder = chartInspection = equityInspection = null;
  selected = '2801';
  side = 'buy';
  orderQty = 1000;
  query = '';
  sector = 'all';
  watchOnly = false;
  marketPane = 'quotes';
  logoClicks = []; clockClicks = []; konami = [];
  $('#modal').close();
  save();
  setView(destination);
}
function renderNav() {
  const entries = classroom.role === 'teacher' ? ['market','news','classroom'] : ['market','portfolio','news','bank'];
  const labels = {market:'市場',portfolio:'持股',news:'消息',bank:'銀行',classroom:'課堂'};
  $('#nav').innerHTML = entries.map(key => {
    const active = key === 'news' ? infoViews.includes(view) : view === key;
    return `<button class="nav-button ${active ? 'active' : ''}" data-view="${key}" ${active ? 'aria-current="page"' : ''}>${icon(viewMeta[key][3])}<span>${labels[key]}</span></button>`;
  }).join('') + `<button class="nav-button ${['journal','classroom','competition'].includes(view) && !entries.includes(view) ? 'active' : ''}" data-action="more">${icon('grid')}<span>更多</span></button>`;
}
function informationTabs() {
  const tabs = [['news','公開新聞'],['reports','公司財報'],['intel','小道消息']];
  return `<nav class="information-tabs" aria-label="消息來源">${tabs.filter(([id]) => id !== 'intel' || classroom.role !== 'teacher').map(([id,label]) => `<button class="text-button" data-view="${id}" ${view === id ? 'aria-current="page"' : ''}>${label}</button>`).join('')}</nav>`;
}
function renderIntro() {
  const root = $('#intro');
  root.hidden = introStep < 0 || view !== 'market' || classroom.role === 'teacher';
  if (root.hidden) return;
  const steps = [
    ['你有 100 萬模擬資金，挑戰 60 個交易日。','開始看盤','quotes'],
    ['從行情選一檔股票，查看 K 線和相關消息。','看一檔股票','chart'],
    ['輸入股數並試算費用，準備好再推進交易日。','前往下單','trade'],
  ];
  const [copy, label, target] = steps[introStep];
  root.innerHTML = `<p><strong>新手引導 ${introStep + 1}／3</strong> ${copy}</p><div><button class="button secondary" data-intro-target="${target}">${label}</button><button class="text-button" data-action="skip-intro">略過</button></div>`;
}
function setMarketPane(next, focus = false) {
  marketPane = next;
  const layout = $('.market-layout');
  if (!layout) return;
  layout.dataset.pane = next;
  document.querySelectorAll('.market-panes button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.marketPane === next)));
  if (focus) layout.querySelector(`[data-market-block="${next}"]`)?.focus({preventScroll:true});
}
function finishIntro() {
  introStep = -1;
  try { localStorage.setItem('future-exchange-intro-v1','done'); } catch { /* Optional UI preference. */ }
  renderIntro();
}
function stockSymbol(st) { return `<span class="stock-symbol" style="background:${st.color}">${st.short}</span>`; }
function drawSpark(values, positive = true, width = 100, height = 35) { const min = Math.min(...values), max = Math.max(...values), scale = max - min || 1; const points = values.map((v, i) => `${(i / Math.max(values.length - 1, 1) * width).toFixed(1)},${(height - 3 - (v - min) / scale * (height - 6)).toFixed(1)}`).join(' '); return `<svg viewBox="0 0 ${width} ${height}" class="mini-chart" aria-hidden="true"><polyline points="${points}" stroke="${positive ? '#b7423b' : '#24705b'}" fill="none" stroke-width="1.6" stroke-linejoin="round"/></svg>`; }
function renderStats() {
  const assets = totalAssets(state), profit = assets - INITIAL_CASH;
  const deposits = state.savings + state.deposits.reduce((sum, item) => sum + item.amount, 0);
  $('#stats').innerHTML = `<article class="asset-lead">
    <div class="asset-balance">
      <span>總資產</span><strong><span class="asset-currency">$</span>${money(assets)}</strong>
      <p>比起始資金 <b class="${signClass(profit)}">${profit > 0 ? '+' : profit < 0 ? '−' : ''}$${money(Math.abs(profit))}（${profit === 0 ? '0.00%' : percent(profit / INITIAL_CASH * 100)}）</b></p>
    </div>
    <dl>
      <div><dt>現金</dt><dd>$${money(state.cash)}</dd></div>
      <div><dt>持股</dt><dd>$${money(stockValue(state))}</dd></div>
      <div><dt>存款</dt><dd>$${money(deposits)}</dd></div>
    </dl>
  </article>`;
}
function render() {
  equityObserver?.disconnect();
  equityObserver = undefined;
  if (view !== 'portfolio') equityInspection = null;
  const meta = viewMeta[view];
  renderNav(); renderIntro();
  $('.brand-text small').textContent = !classroom.active && state.competition ? '60 天單人競賽' : '60 天投資挑戰';
  $('#breadcrumb').textContent = meta[0]; $('#page-title').textContent = view === 'classroom' && classroom.role === 'teacher' ? '主辦模式' : meta[0];
  const compactHeading = view === 'market';
  $('.page-heading').classList.toggle('is-compact', compactHeading);
  $('#page-title').classList.toggle('sr-only', compactHeading);
  $('.page-heading button').hidden = compactHeading;
  $('#next-button').disabled = state.finished;
  $('#auto-button').disabled = state.finished;
  updateClockUI();
  renderStats(); $('#stats').hidden = view !== 'portfolio' || classroom.role === 'teacher'; updateSaveStatus(); updateClassBanner();
  $('#content').innerHTML = (infoViews.includes(view) ? informationTabs() : '') + ({ market: renderMarket, portfolio: renderPortfolio, bank: renderBank, news: renderNews, reports: () => renderReports(state, STOCKS, reportCompany), intel: () => '<p class="rumor-note">傳聞可以當線索，等公開消息再查證。</p>' + renderIntel(), journal: renderJournal, competition: renderCompetition, classroom: () => renderClassroom(classroom, selectedStudent) })[view]();
  if (view === 'market') {
    setMarketPane(marketPane);
    bindCandleInspection();
    renderTable();
    updateQuote();
  }
  if (view === 'portfolio') mountEquityChart();
}
function chartSvg() {
  const full = state.market[selected].history, history = full.slice(-range), offset = full.length - history.length;
  const averages = [[5, '#275c48'], [10, '#ab601f'], [20, '#7450a0']].map(([period, color]) => ({ period, color, values: movingAverage(full, period).slice(offset) }));
  const w = mobileMarket.matches ? 400 : window.innerWidth < 1400 ? 550 : 650, h = 280, left = 9, right = 58, top = 20, bottom = 86, plotW = w - left - right, plotH = h - top - bottom;
  const maValues = averages.flatMap(a => a.values).filter(v => v !== null);
  const low = Math.min(...history.map(c => c.low), ...maValues) * .989, high = Math.max(...history.map(c => c.high), ...maValues) * 1.011, scale = high - low || 1;
  const x = i => left + (i + .5) / history.length * plotW, y = p => top + (high - p) / scale * plotH;
  let svg = `<svg class="price-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${STOCKS.find(st => st.id === selected).name}，最近 ${history.length} 日 K 線。">`;
  for (let i = 0; i < 5; i++) { const posY = top + i / 4 * plotH, p = high - i / 4 * scale; svg += `<path d="M${left} ${posY}H${w - right}" stroke="#d8ddd5" stroke-dasharray="3 5"/><text x="${w - right + 12}" y="${posY + 4}" fill="#58655d" font-size="12" class="chart-number">${p.toFixed(2)}</text>`; }
  const cw = Math.min(9, plotW / history.length * .55);
  history.forEach((c, i) => {
    const color = c.close >= c.open ? '#b7423b' : '#24705b';
    const xPos = x(i), closeY = y(c.close);
    svg += `<g data-candle-x="${xPos}" data-close-y="${closeY}"><path d="M${xPos} ${y(c.high)}V${y(c.low)}" stroke="${color}" stroke-width="1"/><rect x="${xPos - cw / 2}" y="${Math.min(y(c.open), closeY)}" width="${cw}" height="${Math.max(1, Math.abs(y(c.open) - closeY))}" fill="${color}" rx=".6"/></g>`;
  });
  averages.forEach(a => { const points = a.values.map((v, i) => v === null ? null : `${x(i)},${y(v)}`).filter(Boolean); if (points.length) svg += `<polyline data-ma="${a.period}" points="${points.join(' ')}" fill="none" stroke="${a.color}" stroke-width="1.25" stroke-linejoin="round"/>`; });
  svg += `<path d="M${left} ${h - 72}H${w - right}" stroke="#d8ddd5"/><text x="${left}" y="${h - 59}" fill="#58655d" font-size="9">成交量</text>`;
  const maxVol = Math.max(...history.map(c => c.volume)); history.forEach((c, i) => { const vh = c.volume / maxVol * 35; svg += `<rect x="${x(i) - 2}" y="${h - 25 - vh}" width="4" height="${vh}" fill="${c.close >= c.open ? '#aa6863' : '#548c74'}"></rect>`; });
  [0, .25, .5, .75, 1].forEach(t => { const c = history[Math.round(t * (history.length - 1))]; svg += `<text x="${x(Math.round(t * (history.length - 1)))}" y="${h - 3}" text-anchor="middle" fill="#58655d" font-size="9">${c.day < 0 ? `前 ${Math.abs(c.day)} 日` : c.day === 0 ? '準備日' : `第 ${c.day} 日`}</text>`; });
  svg += `<rect class="candle-hit-area" x="${left}" y="${top}" width="${plotW}" height="${h - 25 - top}" fill="transparent"/>
  <g class="candle-marker" aria-hidden="true" visibility="hidden"><line y1="${top}" y2="${h - 25}"/><circle r="4"/></g>`;
  return svg + '</svg>';
}
function chartPointerPosition(svg, event) {
  const transform = svg.getScreenCTM();
  if (!transform) return null;
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  return point.matrixTransform(transform.inverse());
}
function bindCandleInspection() {
  const wrap = $('#market-chart');
  const svg = wrap.querySelector('svg');
  const hit = svg.querySelector('.candle-hit-area');
  const marker = svg.querySelector('.candle-marker');
  const line = marker.querySelector('line'), dot = marker.querySelector('circle');
  const positions = [...svg.querySelectorAll('[data-candle-x]')];
  const candles = state.market[selected].history.slice(-range);
  const tip = wrap.querySelector('.candle-tooltip');
  const dayLabel = tip.querySelector('strong');
  const priceLabels = tip.querySelectorAll('dd');
  const live = wrap.querySelector('[aria-live]');
  const limits = Object.fromEntries(['x', 'y', 'width', 'height'].map(name => [name, Number(hit.getAttribute(name))]));
  const stockId = selected;
  let activeIndex = -1;

  function show(index, input) {
    const candle = candles[index], position = positions[index];
    if (!candle || !position) return;
    if (index !== activeIndex || chartInspection?.input !== input) {
      const date = candle.day > 0 ? `第 ${candle.day} 交易日`
        : candle.day === 0 ? '準備日' : `開局前第 ${Math.abs(candle.day)} 個交易日`;
      dayLabel.textContent = date;
      const prices = [candle.open, candle.high, candle.low, candle.close].map(price => money(price, 2));
      prices.forEach((price, i) => { priceLabels[i].textContent = price; });
      tip.classList.toggle('tip-right', index < candles.length / 2);
      if (input === 'keyboard') live.textContent = `${date}，開 ${prices[0]}，高 ${prices[1]}，低 ${prices[2]}，收 ${prices[3]} 元`;
      const x = position.dataset.candleX;
      line.setAttribute('x1', x);
      line.setAttribute('x2', x);
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', position.dataset.closeY);
    }
    tip.hidden = false;
    marker.setAttribute('visibility', 'visible');
    chartInspection = { stockId, day: candle.day, input };
    activeIndex = index;
  }

  function clear() {
    tip.hidden = true;
    marker.setAttribute('visibility', 'hidden');
    live.textContent = '';
    activeIndex = -1;
    if (chartInspection?.stockId === stockId) chartInspection = null;
  }

  function pointAt(event) {
    const p = chartPointerPosition(svg, event);
    if (!p) return;
    if (p.x < limits.x || p.x > limits.x + limits.width || p.y < limits.y || p.y > limits.y + limits.height) {
      if (event.pointerType === 'mouse' && chartInspection?.input === 'mouse') clear();
      return;
    }
    const index = Math.min(candles.length - 1, Math.floor((p.x - limits.x) / limits.width * candles.length));
    show(index, event.pointerType === 'mouse' ? 'mouse' : 'touch');
  }

  svg.addEventListener('pointerdown', pointAt);
  svg.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' || event.buttons === 1) pointAt(event);
  });
  svg.addEventListener('pointerleave', () => { if (chartInspection?.input === 'mouse') clear(); });
  svg.addEventListener('pointercancel', () => { if (chartInspection?.input === 'touch') clear(); });
  wrap.addEventListener('focus', () => { if (activeIndex < 0 && wrap.matches(':focus-visible')) show(candles.length - 1, 'keyboard'); });
  wrap.addEventListener('blur', () => { if (chartInspection?.input === 'keyboard') clear(); });
  wrap.addEventListener('keydown', event => {
    const key = event.key;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (key === 'Escape') return clear();
    const current = activeIndex < 0 ? candles.length - 1 : activeIndex;
    const next = key === 'Home' ? 0 : key === 'End' ? candles.length - 1 : current + (key === 'ArrowLeft' ? -1 : 1);
    show(Math.max(0, Math.min(candles.length - 1, next)), 'keyboard');
  });

  wrap.addEventListener('dismiss-chart', clear);
  if (chartInspection?.stockId === stockId) {
    const index = candles.findIndex(candle => candle.day === chartInspection.day);
    if (index >= 0) show(index, chartInspection.input);
    else chartInspection = null;
  }
}
function chartLegend() {
  const history = state.market[selected].history;
  return `<div class="indicator-legend" aria-label="技術指標">${[[5, '#275c48'], [10, '#ab601f'], [20, '#7450a0']].map(([period, color]) => `<span style="color:${color}">MA${period} <b>${money(movingAverage(history, period).at(-1), 2)}</b></span>`).join('')}<span class="volume-label">量 ${money(history.at(-1).volume)} 股</span></div>`;
}
function renderMarket() {
  const st = STOCKS.find(st => st.id === selected), m = state.market[selected], c = m.history.at(-1), change = changePercent(state, selected);
  return `<div class="market-panes" aria-label="看盤區塊">${[['quotes','行情'],['chart','圖表'],['trade','交易']].map(([key,label]) => `<button class="button secondary" data-market-pane="${key}" aria-pressed="${marketPane === key}">${label}</button>`).join('')}</div>
    <div class="market-layout" data-pane="${marketPane}">
      <section class="market-quotes" data-market-block="quotes" tabindex="-1"><div class="panel-header"><h2>行情列表</h2></div><div class="table-toolbar"><div class="segmented"><button data-filter="all" class="${!watchOnly ? 'active' : ''}">全部標的</button><button data-filter="watch" class="watchlist-toggle ${watchOnly ? 'active' : ''}">${icon('star')} 我的關注</button></div><select id="sector-filter" aria-label="產業篩選"><option value="all">所有產業</option>${[...new Set(STOCKS.map(st => st.sector))].map(s => `<option value="${s}" ${sector === s ? 'selected' : ''}>${s}</option>`).join('')}</select><div class="search-box">${icon('search')}<input id="stock-search" type="search" placeholder="搜尋名稱 / 代號" aria-label="搜尋股票" value="${esc(query)}"></div></div><div id="stock-table" class="table-container"></div></section>
      <section class="chart-panel" data-market-block="chart" tabindex="-1"><div class="panel-header"><div class="stock-identity"><div><h2>${st.name}</h2><p>${st.id} · ${st.sector} · 收盤行情</p></div></div><button class="star ${state.watchlist.includes(st.id) ? 'on' : ''}" data-watch="${st.id}" aria-label="${state.watchlist.includes(st.id) ? '移出' : '加入'}關注清單">${icon('star')}</button></div><div class="chart-top"><div><div class="stock-price-row"><span class="stock-price">${money(m.price, 2)}</span><span class="change-pill ${change >= 0 ? 'positive-bg' : 'negative-bg'}">${change > 0 ? '▲ ' : change < 0 ? '▼ ' : ''}${percent(change)}</span></div><small>收盤價 · TWD</small></div><div class="chart-tools"><div class="segmented" aria-label="圖表期間">${[[7, '1 週'], [30, '1 月'], [90, '全部']].map(([r, label]) => `<button data-range="${r}" class="${range === r ? 'active' : ''}" aria-pressed="${range === r}">${label}</button>`).join('')}</div></div></div>${chartLegend()}<div class="chart-wrap" id="market-chart" tabindex="0" role="region" aria-label="K 線查價" aria-describedby="candle-help">
        ${chartSvg()}
        <span id="candle-help" class="sr-only">用滑鼠或手指選取，亦可用左右方向鍵查看各交易日。</span><span class="sr-only" aria-live="polite"></span>
        <div class="candle-tooltip" hidden><strong></strong><dl><dt>開盤</dt><dd></dd><dt>最高</dt><dd></dd><dt>最低</dt><dd></dd><dt>收盤</dt><dd></dd></dl></div>
      </div><div class="chart-caption"><span>開盤 <b>${money(c.open, 2)}</b>　最高 <b>${money(c.high, 2)}</b>　最低 <b>${money(c.low, 2)}</b></span><span class="chart-legend"><i></i> 紅漲 · 綠跌</span></div>${renderStockContext(st)}</section>
      <aside class="market-order" data-market-block="trade" tabindex="-1">${renderTrade()}</aside>
    </div>`;
}
function renderStockContext(stock) {
  const article = news(state).find(item => item.id === stock.id && item.day > 0 && (item.change || item.report));
  return `<div class="stock-context">${article ? newsItem(article, false) : '<p>目前沒有這檔標的的最新公告。</p>'}<div class="form-actions">${stock.etf ? '' : `<button class="text-button" data-report="${stock.id}">查看財報</button>`}<button class="text-button" data-view="news">市場新聞</button><button class="button secondary mobile-order-link" data-market-pane="trade">${classroom.role === 'teacher' ? '交易資訊' : '前往下單'}</button></div></div>`;
}
function renderTable() {
  const matches = STOCKS.filter(st => (!watchOnly || state.watchlist.includes(st.id)) && (sector === 'all' || st.sector === sector) && `${st.name}${st.id}`.includes(query.trim()));
  $('#stock-table').innerHTML = `<table class="market-table"><thead><tr><th aria-label="關注"></th><th>股票名稱 / 代號</th><th class="sector-column">產業</th><th class="right">現價</th><th class="right">漲跌幅</th><th class="right">近七日</th></tr></thead><tbody>${matches.map(st => { const c = changePercent(state, st.id), m = state.market[st.id]; return `<tr class="${selected === st.id ? 'selected' : ''}"><td><button class="star ${state.watchlist.includes(st.id) ? 'on' : ''}" data-watch="${st.id}" aria-label="${state.watchlist.includes(st.id) ? '取消關注' : '關注'}${st.name}">${icon('star')}</button></td><td><button class="stock-pick stock-cell" data-select="${st.id}" aria-label="查看${st.name}"><span><strong>${st.name}</strong><small>${st.id} · ${st.sector}</small></span></button></td><td class="sector-column neutral">${st.sector}</td><td class="right">${money(m.price, 2)}</td><td class="right ${signClass(c)}">${c > 0 ? '▲ ' : c < 0 ? '▼ ' : ''}${percent(c)}</td><td class="right">${drawSpark(m.history.slice(-7).map(c => c.close), c >= 0)}</td></tr>`; }).join('')}</tbody></table>${!matches.length ? '<div class="table-empty">沒有符合條件的標的，試著調整搜尋或篩選。</div>' : ''}`;
}
function renderTrade() {
  const stock = STOCKS.find(item => item.id === selected);
  const holding = state.holdings[selected]?.qty || 0;
  const buying = side === 'buy';
  return `<section class="panel trade-panel" id="order-panel">
    <div class="panel-header"><h2>${buying ? '買進' : '賣出'} ${stock.name}</h2></div>
    <div class="trade-body">
      <div class="trade-tabs" aria-label="買賣方向">
        <button data-side="buy" class="buy ${buying ? 'active' : ''}" aria-pressed="${buying}">買進</button>
        <button data-side="sell" class="sell ${buying ? '' : 'active'}" aria-pressed="${!buying}">賣出</button>
      </div>
      <div class="trade-stock"><span>${stock.id}</span><strong>$${money(state.market[selected].price, 2)}</strong></div>
      <label class="input-label" for="quantity">交易股數<span>持有 ${money(holding)} 股</span></label>
      <div class="quantity-control">
        <button class="button secondary" data-quantity-step="-1" aria-label="減少一股">−</button>
        <div class="input-suffix"><input id="quantity" aria-describedby="order-limit order-error" type="number" inputmode="numeric" min="1" step="1" value="${esc(orderQty)}" ${state.finished ? 'disabled' : ''}><span>股</span></div>
        <button class="button secondary" data-quantity-step="1" aria-label="增加一股">+</button>
      </div>
      <p id="order-limit" class="order-limit" role="status" aria-atomic="true"></p>
      <p id="order-error" class="form-error" role="alert"></p>
      <div id="order-estimate"></div>
      <button id="order-submit" class="button ${buying ? 'primary' : 'danger'} trade-submit" data-action="order" ${state.finished ? 'disabled' : ''}>${buying ? '確認買進' : '確認賣出'}</button>
      <p class="trade-note"><span>手續費 0.1425%（最低 $20）</span><span>證交稅（賣出）：股票 0.3% · ETF 0.1%</span></p>
    </div>
  </section>`;
}
function updateQuote() {
  const input = $('#quantity');
  if (!input) return;
  const buying = side === 'buy';
  const limit = buying ? maxBuy(state, selected) : Math.min(MAX_ORDER_SHARES, state.holdings[selected]?.qty || 0);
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
    ? (buying ? '可用現金不足以買進一股。' : '目前沒有可賣出的持股。')
    : (!q ? '請輸入大於 0 的整數股數。' : '');
  if (!buying && q && state.cash + q.total < 0) error = '現金不足以支付最低交易手續費。';
  if (state.finished) error = '挑戰已結算，可以開啟新的一局。';
  if (classroom.active && (classroom.role === 'teacher' || !classroom.connected || classroom.room?.status !== 'active')) {
    error = classroom.role === 'teacher' ? '主辦看盤模式不提供下單。' : !classroom.connected ? '請等待課堂同步後再下單。' : '請等待老師開放交易。';
  }
  const balance = q && !error ? state.cash + (buying ? -q.total : q.total) : null;
  const amount = value => value === null ? '—' : `$${money(value, 2)}`;
  $('#order-estimate').innerHTML = `<div class="cost-rows">
    ${quoteRow('可用現金', `$${money(state.cash)}`)}
    ${quoteRow('交易金額', amount(q?.amount ?? null))}
    ${quoteRow(buying ? '手續費（預估）' : '手續費 + 證交稅', q ? `$${money(q.fee + q.tax)}` : '—')}
    </div><div class="order-total"><span>${buying ? '預計支出' : '預計入帳'}</span><strong>${amount(q?.total ?? null)}</strong></div>
    ${quoteRow('交易後現金', amount(balance))}`;
  const errorNode = $('#order-error');
  if (errorNode.textContent !== error) errorNode.textContent = error;
  input.setAttribute('aria-invalid', String(Boolean(error) && !state.finished));
  $('#order-submit').disabled = Boolean(error);
}
function newsItem(n, links = true) {
  return `<article class="news-item"><div class="news-meta"><span>${n.day ? `第 ${n.day} 日` : '準備日'}</span><span>${n.category}</span></div>
    <details><summary>${n.title}</summary><p>${n.body}</p>${links ? `<div class="form-actions">${n.report ? `<button class="text-button guide-link" data-report="${n.id}">查看財報</button>` : ''}${n.id ? `<button class="text-button guide-link" data-select="${n.id}">查看相關標的</button>` : ''}</div>` : ''}</details></article>`;
}
function equityChart(width) {
  const values = state.equity, last = values.length - 1;
  const height = width < 560 ? 206 : 252;
  const smallest = Math.min(...values, INITIAL_CASH), largest = Math.max(...values, INITIAL_CASH);
  const padding = Math.max((largest - smallest) * .08, 500);
  const target = (largest - smallest + 2 * padding) / 4;
  const order = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 2.5, 5, 10].find(factor => factor * order >= target) * order;
  const lower = Math.max(0, Math.floor((smallest - padding) / step) * step);
  const upper = Math.ceil((largest + padding) / step) * step;
  const ticks = Array.from({ length: Math.round((upper - lower) / step) + 1 }, (_, i) => lower + i * step);
  const decimals = step >= 10000 && step % 10000 === 0 ? 0 : step >= 1000 && step % 1000 === 0 ? 1 : step >= 100 && step % 100 === 0 ? 2 : 3;
  const formatAxis = value => money(value / 10000, decimals);
  const left = Math.max(52, Math.max(...ticks.map(tick => formatAxis(tick).length)) * 8 + 12);
  const right = width - 24, top = 25, bottom = height - 30;
  const x = day => left + day / Math.max(last, 1) * (right - left);
  const y = value => bottom - (value - lower) / (upper - lower) * (bottom - top);
  const axes = ticks.map(tick => {
    const yy = y(tick);
    return `<line class="equity-grid" x1="${left}" x2="${right}" y1="${yy}" y2="${yy}"/><text x="${left - 9}" y="${yy}" text-anchor="end" dominant-baseline="middle">${formatAxis(tick)}</text>`;
  });
  const tickCount = Math.min(last + 1, Math.max(2, Math.min(8, Math.floor((right - left) / 65) + 1)));
  const dayTicks = Array.from({ length: tickCount }, (_, i) => Math.round(i / Math.max(tickCount - 1, 1) * last));
  const points = values.map((value, day) => ({ x: x(day), y: y(value) }));
  const svg = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${last ? `準備日至第 ${last} 交易日` : '準備日'}的總資產，最新 ${money(values.at(-1), 2)} 元">
    <text x="${left}" y="12">總資產（萬元）</text>
    ${axes.join('')}
    <path class="equity-axes" d="M${left} ${top}V${bottom}H${right}"/>
    ${dayTicks.map(day => `<text x="${x(day)}" y="${bottom + 23}" text-anchor="middle">${day === 0 ? '準備日' : `第 ${day} 日`}</text>`).join('')}
    <polyline class="equity-line" points="${points.map(point => `${point.x},${point.y}`).join(' ')}"/>
    ${last <= 10 ? values.map((value, day) => `<circle class="equity-dot" cx="${x(day)}" cy="${y(value)}" r="${day === last ? 4 : 2.5}"/>`).join('') : `<circle class="equity-dot" cx="${x(last)}" cy="${y(values.at(-1))}" r="4"/>`}
    <g class="equity-marker" visibility="hidden" aria-hidden="true">
      <line y1="${top}" y2="${bottom}"/><circle r="4"/>
    </g>
    <rect class="equity-hit-area" x="${left - 7}" y="${top}" width="${right - left + 14}" height="${bottom - top}" fill="transparent" aria-hidden="true"/>
  </svg>`;
  return { svg, values, points, left, right, top, bottom };
}
function mountEquityChart() {
  const container = $('.equity-plot');
  if (!container) return;
  container.id = 'equity-chart';
  container.tabIndex = 0;
  container.setAttribute('role', 'region');
  container.setAttribute('aria-label', '資產走勢');
  container.setAttribute('aria-describedby', 'equity-help');
  container.innerHTML = `<div class="equity-graphic"></div>
    <div class="equity-tooltip" hidden aria-hidden="true"><strong></strong><dl><dt>總資產</dt><dd></dd></dl></div>
    <span id="equity-help" class="sr-only">用滑鼠指向或手指點選，也可用左右方向鍵查看各交易日。</span>
    <span class="sr-only" aria-live="polite"></span>`;
  const graphic = container.querySelector('.equity-graphic');
  const tip = container.querySelector('.equity-tooltip');
  const dayLabel = tip.querySelector('strong'), totalLabel = tip.querySelector('dd');
  const live = container.querySelector('[aria-live]');
  let chart, svg, marker, line, dot;
  let lastWidth = 0;

  function show(day, input) {
    const point = chart?.points[day];
    if (!point) return;
    const date = day ? `第 ${day} 交易日` : '準備日';
    const total = money(chart.values[day], 2);
    dayLabel.textContent = date;
    totalLabel.textContent = `$${total}`;
    tip.classList.toggle('tip-right', point.x < (chart.left + chart.right) / 2);
    tip.hidden = false;
    line.setAttribute('x1', point.x);
    line.setAttribute('x2', point.x);
    dot.setAttribute('cx', point.x);
    dot.setAttribute('cy', point.y);
    marker.setAttribute('visibility', 'visible');
    if (input === 'keyboard') live.textContent = `${date}，總資產 ${total} 元`;
    equityInspection = { day, input };
  }

  function clear() {
    tip.hidden = true;
    marker?.setAttribute('visibility', 'hidden');
    live.textContent = '';
    equityInspection = null;
  }

  function pointAt(event) {
    const point = svg && chartPointerPosition(svg, event);
    if (!point) return;
    const { left, right, top, bottom, values } = chart;
    if (point.x < left - 7 || point.x > right + 7 || point.y < top || point.y > bottom) {
      if (event.pointerType === 'mouse' && equityInspection?.input === 'mouse') clear();
      return;
    }
    const fraction = Math.max(0, Math.min(1, (point.x - left) / (right - left)));
    const day = Math.round(fraction * (values.length - 1));
    const input = event.pointerType === 'mouse' ? 'mouse' : 'touch';
    if (equityInspection?.day !== day || equityInspection.input !== input) show(day, input);
  }

  graphic.addEventListener('pointerdown', pointAt);
  graphic.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' || event.buttons === 1) pointAt(event);
  });
  graphic.addEventListener('pointerleave', () => { if (equityInspection?.input === 'mouse') clear(); });
  graphic.addEventListener('pointercancel', () => { if (equityInspection?.input === 'touch') clear(); });
  container.addEventListener('focus', () => {
    if (chart && container.matches(':focus-visible')) show(equityInspection?.day ?? chart.values.length - 1, 'keyboard');
  });
  container.addEventListener('blur', () => { if (equityInspection?.input === 'keyboard') clear(); });
  container.addEventListener('keydown', event => {
    const { key } = event;
    if (!chart || !['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (key === 'Escape') return clear();
    const last = chart.values.length - 1;
    const current = equityInspection?.day ?? last;
    const next = key === 'Home' ? 0 : key === 'End' ? last : current + (key === 'ArrowLeft' ? -1 : 1);
    show(Math.max(0, Math.min(last, next)), 'keyboard');
  });
  container.addEventListener('dismiss-chart', clear);

  const update = () => {
    const width = container.clientWidth;
    if (width > 0 && width !== lastWidth) {
      lastWidth = width;
      chart = equityChart(width);
      graphic.innerHTML = chart.svg;
      svg = graphic.querySelector('svg');
      marker = svg.querySelector('.equity-marker');
      line = marker.querySelector('line');
      dot = marker.querySelector('circle');
      if (equityInspection && chart.points[equityInspection.day]) show(equityInspection.day, equityInspection.input);
      else clear();
    }
  };
  update();
  equityObserver = new ResizeObserver(update);
  equityObserver.observe(container);
}
function allocation() {
  const total = totalAssets(state), fixed = state.deposits.reduce((a, d) => a + d.amount, 0), parts = [{ name: '股票與 ETF', amount: stockValue(state), color: '#275c48' }, { name: '可用現金', amount: state.cash, color: '#93b8cd' }, { name: '活期存款', amount: state.savings, color: '#cfb6ed' }, { name: '定期存款', amount: fixed, color: '#ddb987' }];
  return `<div class="allocation-bar">${parts.map(p => `<span style="width:${p.amount / total * 100}%;background:${p.color}"></span>`).join('')}</div>${parts.map(p => `<div class="allocation-row"><span><i style="background:${p.color}"></i>${p.name}</span><strong>$${money(p.amount)} <small>${money(p.amount / total * 100, 1)}%</small></strong></div>`).join('')}`;
}
function renderPortfolio() {
  const holdings = STOCKS.filter(st => state.holdings[st.id]), returns = (totalAssets(state) / INITIAL_CASH - 1) * 100;
  return `${state.finished ? `<div class="scorecard"><h2>${returns > benchmark(state) ? '本局報酬高於比較基準' : '本局報酬未超過比較基準'}</h2><p>挑戰報酬 ${percent(returns)}，同期未來 50 ETF ${percent(benchmark(state))}。回顧消息判讀、交易成本與資產配置，準備你的下一次出發。</p><button class="text-button guide-link" data-action="result">結算明細</button></div>` : ''}<div class="wide-layout portfolio-layout"><div class="stack"><section class="panel"><div class="panel-header"><h2>資產走勢</h2><small>${state.day ? `準備日至第 ${state.day} 交易日` : '準備日'}</small></div><div class="panel-body history-chart">${state.day || state.trades || state.equity[0] !== INITIAL_CASH ? '<div class="equity-plot"></div>' : '<div class="equity-start"><strong>起點 $1,000,000</strong><p>開始交易後，這裡會記錄你的資產變化。</p></div>'}</div></section><section class="panel"><div class="panel-header"><h2>我的持股</h2><small>成本包含買進手續費</small></div>${holdings.length ? `<div class="table-container"><table><thead><tr><th>標的</th><th class="right">股數</th><th class="right">均價 / 現價</th><th class="right">未實現損益</th><th></th></tr></thead><tbody>${holdings.map(st => { const h = state.holdings[st.id], val = h.qty * state.market[st.id].price, profit = val - h.cost; return `<tr><td><div class="stock-cell">${stockSymbol(st)}<span><strong>${st.name}</strong><small>${st.id}</small></span></div></td><td class="right">${money(h.qty)}</td><td class="right">${money(h.cost / h.qty, 2)}<br><small class="neutral">${money(state.market[st.id].price, 2)}</small></td><td class="right ${signClass(profit)}">${profit >= 0 ? '+' : '−'}$${money(Math.abs(profit))}<br><small>${percent(profit / h.cost * 100)}</small></td><td><button class="text-button guide-link" data-select="${st.id}">交易</button></td></tr>`; }).join('')}</tbody></table></div>` : `<div class="empty-state">${icon('wallet')}<strong>尚無持股</strong>成交後將顯示持股、成本與損益。<br><button class="button secondary" data-view="market">前往市場挑選標的</button></div>`}</section></div><div class="stack"><section class="panel"><div class="panel-header"><h2>資產配置</h2><small>TWD</small></div><div class="panel-body">${allocation()}</div></section><section class="panel"><div class="panel-header"><h2>投資表現</h2></div><div class="panel-body metric-list">${metric('未實現損益', `$${money(stockValue(state) - Object.values(state.holdings).reduce((a, h) => a + h.cost, 0))}`)}${metric('已實現損益', `$${money(state.realized)}`)}${metric('累計銀行利息', `$${money(state.interest, 2)}`)}${metric('累計交易費稅', `$${money(state.fees)}`)}${metric('最大資產回落', `${money(state.maxDrawdown, 2)}%`)}<p class="muted-copy">期末以持股市值結算，不強制賣出；未實現損益尚未扣除賣出費用。</p></div></section></div></div>`;
}
function metric(label, value) { return `<div class="allocation-row"><span>${label}</span><strong>${value}</strong></div>`; }
function renderBank() {
  return `<div class="wide-layout"><div class="stack"><section class="panel bank-card"><div class="panel-header"><h2>${icon('bank')}活期存款</h2><span class="rate-badge">每月 0.1%</span></div><div class="panel-body"><div class="bank-card-balance">$ ${money(state.savings, 2)}</div><form id="savings-form" class="form-stack"><label>存入 / 提領金額<input id="savings-amount" type="number" min="1" step="1" inputmode="numeric" value="10000" required ${state.finished ? 'disabled' : ''}></label><div class="form-actions"><button class="button primary" name="operation" value="save" ${state.finished ? 'disabled' : ''}>存入活存</button><button class="button secondary" name="operation" value="withdraw" ${state.finished ? 'disabled' : ''}>提領至現金</button></div></form><small>隨時存提，於第 20、40、60 日按當日活存餘額付息。提領後即可用於股票交易。</small></div></section><section class="panel bank-card"><div class="panel-header"><h2>${icon('clock')}定期存款</h2><span class="rate-badge">最高 1.0%</span></div><div class="panel-body"><p class="section-copy">到期本息自動轉入可用現金。</p><form id="fixed-form" class="form-stack"><label>存款期限<select id="fixed-term"><option value="20">一個月（20 日）· 期滿 0.4%</option><option value="40">二個月（40 日）· 期滿 1.0%</option></select></label><label>存款金額<input id="fixed-amount" type="number" min="1" step="1" inputmode="numeric" value="50000" required ${state.finished ? 'disabled' : ''}></label><button class="button primary" ${state.finished ? 'disabled' : ''}>建立定存</button></form><small>到期自動退還本金與利息至可用現金。提前解約只退本金；到期日必須在第 60 日以內。</small></div></section></div><div class="stack"><section class="panel"><div class="panel-header"><h2>進行中的定存</h2><small>${state.deposits.length} 筆</small></div><div class="panel-body">${state.deposits.length ? state.deposits.map(d => `<article class="deposit-item"><div class="deposit-top"><strong>$ ${money(d.amount)}</strong><span class="rate-badge">${d.term === 20 ? '一' : '二'}個月</span></div><div class="deposit-meta">第 ${d.maturity} 日到期 · 預計利息 $${money(d.amount * d.rate, 2)}</div><div class="progress-track"><span style="width:${(1 - (d.maturity - state.day) / d.term) * 100}%"></span></div><div class="progress-meta"><span>剩餘 ${d.maturity - state.day} 日</span><button class="text-button" data-cancel="${d.id}">提前解約</button></div></article>`).join('') : `<div class="empty-state">${icon('clock')}<strong>尚無定存</strong>建立後顯示本金、利息及到期日。</div>`}</div></section><section class="panel"><div class="panel-header"><h2>資金概況</h2></div><div class="panel-body">${metric('可用現金', `$${money(state.cash)}`)}${metric('活存餘額', `$${money(state.savings, 2)}`)}${metric('定存本金', `$${money(state.deposits.reduce((a, d) => a + d.amount, 0))}`)}${metric('已領利息', `$${money(state.interest, 2)}`)}</div></section></div></div><aside class="bank-rate-note"><strong>遊戲利率</strong><p>每 20 個交易日為一個月。各項利率均為遊戲期間利率，非真實銀行年利率。所有存款本金都計入總資產。</p></aside>`;
}
function renderNews() {
  const items = news(state);
  const lead = items.find(item => item.day > 0 && (item.change || item.report)) || items[0];
  return `<div class="news-edition">
    <article class="edition-lead">
      <div class="news-meta"><span>${lead.day ? `第 ${lead.day} 日` : '準備日'}</span><span>${lead.category}</span></div>
      <h2>${lead.title}</h2>
      <p>${lead.body}</p>
      <div class="edition-links">${lead.report ? `<button class="text-button" data-report="${lead.id}">查看財報</button>` : ''}<button class="text-button" data-select="${lead.id}">查看相關標的</button></div>
    </article>
    <section class="edition-list" aria-label="其他公開新聞">${items.filter(n => n !== lead).map(n => `<div class="edition-story">${newsItem(n)}<p class="edition-deck">${n.body.split('。')[0]}。</p></div>`).join('')}</section>
  </div>`;
}
function renderCompetition() {
  const standings = competitionStandings(state, totalAssets);
  const day = state.finished ? '最終排名' : state.day ? `截至第 ${state.day} 交易日` : '準備日';
  return `<section class="panel">
    <div class="panel-header"><h2>競賽排名</h2><small>${day}</small></div>
    <div class="table-container"><table class="competition-table">
      <thead><tr><th scope="col">名次</th><th scope="col">參賽者</th><th scope="col" class="right">總資產</th><th scope="col" class="right">報酬率</th></tr></thead>
      <tbody>${standings.map(row => `<tr${row.isPlayer ? ' class="competition-player"' : ''}>
        <td>${standings.findIndex(entry => entry.assets === row.assets) + 1}</td>
        <th scope="row">${esc(row.name)}</th>
        <td class="right">$${money(row.assets, 2)}</td><td class="right ${signClass(row.returnRate)}">${percent(row.returnRate)}</td>
      </tr>`).join('')}</tbody>
    </table></div>
    <div class="panel-body form-actions">
      <button class="button primary" data-view="market">前往市場</button>
      <button class="button secondary" data-action="competition-leave">返回一般單人</button>
    </div>
  </section>
  <section class="panel"><div class="panel-header"><h2>對手最近操作</h2></div><div class="panel-body">
    ${standings.filter(row => !row.isPlayer).map(row => `<div class="allocation-row competition-activity">
      <strong>${esc(row.name)}</strong>
      <div class="competition-actions">${row.lastAction.split('\n').map(action => `<div>${esc(action.split('，', 1)[0])}</div>`).join('')}</div>
    </div>`).join('')}
  </div></section>`;
}
function renderIntel() {
  const { clues } = scenarioFor(state);
  return `<div class="stack"><section class="panel rumor-progress"><div class="progress-meta"><span>小道消息</span><span>${state.clues.length} / 5</span></div><div class="progress-track"><span style="width:${state.clues.length / 5 * 100}%"></span></div></section><div class="wide-layout"><section class="panel"><div class="panel-header"><h2>已取得消息</h2></div><div class="panel-body">${state.clues.length ? [...state.clues].reverse().map(found => { const c = clues[found.key], outcome = clueOutcome(state, found.key); return `<article class="clue-card"><div class="clue-top"><span>第 ${found.foundDay} 日取得</span><b class="badge ${outcome}">${outcome === 'pending' ? '待驗證' : outcome === 'confirmed' ? '方向應驗' : '消息落空'}</b></div><h3>${c.title}</h3><p>${c.text}</p><div class="clue-bottom"><span>${c.stock} · 第 ${c.target} 日</span><span>${found.foundDay >= c.target ? '取得時已過事件日' : outcome === 'pending' ? '未經證實' : '可與公開新聞核對'}</span></div></article>`; }).join('') : '<div class="empty-state">尚未取得消息。</div>'}</div></section><div class="stack"><section class="panel"><div class="panel-header"><h2>消息代碼</h2></div><div class="panel-body"><form id="clue-form" class="clue-input"><input id="clue-code" placeholder="輸入代碼" aria-label="線索代碼" autocomplete="off" maxlength="40" required><button class="button primary" ${state.finished ? 'disabled' : ''}>確認</button></form></div></section><section class="panel"><div class="panel-header"><h2>街角咖啡廳</h2><span class="rate-badge">$3,000</span></div><div class="panel-body"><button class="button secondary" data-action="coffee" ${state.finished || state.clues.some(c => c.key === 'paid') ? 'disabled' : ''}>${state.clues.some(c => c.key === 'paid') ? '已取得消息' : '購買消息'}</button><p class="muted-copy">匿名耳語，每局一次。</p></div></section></div></div></div>`;
}
function renderJournal() {
  const items = state.journal.filter(j => journalFilter === 'all' || (journalFilter === 'trade' ? ['buy', 'sell'].includes(j.type) : journalFilter === 'bank' ? ['bank', 'interest'].includes(j.type) : ['intel', 'news'].includes(j.type)));
  return `<div class="wide-layout"><section class="panel"><div class="panel-header"><h2>決策時間線</h2><button class="text-button" data-action="export">${icon('download')} 匯出紀錄</button></div><div class="table-toolbar"><div class="segmented">${[['all', '全部'], ['trade', '交易'], ['bank', '銀行'], ['intel', '消息']].map(([key, label]) => `<button data-journal-filter="${key}" class="${journalFilter === key ? 'active' : ''}">${label}</button>`).join('')}</div></div><div class="journal-list">${items.length ? items.map(j => `<article class="journal-item"><span class="journal-icon">${icon(j.type === 'intel' ? 'spy' : j.type === 'news' ? 'news' : ['bank', 'interest'].includes(j.type) ? 'bank' : 'coins')}</span><div class="journal-info"><h3>${esc(j.title)}</h3><p>${esc(j.detail || (j.type === 'news' ? '事件已公開，可至市場新聞閱讀完整內容。' : '資金異動已記錄'))}</p></div><div class="journal-amount ${signClass(j.amount)}">${j.amount ? `${j.amount > 0 ? '+' : '−'}$${money(Math.abs(j.amount), 2)}` : '—'}<small>第 ${j.day} 日</small></div></article>`).join('') : `<div class="empty-state">${icon('journal')}<strong>尚無紀錄</strong>成交、存提與情報事件會依時間列出。</div>`}</div></section><div class="stack"><section class="panel"><div class="panel-header"><h2>本局摘要</h2></div><div class="panel-body">${metric('挑戰進度', `${state.day} / 60 日`)}${metric('累計交易', `${state.trades} 筆`)}${metric('已發現情報', `${state.clues.length} / 5`)}${metric('情報方向應驗', `${state.clues.filter(c => clueOutcome(state, c.key) === 'confirmed').length} 則`)}${metric('交易費用與稅', `$${money(state.fees)}`)}<p class="muted-copy">進度只儲存在目前瀏覽器。清除網站資料會移除存檔；匯出紀錄可以保留本局決策。</p></div></section><section class="panel"><div class="panel-header"><h2>投資人的小提醒</h2></div><div class="panel-body"><p class="section-copy">回顧時，除了「賺了多少」，也可以問自己：</p><p class="muted-copy">我為什麼買進？<br>我願意承受多少損失？<br>我有沒有把傳言當成事實？<br>下一次，我想做出什麼改變？</p></div></section></div></div>`;
}
function updateClockUI() {
  const room = classroom.room, day = room?.day ?? state.day;
  const activeMonth = Math.min(3, Math.floor(day / 20) + 1);
  const remaining = day === 0 ? '距離結算還有 60 個交易日'
    : day === 60 ? '60 個交易日已完成'
    : activeMonth === 3 ? `距離期末結算還有 ${60 - day} 天` : `距離月底結算還有 ${activeMonth * 20 - day} 天`;
  const label = day === 0 ? '準備日' : `第 ${day}／60 天`;
  const headline = classroom.active && !room ? '課堂同步中' : label;
  if ($('#day-label').textContent !== headline) $('#day-label').textContent = headline;
  $('#day-until').textContent = classroom.active && !room ? '' : remaining;
  $('#day-progress').value = day;
  const auto = $('#auto-button'), next = $('#next-button'), status = $('#day-countdown');
  auto.hidden = next.hidden = classroom.active;
  if (classroom.active) {
    status.textContent = !classroom.connected || !room ? '課堂同步中' : room.status === 'active'
      ? `下一日 ${Math.ceil(classroom.remainingMs / 1000)} 秒`
      : ({waiting:'等待老師開盤',paused:'老師已暫停',finished:'已結算'}[room.status] || '同步中');
    return;
  }
  const running = tradingClock.running;
  auto.textContent = running ? '暫停' : tradingClock.remainingMs < DAY_DURATION_MS ? '繼續計時' : '自動推進';
  next.textContent = state.finished ? '挑戰已完成' : day === 0 ? '開始第 1 天' : '下一交易日';
  const seconds = Math.ceil(tradingClock.remainingMs / 1000);
  status.textContent = state.finished ? '已結算' : running ? `下一日 ${seconds} 秒` : `自動推進暫停 · ${seconds} 秒`;
}
function pause() { tradingClock.pause(); }
function nextDay() {
  if (classroom.active) return;
  try { const result = advanceDay(state); tradingClock.reset(); save(); if (result.monthEnd) pause(); render(); if (result.finished) showResult(); else if (result.monthEnd) showMonth(); }
  catch (e) { pause(); notify(e.message, true); render(); }
}
function openModal(title, content, actions = '') {
  pause();
  $('#modal-body').innerHTML = `<div class="modal-top"><div><h2 id="modal-title">${title}</h2></div><button class="modal-close" data-action="close" aria-label="關閉視窗">${icon('close')}</button></div>${content}${actions ? `<div class="modal-actions">${actions}</div>` : ''}`;
  if (!$('#modal').open) $('#modal').showModal();
}
function showGuide() { openModal('遊戲規則與費率', `<div class="modal-copy"><p>你有 <strong>$1,000,000</strong> 模擬資金、<strong>60 個交易日</strong>（每 20 日為一個月）。目標是累積資產，也學會辨別消息與承擔風險。</p><ol><li><strong>觀察市場：</strong>點選股票查看 K 線、5／10／20 日均線與成交量。紅漲綠跌。非新聞行情可能呈現趨勢、回檔、雙底／雙頂、頭肩及整理突破，也可能出現假突破；型態不保證後續方向。</li><li><strong>配置資金：</strong>現股以「股」為單位交易，不可放空或借款。也可存入銀行。</li><li><strong>探索情報：</strong>小道消息可能失實，請與公開資訊交叉核對。</li><li><strong>推進時間：</strong>自動推進固定每交易日 45 秒，無速度切換；可隨時暫停或手動前進一日。下單輸入、確認視窗、月底及切至背景時自動暫停，恢復後接續剩餘秒數。</li><li><strong>完成挑戰：</strong>第 60 日按現金、持股市值與存款總和結算，不強制賣出。可查看報酬、費用與最大回落。</li></ol><h3>費率與存款</h3><p>交易手續費 0.1425%，最低 $20。賣出另收股票 0.3%、ETF 0.1% 證交稅。活存每月底付 0.1%；20 日定存期滿 0.4%，40 日定存期滿 1.0%；提前解約僅退本金。以上均為遊戲設定。</p><h3>儲存與操作</h3><p>單人進度儲存於本機；課堂交易由伺服器保存，交易日由老師控制。所有行情與公司皆為虛構，本遊戲不提供真實投資建議。</p></div>`, `<button class="button secondary" data-action="${classroom.active ? 'class-show' : 'reset'}">${classroom.active ? '返回課堂' : '開啟新的一局'}</button><button class="button primary" data-action="close">關閉</button>`); }
function showOrder() {
  try { pendingOrder = { ...quote(state, selected, side, Number($('#quantity').value)), day: state.day }; const q = pendingOrder, st = STOCKS.find(st => st.id === q.id);
    openModal(`確認${side === 'buy' ? '買進' : '賣出'}`, `<div class="modal-copy">${st.name} <span class="neutral">${st.id}</span><br>第 ${state.day} 日報價 · 送出後立即成交。</div><div class="modal-quote">${quoteRow('交易股數', `${money(q.qty)} 股`)}${quoteRow('成交價格', `$${money(q.price, 2)}`)}${quoteRow('交易金額', `$${money(q.amount, 2)}`)}${quoteRow('手續費', `$${money(q.fee)}`)}${q.tax ? quoteRow('證交稅', `$${money(q.tax)}`) : ''}${quoteRow(side === 'buy' ? '合計支出' : '合計入帳', `$${money(q.total, 2)}`)}</div><div id="modal-error" class="modal-error" role="alert"></div>`, '<button class="button secondary" data-action="close">再想一下</button><button class="button primary" data-action="execute">送出交易</button>');
  } catch (e) { notify(e.message, true); }
}
function quoteRow(label, val) { return `<div class="cost-row"><span>${label}</span><strong>${val}</strong></div>`; }
function showMonth() { openModal(`第 ${state.day / 20} 月結算`, `<div class="modal-copy">本月已結束，利息及到期定存已入帳。可調整配置後繼續。</div><div class="result-grid"><div><span>目前總資產</span><strong>$${money(totalAssets(state))}</strong></div><div><span>累計報酬</span><strong class="${signClass(totalAssets(state) - INITIAL_CASH)}">${percent((totalAssets(state) / INITIAL_CASH - 1) * 100)}</strong></div></div>`, '<button class="button secondary" data-action="portfolio">查看投資組合</button><button class="button primary" data-action="close">繼續挑戰</button>'); }
function showResult() { const returns = (totalAssets(state) / INITIAL_CASH - 1) * 100; const standings = competitionStandings(state, totalAssets); const player = standings.find(row => row.isPlayer); const rank = player ? standings.findIndex(row => row.assets === player.assets) + 1 : null; openModal('挑戰結算', `<div class="modal-copy">60 個交易日已完成，以下依期末持股市值結算。${rank ? `你的總資產排名第 ${rank} 名，共 4 人。` : ''}</div><div class="result-label">期末總資產</div><div class="result-number">$${money(totalAssets(state))}</div><div class="result-grid"><div><span>挑戰報酬率</span><strong class="${signClass(returns)}">${percent(returns)}</strong></div><div><span>同期未來 50 ETF</span><strong>${percent(benchmark(state))}</strong></div><div><span>最大資產回落</span><strong>${money(state.maxDrawdown, 2)}%</strong></div><div><span>發現的秘密</span><strong>${state.clues.length} / 5</strong></div></div><p class="muted-copy">持股以第 60 日市價計入資產，未扣除尚未發生的賣出費稅。交易共 ${state.trades} 筆，費稅 $${money(state.fees)}，銀行利息 $${money(state.interest, 2)}。</p>`, `<button class="button secondary" data-action="portfolio">查看投資組合</button>${rank ? '<button class="button secondary" data-view="competition">查看競賽排名</button>' : ''}<button class="button primary" data-action="export">匯出紀錄</button>`); }
async function foundClue(key) { try { let clue; if (classroom.active) { const payload = await classroom.action({ type:'clue', key, expectedDay:state.day }); clue = scenarioFor(payload.game).clues[key]; } else clue = unlock(state, key); save(); render(); openModal('已取得消息', `<div class="modal-copy"><h3>${clue.title}</h3><p>${clue.text}</p></div>`, '<button class="button primary" data-action="intel">查看消息</button>'); } catch(e) { notify(e.message, true); } }
function countSecret(which) { const now = Date.now(); if (which === 'logo') { logoClicks = [...logoClicks.filter(t => now - t < 4500), now]; if (logoClicks.length >= 5) { logoClicks = []; foundClue('logo'); } } else { clockClicks = [...clockClicks.filter(t => now - t < 3000), now]; if (clockClicks.length >= 3) { clockClicks = []; foundClue('clock'); } } }
function secretKey(key) { const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']; konami.push(key.length === 1 ? key.toLowerCase() : key); konami = konami.slice(-seq.length); if (konami.join(',') === seq.join(',')) { konami = []; foundClue('konami'); } }
function exportJournal() {
  const header = ['交易日', '類型', '事項', '現金異動', '備註'];
  const rows = state.journal.map(j => [j.day, j.type, j.title, j.amount, j.detail]);
  const csv = '\uFEFF' + [header, ...rows].map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' })), link = document.createElement('a'); link.href = url; link.download = `未來交易所-第${state.day}日-決策紀錄.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); notify('決策紀錄已匯出。');
}
document.addEventListener('click', async e => {
  const el = e.target.closest('button'); if (!el || el.disabled) return;
  const d = el.dataset;
  if (el.id === 'brand') return countSecret('logo'); if (el.id === 'session-clock') return countSecret('clock');
  if (Object.hasOwn(d, 'student')) { selectedStudent = d.student; render(); return; }
  if (d.openRoom) { try { await classroom.openTeacher(d.openRoom); } catch(e) { notify(e.message,true); } return; }
  if (d.classCommand) { try { await classroom.control(d.classCommand); } catch(e) { notify(e.message,true); } return; }
  if (d.action === 'class-show') { $('#modal').close(); setView('classroom'); return; }
  if (d.action === 'class-leave') { classroom.leave(); activeClassKey=''; state=soloGame; tradingClock.reset(); selectedStudent=''; view='classroom'; render(); classroom.loadRooms(); return; }
  if (d.action === 'class-copy') { const link=location.origin+'/?room='+classroom.session.code; try { await navigator.clipboard.writeText(link); notify('加入連結已複製。'); } catch { notify(link); } return; }
  if (d.action === 'class-export') { const url=URL.createObjectURL(new Blob([classroomCsv(classroom.payload)],{type:'text/csv;charset=utf-8;'})); const a=document.createElement('a');a.href=url;a.download=classroom.session.code+'-班級紀錄.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return; }
  if (d.introTarget) {
    if (++introStep >= 3) finishIntro(); else renderIntro();
    setMarketPane(d.introTarget);
    const target = document.querySelector(`[data-market-block="${d.introTarget}"]`);
    target?.focus({preventScroll:true}); target?.scrollIntoView({block:'nearest'});
    return;
  }
  if (d.marketPane) { setMarketPane(d.marketPane, true); return; }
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
  if (d.report) { reportCompany = d.report; return setView('reports'); }
  if (d.select) { selected = d.select; side = 'buy'; marketPane = 'chart'; setView('market'); if (mobileMarket.matches) setMarketPane('chart', true); return; }
  if (d.watch) { const i = state.watchlist.indexOf(d.watch); i < 0 ? state.watchlist.push(d.watch) : state.watchlist.splice(i, 1); save(); render(); return; }
  if (d.range) { range = Number(d.range); render(); return; }
  if (d.side) { side = d.side; $('.trade-panel').outerHTML = renderTrade(); updateQuote(); return; }
  if (d.filter) { watchOnly = d.filter === 'watch'; render(); return; }
  if (d.journalFilter) { journalFilter = d.journalFilter; render(); return; }
  if (d.secretKey) return secretKey(d.secretKey);
  if (d.cancel) { const depositId = Number(d.cancel); openModal('提前解約定存？', '<div class="modal-copy">本金會退回可用現金，這筆定存不會產生利息。</div>', `<button class="button secondary" data-action="close">繼續存放</button><button class="button primary" data-action="cancel-deposit" data-deposit="${depositId}">退回本金</button>`); return; }
  switch (d.action) {
    case 'guide': showGuide(); break;
    case 'skip-intro': finishIntro(); break;
    case 'restart-intro': $('#modal').close(); introStep = 0; marketPane = 'quotes'; setView('market'); break;
    case 'competition-open':
      if (classroom.active) break;
      if (state.competition) { $('#modal').close(); setView('competition'); break; }
      if (savedGames.competition) { loadSoloGame('competition', { destination: 'competition' }); break; }
      openModal('單人競賽', '<div class="modal-copy">和趨勢交易員、價值投資員、波段交易員比賽。每位參賽者都有 100 萬元，60 個交易日後依總資產排名。一般單人進度會另外保留。</div>', '<button class="button secondary" data-action="close">取消</button><button class="button primary" data-action="competition-start">開始競賽</button>');
      break;
    case 'competition-start': loadSoloGame('competition', { destination: 'competition' }); break;
    case 'competition-leave': loadSoloGame('regular'); break;
    case 'more': openModal('更多', `<div class="more-links"><button class="button secondary" data-view="classroom">課堂</button>${classroom.role === 'teacher' ? '' : '<button class="button secondary" data-view="journal">投資紀錄</button><button class="button secondary" data-action="restart-intro">新手引導</button>'}<button class="button secondary" data-action="guide">遊戲指南</button>${classroom.active ? '' : `<button class="button secondary" data-action="competition-open">${state.competition ? '競賽排名' : savedGames.competition ? '繼續單人競賽' : '單人競賽'}</button><button class="button secondary" data-action="reset">${state.competition ? '開啟新一局競賽' : '開啟新的一局'}</button>`}</div>`); break;
    case 'close': $('#modal').close(); pendingOrder = null; break;
    case 'next': pause(); nextDay(); break;
    case 'auto': if (classroom.active) break; if (tradingClock.running) pause(); else if (!state.finished) tradingClock.start(); break;
    case 'order': showOrder(); break;
    case 'execute': try { if (!pendingOrder) return; const q = pendingOrder; if (classroom.active) await classroom.action({type:'trade',stock:q.id,side:q.side,qty:q.qty,expectedDay:q.day}); else trade(state, q.id, q.side, q.qty); pendingOrder = null; save(); $('#modal').close(); render(); notify(`已${q.side === 'buy' ? '買進' : '賣出'} ${money(q.qty)} 股${STOCKS.find(st => st.id === q.id).name}`, false, { view: 'portfolio', label: '查看投資組合' }); } catch (err) { $('#modal-error').textContent = err.message; } break;
    case 'cancel-deposit': if (await safeAction(() => { cancelDeposit(state, Number(d.deposit)); notify('定存已解約，本金退回可用現金。'); }, {type:'cancel',depositId:Number(d.deposit)})) $('#modal').close(); break;
    case 'portfolio': $('#modal').close(); setView('portfolio'); break;
    case 'intel': $('#modal').close(); setView('intel'); break;
    case 'coffee': openModal('一杯咖啡，一段耳語', `<div class="modal-copy">取得這段消息將從現金扣除 <strong>$3,000</strong>。匿名消息可能有誤，也可能已過時。要留下來聽聽嗎？</div>`, '<button class="button secondary" data-action="close">先離開</button><button class="button primary" data-action="buy-coffee">支付 $3,000</button>'); break;
    case 'buy-coffee': $('#modal').close(); foundClue('paid'); break;
    case 'logo-hint': countSecret('logo'); break;
    case 'result': showResult(); break;
    case 'export': exportJournal(); break;
    case 'reset': if (classroom.active) { notify('課堂紀錄由老師管理；可在課堂頁返回單人模式。'); break; } openModal('準備迎接新的市場？', '<div class="modal-copy">目前這局的進度將被取代，新的一局會重新給你 $1,000,000 與不同的價格波動。你可以先到投資紀錄匯出這次的決策。</div>', '<button class="button secondary" data-action="close">保留這一局</button><button class="button primary" data-action="confirm-reset">開始新的一局</button>'); break;
    case 'confirm-reset': if (classroom.active) break; loadSoloGame(soloMode, { restart: true }); notify('已建立新的一局。'); break;
  }
});
document.addEventListener('pointerdown', event => {
  const chart = $('#market-chart, #equity-chart');
  if (chart && !chart.contains(event.target)) chart.dispatchEvent(new Event('dismiss-chart'));
});
document.addEventListener('input', e => { if (e.target.id === 'quantity') updateQuote(); if (e.target.id === 'stock-search') { query = e.target.value; renderTable(); } });
document.addEventListener('change', e => {
  if (e.target.id === 'sector-filter') { sector = e.target.value; renderTable(); }
  if (e.target.id === 'report-company') { reportCompany = e.target.value; renderWithDrafts(); }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  if (['class-create-form','class-join-form'].includes(e.target.id)) { if(classroom.busy)return; classroom.busy=true; try { if(e.target.id==='class-create-form') await classroom.create($('#class-name').value); else await classroom.join($('#class-code').value,$('#class-student-name').value); } catch(err) { notify(err.message,true); } finally { classroom.busy=false; classroomStatus(); } return; }
  if (e.target.id === 'savings-form') { const op=e.submitter?.value||'save', amount=Number($('#savings-amount').value); await safeAction(() => { bank(state,op,amount); notify('操作已完成。'); }, {type:'bank',action:op,amount}); }
  if (e.target.id === 'fixed-form') { const amount=Number($('#fixed-amount').value),term=Number($('#fixed-term').value); await safeAction(() => { bank(state,'fixed',amount,term); notify('定存已建立，到期會自動入帳。'); }, {type:'bank',action:'fixed',amount,term}); }
  if (e.target.id === 'clue-form') { const code = $('#clue-code').value.trim().toUpperCase(); if (code === 'SOURCE-07') foundClue('source'); else notify('暗號還差一點。再看看你發現的線索？', true); }
});
document.addEventListener('keydown', e => { if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) || $('#modal').open) return; secretKey(e.key); });
document.addEventListener('focusin', e => { if (e.target.matches('input,select') && tradingClock.running) pause(); });
mobileMarket.addEventListener('change', () => { if (view === 'market') renderWithDrafts(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && tradingClock.running) pause(); });
window.addEventListener('pagehide', () => { pause(); save(); });
$('#modal').addEventListener('close', () => { pendingOrder = null; updateClockUI(); });
save(); render();
classroom.startPolling();
if (classroom.active) { view='classroom'; render(); classroom.refresh(); } else if (new URLSearchParams(location.search).has('room') || new URLSearchParams(location.search).has('classroom')) setView('classroom');
if (invalidSave) notify('先前的存檔無法讀取，已建立新的一局。', true);
else if (restored && state.day > 0 && !classroom.active) notify(`已恢復第 ${state.day} 日的投資進度。`);

function updateClassBanner() {
  const banner=$('#classroom-banner'); banner.hidden=!classroom.active || view==='classroom';
  if (!banner.hidden) banner.innerHTML=`<span>${esc(classroom.room?.name || '課堂')} · ${classroom.role==='teacher'?'教師檢視':esc(classroom.payload?.member?.name || '學生')} · ${classroom.connected?'由老師控制進度':'連線中斷，交易暫停'}</span><button class="text-button" data-view="classroom">課堂</button>`;
}
function renderWithDrafts() {
  const focus=document.activeElement?.id, values=[...document.querySelectorAll('#content input[id],#content select[id]')].map(el=>[el.id,el.value]);
  const expanded = new Set([...document.querySelectorAll('#content details[open]')].map(el => el.querySelector('summary')?.textContent));
  render(); for(const [id,value] of values) {const el=document.getElementById(id);if(el)el.value=value;}
  document.querySelectorAll('#content details').forEach(el => { if (expanded.has(el.querySelector('summary')?.textContent)) el.open = true; });
  if(focus && document.getElementById(focus)) document.getElementById(focus).focus({preventScroll:true});
  if(view==='market') updateQuote();
}
function applyClassroom(payload) {
  const key=classroom.session.role+':'+classroom.session.code+':'+(classroom.session.id||'');
  const watch=state.watchlist; state=payload.game; state.watchlist=watch||state.watchlist;
  pause(); if(activeClassKey!==key) {activeClassKey=key;view='classroom';selectedStudent='';}
  if(pendingOrder && pendingOrder.day!==state.day && $('#modal-error')) $('#modal-error').textContent='交易日已更新，請關閉後依新報價重新確認。';
  renderWithDrafts();
}
function classroomStatus(tick=false) { updateClockUI(); if(tick)return; updateSaveStatus(); updateClassBanner(); if(view==='classroom') renderWithDrafts(); else if(view==='market') updateQuote(); }
