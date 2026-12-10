// Teaching scenarios, not forecasts: the latent structures are never shown as signals.
export const PATTERN_KEYS = ['doubleBottom', 'doubleTop', 'headShoulders', 'inverseHeadShoulders', 'uptrend', 'downtrend', 'rangeBreakout', 'failedBreakout'];
const BOTTOM = [[0, 0], [.2, -1], [.4, -.28], [.62, -.94], [.77, -.12], [.85, .28], [.92, -.08], [1, .65]];
const SHOULDERS = [[0, 0], [.15, .62], [.27, .08], [.43, 1], [.55, .08], [.7, .6], [.81, -.15], [.9, .04], [1, -.6]];
const TREND = [[0, 0], [.18, .55], [.3, .26], [.52, 1.05], [.65, .68], [.83, 1.52], [1, 1.3]];
const RANGE = [[0, 0], [.14, .28], [.28, -.18], [.43, .26], [.56, -.16], [.68, .28], [.79, .72], [.89, .26], [1, 1.05]];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round = v => Math.round(v * 100) / 100;
function curve(points, t) {
  const i = points.findIndex(p => p[0] >= t);
  if (i <= 0) return points[Math.max(i, 0)][1];
  const a = points[i - 1], b = points[i], fraction = (t - a[0]) / (b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * fraction;
}
export function createTechnicalState(rng, stock, price, kind, initial = false, { natural = false } = {}) {
  kind ||= PATTERN_KEYS[Math.floor(rng() * PATTERN_KEYS.length)];
  let anchors, direction = 1;
  if (kind === 'doubleBottom' || kind === 'doubleTop') { anchors = BOTTOM; direction = kind === 'doubleBottom' ? 1 : -1; }
  else if (kind === 'headShoulders' || kind === 'inverseHeadShoulders') { anchors = SHOULDERS; direction = kind === 'headShoulders' ? 1 : -1; }
  else if (kind === 'uptrend' || kind === 'downtrend') { anchors = TREND; direction = kind === 'uptrend' ? 1 : -1; }
  else { anchors = RANGE; direction = rng() < .5 ? -1 : 1; }
  anchors = anchors.map(([t, level]) => [t, level * direction]);
  // A recognizable setup can still fail after an apparent breakout.
  const failed = kind === 'failedBreakout' || (!['uptrend', 'downtrend', 'rangeBreakout'].includes(kind) && rng() < .24);
  if (failed) {
    const last = anchors.length - 1, finalDirection = Math.sign(anchors[last][1] - anchors[last - 2][1]) || direction;
    anchors[last - 1][1] = anchors[last - 2][1] - finalDirection * .22;
    anchors[last][1] = anchors[last - 2][1] - finalDirection * .75;
  }
  // Vary trough/peak heights while retaining the broad shape.
  anchors = anchors.map(([t, level], i) => [t, i === 0 ? 0 : level + (rng() - .5) * .07]);
  return { version: natural ? 2 : 1, kind, step: 0, length: initial ? 36 + Math.floor(rng() * 7) : 28 + Math.floor(rng() * 9), origin: Math.log(price), amplitude: (.055 + stock.risk * .025) * (.85 + rng() * .3) * (natural ? .78 : 1), noise: 0, baseVolume: Math.round((stock.etf ? 15000 : 7000) * (.8 + rng() * .7)), anchors, failed };
}
export function validTechnicalState(t) {
  return !!t && [1, 2].includes(t.version) && PATTERN_KEYS.includes(t.kind) && Number.isInteger(t.step) && Number.isInteger(t.length) && t.length >= 28 && t.length <= 42 && t.step >= 0 && t.step <= t.length && ['origin', 'amplitude', 'noise', 'baseVolume'].every(k => Number.isFinite(t[k])) && t.amplitude > 0 && t.amplitude < .3 && t.baseVolume > 0 && Array.isArray(t.anchors) && t.anchors.length >= 4 && t.anchors.length <= 12 && t.anchors.every((p, i, arr) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && p[0] >= 0 && p[0] <= 1 && Math.abs(p[1]) < 4 && (i === 0 ? p[0] === 0 && p[1] === 0 : p[0] > arr[i - 1][0])) && t.anchors.at(-1)[0] === 1;
}
export function nextTechnicalCandle(rng, market, stock, { day, event = 0, earnings = false, sentiment = 0 } = {}) {
  let t = market.technical;
  if (!t || t.step >= t.length) {
    let kind = PATTERN_KEYS[Math.floor(rng() * PATTERN_KEYS.length)];
    if (kind === t?.kind) kind = PATTERN_KEYS[(PATTERN_KEYS.indexOf(kind) + 1) % PATTERN_KEYS.length];
    market.technical = t = createTechnicalState(rng, stock, market.price, kind, false, { natural: t?.version === 2 });
  }
  const previous = market.price, before = t.step / t.length;
  const progress = ++t.step / t.length;
  const target = t.origin + curve(t.anchors, progress) * t.amplitude;
  const slope = (curve(t.anchors, progress) - curve(t.anchors, before)) * t.amplitude;
  const lastNoise = t.noise;
  const natural = t.version === 2;
  t.noise = clamp(lastNoise * (natural ? .55 : .45) + (rng() - .5) * (natural ? .012 : .006) * Math.sqrt(stock.risk), -.012, .012);
  const pull = clamp((target - Math.log(previous)) * (natural ? .12 : .17), -.006, .006);
  const technicalReturn = clamp(slope * (natural ? .7 : .85) + pull + (t.noise - lastNoise) + sentiment, -.045, .045);
  const change = clamp(technicalReturn + event, -.20, .20);
  const close = round(Math.max(2, previous * (1 + change)));
  let openingOffset = (rng() - .5) * (natural ? .009 : .0025) * Math.sqrt(stock.risk);
  if (natural) {
    // Sometimes the next open interacts with the preceding body. The close still
    // follows the market path, so a setup can complete, fail, or remain ambiguous.
    const setup = rng(), placement = rng(), prior = market.history.at(-1);
    if (prior && setup < .09) {
      const body = Math.abs(prior.close - prior.open) / previous;
      const direction = Math.sign(prior.close - prior.open) || 1;
      const shift = setup < .035 ? -direction * body * (.2 + placement * .6)
        : setup < .065 ? -direction * body * (1.05 + placement * .3)
        : direction * (.004 + placement * .01) * Math.sqrt(stock.risk);
      openingOffset = clamp(shift, -.025, .025);
    }
  }
  const open = round(Math.max(2, previous * (1 + openingOffset + event * .55)));
  const wick = .002 + rng() * .004 * Math.sqrt(stock.risk);
  let high = round(Math.max(open, close) * (1 + wick)), low = round(Math.max(.01, Math.min(open, close) * (1 - wick)));
  // At a pivot, occasionally show rejection through a longer wick.
  for (let i = 1; i < t.anchors.length - 1; i++) {
    const a = t.anchors[i];
    if (Math.abs(progress - a[0]) > 1 / t.length) continue;
    const valley = a[1] < t.anchors[i - 1][1] && a[1] < t.anchors[i + 1][1];
    const peak = a[1] > t.anchors[i - 1][1] && a[1] > t.anchors[i + 1][1];
    if (rng() < (natural ? .28 : .68)) { if (valley) low = round(Math.min(low, Math.min(open, close) * (1 - wick * 2.7))); if (peak) high = round(Math.max(high, Math.max(open, close) * (1 + wick * 2.7))); }
  }
  const recent = market.history.slice(-20), recentHigh = Math.max(...recent.map(c => c.close)), recentLow = Math.min(...recent.map(c => c.close));
  const breakout = recent.length >= 10 && (close > recentHigh * 1.003 || close < recentLow * .997);
  const secondTest = ['doubleBottom', 'doubleTop'].includes(t.kind) && progress >= .54 && progress <= .66;
  const activity = (Math.abs(slope) < .002 ? (natural ? .86 : .72) : 1) * (secondTest ? (natural ? .85 : .67) : 1) * (breakout ? (natural ? 1.35 : 1.65) : 1) * (event ? (earnings ? 3.2 : 2.7) : 1);
  const volume = Math.max(100, Math.round(t.baseVolume * activity * (.86 + rng() * .28) * (1 + Math.abs(change) * 8)));
  // News reprices the structural baseline, rather than mechanically reverting the gap next day.
  if (event) t.origin += Math.log1p(event);
  market.price = close;
  return { day, open, close, high, low, volume };
}
export function movingAverage(history, period) {
  let total = 0;
  return history.map((c, i) => { total += c.close; if (i >= period) total -= history[i - period].close; return i + 1 >= period ? total / period : null; });
}
