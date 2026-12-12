export const $ = (s) => document.querySelector(s);
// 行情表與房主名冊會重複格式化數字，依小數位數重用格式器。
const formats = new Map();
export function money(value, digits = 0) {
  if (!formats.has(digits)) {
    formats.set(
      digits,
      new Intl.NumberFormat('en-US', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
    );
  }
  return formats.get(digits).format(Number(value));
}
export const percent = (n) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
export const signClass = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : 'neutral');
export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const iconPaths = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
  wallet:
    '<path d="M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h15v11H6a3 3 0 0 1-3-3V6"/><path d="M21 12h-5v5h5"/><path d="M17 14.5h.1"/>',
  bank: '<path d="m3 8 9-5 9 5H3Zm0 13h18M5 10v8m7-8v8m7-8v8"/>',
  news: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M7 8h10M7 12h4m3 0h3M7 16h4m3 0h3"/>',
  spy: '<path d="M3 10h18M6 10l2-6h8l2 6M4 15h6v4H4zm10 0h6v4h-6M10 16h4"/>',
  journal: '<path d="M6 3h14v18H6a3 3 0 0 1 0-6h14M6 3a3 3 0 0 0-3 3v12M9 7h7m-7 4h5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 8.5a2.5 2.5 0 0 1 5 .5c0 2-2.5 2-2.5 4m0 3h.01"/>',
  refresh:
    '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.3 6a8 8 0 0 1 13.3 4M4.4 14A8 8 0 0 0 17.7 18"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  chart: '<path d="M3 3v18h18M6 15l4-5 4 2 6-7"/>',
  coins:
    '<ellipse cx="9" cy="6" rx="6" ry="3"/><path d="M3 6v5c0 1.7 2.7 3 6 3 1 0 2-.1 3-.4M3 11v5c0 1.7 2.7 3 6 3 1 0 2-.1 3-.4"/><ellipse cx="17" cy="12" rx="4" ry="2"/><path d="M13 12v7c0 1.1 1.8 2 4 2s4-.9 4-2v-7m-8 4c0 1.1 1.8 2 4 2s4-.9 4-2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
  play: '<path d="m8 5 11 7-11 7V5Z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/>',
  key: '<circle cx="8" cy="8" r="5"/><path d="m12 12 9 9m-5-5 3-3m-6 0 3-3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  game: '<path d="M7 7h10c3 0 6 12 3 13-2 1-5-4-6-4h-4c-1 0-4 5-6 4-3-1 0-13 3-13Z"/><path d="M7 10v5m-2-2.5h4m7-1h.01m2 2h.01"/>',
  coffee:
    '<path d="M4 8h13v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm13 1h2a3 3 0 0 1 0 6h-2M7 3v2m4-2v2m4-2v2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
};
export const icon = (name, cls = '') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.chart}</svg>`;
export function stockSymbol(st) {
  return `<span class="stock-symbol" style="background:${st.color}">${st.short}</span>`;
}
export function drawSpark(values, positive = true, width = 100, height = 35) {
  const min = Math.min(...values),
    max = Math.max(...values),
    scale = max - min || 1;
  const points = values
    .map(
      (v, i) =>
        `${((i / Math.max(values.length - 1, 1)) * width).toFixed(1)},${(height - 3 - ((v - min) / scale) * (height - 6)).toFixed(1)}`,
    )
    .join(' ');
  return `<svg viewBox="0 0 ${width} ${height}" class="mini-chart" aria-hidden="true"><polyline points="${points}" stroke="${positive ? '#b7423b' : '#24705b'}" fill="none" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}
