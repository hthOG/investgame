import { $, money } from './ui.js';
import { INITIAL_CASH, STOCKS } from './engine.js';
import { movingAverage } from './technical.js';
let chartInspection = null;
let equityInspection = null;
let equityObserver;

export function chartSvg(state, selected, range, mobile) {
  const full = state.market[selected].history,
    history = full.slice(-range),
    offset = full.length - history.length;
  const averages = [
    [5, '#275c48'],
    [10, '#ab601f'],
    [20, '#7450a0'],
  ].map(([period, color]) => ({ period, color, values: movingAverage(full, period).slice(offset) }));
  const w = mobile ? 400 : window.innerWidth < 1400 ? 550 : 650,
    h = 280,
    left = 9,
    right = 58,
    top = 20,
    bottom = 86,
    plotW = w - left - right,
    plotH = h - top - bottom;
  const maValues = averages.flatMap((a) => a.values).filter((v) => v !== null);
  const low = Math.min(...history.map((c) => c.low), ...maValues) * 0.989,
    high = Math.max(...history.map((c) => c.high), ...maValues) * 1.011,
    scale = high - low || 1;
  const x = (i) => left + ((i + 0.5) / history.length) * plotW,
    y = (p) => top + ((high - p) / scale) * plotH;
  let svg = `<svg class="price-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${STOCKS.find((st) => st.id === selected).name}，最近 ${history.length} 日 K 線。">`;
  for (let i = 0; i < 5; i++) {
    const posY = top + (i / 4) * plotH,
      p = high - (i / 4) * scale;
    svg += `<path d="M${left} ${posY}H${w - right}" stroke="#d8ddd5" stroke-dasharray="3 5"/><text x="${w - right + 12}" y="${posY + 4}" fill="#58655d" font-size="12" class="chart-number">${p.toFixed(2)}</text>`;
  }
  const cw = Math.min(9, (plotW / history.length) * 0.55);
  history.forEach((c, i) => {
    const color = c.close >= c.open ? '#b7423b' : '#24705b';
    const xPos = x(i),
      closeY = y(c.close);
    svg += `<g data-candle-x="${xPos}" data-close-y="${closeY}"><path d="M${xPos} ${y(c.high)}V${y(c.low)}" stroke="${color}" stroke-width="1"/><rect x="${xPos - cw / 2}" y="${Math.min(y(c.open), closeY)}" width="${cw}" height="${Math.max(1, Math.abs(y(c.open) - closeY))}" fill="${color}" rx=".6"/></g>`;
  });
  averages.forEach((a) => {
    const points = a.values.map((v, i) => (v === null ? null : `${x(i)},${y(v)}`)).filter(Boolean);
    if (points.length)
      svg += `<polyline data-ma="${a.period}" points="${points.join(' ')}" fill="none" stroke="${a.color}" stroke-width="1.25" stroke-linejoin="round"/>`;
  });
  svg += `<path d="M${left} ${h - 72}H${w - right}" stroke="#d8ddd5"/><text x="${left}" y="${h - 59}" fill="#58655d" font-size="9">成交量</text>`;
  const maxVol = Math.max(...history.map((c) => c.volume));
  history.forEach((c, i) => {
    const vh = (c.volume / maxVol) * 35;
    svg += `<rect x="${x(i) - 2}" y="${h - 25 - vh}" width="4" height="${vh}" fill="${c.close >= c.open ? '#aa6863' : '#548c74'}"></rect>`;
  });
  [0, 0.25, 0.5, 0.75, 1].forEach((t) => {
    const c = history[Math.round(t * (history.length - 1))];
    svg += `<text x="${x(Math.round(t * (history.length - 1)))}" y="${h - 3}" text-anchor="middle" fill="#58655d" font-size="9">${c.day < 0 ? `前 ${Math.abs(c.day)} 日` : c.day === 0 ? '準備日' : `第 ${c.day} 日`}</text>`;
  });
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
export function bindCandleInspection(state, selected, range) {
  const wrap = $('#market-chart');
  const svg = wrap.querySelector('svg');
  const hit = svg.querySelector('.candle-hit-area');
  const marker = svg.querySelector('.candle-marker');
  const line = marker.querySelector('line'),
    dot = marker.querySelector('circle');
  const positions = [...svg.querySelectorAll('[data-candle-x]')];
  const candles = state.market[selected].history.slice(-range);
  const tip = wrap.querySelector('.candle-tooltip');
  const dayLabel = tip.querySelector('strong');
  const priceLabels = tip.querySelectorAll('dd');
  const live = wrap.querySelector('[aria-live]');
  const limits = Object.fromEntries(
    ['x', 'y', 'width', 'height'].map((name) => [name, Number(hit.getAttribute(name))]),
  );
  const stockId = selected;
  let activeIndex = -1;

  function show(index, input) {
    const candle = candles[index],
      position = positions[index];
    if (!candle || !position) return;
    if (index !== activeIndex || chartInspection?.input !== input) {
      const date =
        candle.day > 0
          ? `第 ${candle.day} 交易日`
          : candle.day === 0
            ? '準備日'
            : `開局前第 ${Math.abs(candle.day)} 個交易日`;
      dayLabel.textContent = date;
      const prices = [candle.open, candle.high, candle.low, candle.close].map((price) =>
        money(price, 2),
      );
      prices.forEach((price, i) => {
        priceLabels[i].textContent = price;
      });
      tip.classList.toggle('tip-right', index < candles.length / 2);
      if (input === 'keyboard')
        live.textContent = `${date}，開 ${prices[0]}，高 ${prices[1]}，低 ${prices[2]}，收 ${prices[3]} 元`;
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
    if (
      p.x < limits.x ||
      p.x > limits.x + limits.width ||
      p.y < limits.y ||
      p.y > limits.y + limits.height
    ) {
      if (event.pointerType === 'mouse' && chartInspection?.input === 'mouse') clear();
      return;
    }
    const index = Math.min(
      candles.length - 1,
      Math.floor(((p.x - limits.x) / limits.width) * candles.length),
    );
    show(index, event.pointerType === 'mouse' ? 'mouse' : 'touch');
  }

  svg.addEventListener('pointerdown', pointAt);
  svg.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' || event.buttons === 1) pointAt(event);
  });
  svg.addEventListener('pointerleave', () => {
    if (chartInspection?.input === 'mouse') clear();
  });
  svg.addEventListener('pointercancel', () => {
    if (chartInspection?.input === 'touch') clear();
  });
  wrap.addEventListener('focus', () => {
    if (activeIndex < 0 && wrap.matches(':focus-visible')) show(candles.length - 1, 'keyboard');
  });
  wrap.addEventListener('blur', () => {
    if (chartInspection?.input === 'keyboard') clear();
  });
  wrap.addEventListener('keydown', (event) => {
    const key = event.key;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (key === 'Escape') return clear();
    const current = activeIndex < 0 ? candles.length - 1 : activeIndex;
    const next =
      key === 'Home' ? 0 : key === 'End' ? candles.length - 1 : current + (key === 'ArrowLeft' ? -1 : 1);
    show(Math.max(0, Math.min(candles.length - 1, next)), 'keyboard');
  });

  wrap.addEventListener('dismiss-chart', clear);
  if (chartInspection?.stockId === stockId) {
    const index = candles.findIndex((candle) => candle.day === chartInspection.day);
    if (index >= 0) show(index, chartInspection.input);
    else chartInspection = null;
  }
}
export function chartLegend(state, selected) {
  const history = state.market[selected].history;
  return (
    `<div class="indicator-legend" aria-label="技術指標">${[
      [5, '#275c48'],
      [10, '#ab601f'],
      [20, '#7450a0'],
    ]
      .map(
        ([period, color]) =>
          `<span style="color:${color}">MA${period} <b>${money(movingAverage(history, period).at(-1), 2)}</b></span>`,
      )
      .join('')}` + `<span class="volume-label">量 ${money(history.at(-1).volume)} 股</span></div>`
  );
}
function equityChart(state, width) {
  const values = state.equity,
    last = values.length - 1;
  const height = width < 560 ? 206 : 252;
  const smallest = Math.min(...values, INITIAL_CASH),
    largest = Math.max(...values, INITIAL_CASH);
  const padding = Math.max((largest - smallest) * 0.08, 500);
  const target = (largest - smallest + 2 * padding) / 4;
  const order = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * order >= target) * order;
  const lower = Math.max(0, Math.floor((smallest - padding) / step) * step);
  const upper = Math.ceil((largest + padding) / step) * step;
  const ticks = Array.from(
    { length: Math.round((upper - lower) / step) + 1 },
    (_, i) => lower + i * step,
  );
  const decimals =
    step >= 10000 && step % 10000 === 0
      ? 0
      : step >= 1000 && step % 1000 === 0
        ? 1
        : step >= 100 && step % 100 === 0
          ? 2
          : 3;
  const formatAxis = (value) => money(value / 10000, decimals);
  const left = Math.max(52, Math.max(...ticks.map((tick) => formatAxis(tick).length)) * 8 + 12);
  const right = width - 24,
    top = 25,
    bottom = height - 30;
  const x = (day) => left + (day / Math.max(last, 1)) * (right - left);
  const y = (value) => bottom - ((value - lower) / (upper - lower)) * (bottom - top);
  const axes = ticks.map((tick) => {
    const yy = y(tick);
    return `<line class="equity-grid" x1="${left}" x2="${right}" y1="${yy}" y2="${yy}"/><text x="${left - 9}" y="${yy}" text-anchor="end" dominant-baseline="middle">${formatAxis(tick)}</text>`;
  });
  const tickCount = Math.min(last + 1, Math.max(2, Math.min(8, Math.floor((right - left) / 65) + 1)));
  const dayTicks = Array.from({ length: tickCount }, (_, i) =>
    Math.round((i / Math.max(tickCount - 1, 1)) * last),
  );
  const points = values.map((value, day) => ({ x: x(day), y: y(value) }));
  const svg =
    `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${last ? `準備日至第 ${last} 交易日` : '準備日'}的總資產，最新 ${money(values.at(-1), 2)} 元">
    <text x="${left}" y="12">總資產（萬元）</text>
    ${axes.join('')}
    ` +
    `<path class="equity-axes" d="M${left} ${top}V${bottom}H${right}"/>
    ${dayTicks.map((day) => `<text x="${x(day)}" y="${bottom + 23}" text-anchor="middle">${day === 0 ? '準備日' : `第 ${day} 日`}</text>`).join('')}
    <polyline class="equity-line" points="${points.map((point) => `${point.x},${point.y}`).join(' ')}"/>
    ${last <= 10 ? values.map((value, day) => `<circle class="equity-dot" cx="${x(day)}" cy="${y(value)}" r="${day === last ? 4 : 2.5}"/>`).join('') : `<circle class="equity-dot" cx="${x(last)}" cy="${y(values.at(-1))}" r="4"/>`}
    <g class="equity-marker" visibility="hidden" aria-hidden="true">
      <line y1="${top}" y2="${bottom}"/><circle r="4"/>
    </g>
    <rect class="equity-hit-area" x="${left - 7}" y="${top}" width="${right - left + 14}" height="${bottom - top}" fill="transparent" aria-hidden="true"/>
  </svg>`;
  return { svg, values, points, left, right, top, bottom };
}
export function mountEquityChart(state) {
  const container = $('.equity-plot');
  if (!container) return;
  container.id = 'equity-chart';
  container.tabIndex = 0;
  container.setAttribute('role', 'region');
  container.setAttribute('aria-label', '資產走勢');
  container.setAttribute('aria-describedby', 'equity-help');
  container.innerHTML =
    `<div class="equity-graphic"></div>
    <div class="equity-tooltip" hidden aria-hidden="true">` +
    `<strong></strong><dl><dt>總資產</dt><dd></dd></dl></div>
    <span id="equity-help" class="sr-only">用滑鼠指向或手指點選，也可用左右方向鍵查看各交易日。</span>
    ` +
    `<span class="sr-only" aria-live="polite"></span>`;
  const graphic = container.querySelector('.equity-graphic');
  const tip = container.querySelector('.equity-tooltip');
  const dayLabel = tip.querySelector('strong'),
    totalLabel = tip.querySelector('dd');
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
  graphic.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' || event.buttons === 1) pointAt(event);
  });
  graphic.addEventListener('pointerleave', () => {
    if (equityInspection?.input === 'mouse') clear();
  });
  graphic.addEventListener('pointercancel', () => {
    if (equityInspection?.input === 'touch') clear();
  });
  container.addEventListener('focus', () => {
    if (chart && container.matches(':focus-visible'))
      show(equityInspection?.day ?? chart.values.length - 1, 'keyboard');
  });
  container.addEventListener('blur', () => {
    if (equityInspection?.input === 'keyboard') clear();
  });
  container.addEventListener('keydown', (event) => {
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
      chart = equityChart(state, width);
      graphic.innerHTML = chart.svg;
      svg = graphic.querySelector('svg');
      marker = svg.querySelector('.equity-marker');
      line = marker.querySelector('line');
      dot = marker.querySelector('circle');
      if (equityInspection && chart.points[equityInspection.day])
        show(equityInspection.day, equityInspection.input);
      else clear();
    }
  };
  update();
  equityObserver = new ResizeObserver(update);
  equityObserver.observe(container);
}
export function disconnectEquityChart(keepSelection = false) {
  equityObserver?.disconnect();
  equityObserver = undefined;
  if (!keepSelection) equityInspection = null;
}
export function resetCharts() {
  chartInspection = null;
  disconnectEquityChart();
}
