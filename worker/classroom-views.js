import { DAY_DURATION_MS } from '../dist/clock.js';
import { news, totalAssets, publicScenarioFor, STOCKS, INITIAL_CASH } from '../dist/engine.js';

// 僅在回傳給瀏覽器時移除未公開的市場資訊，保留資料庫中的完整狀態。
export function visibleGame(game) {
  const copy = structuredClone(game);
  delete copy.seed;
  delete copy.rng;
  Object.values(copy.market).forEach((m) => delete m.technical);
  copy.scenarioView = publicScenarioFor(game);
  return copy;
}
export function roomSnapshot(room, now) {
  return {
    code: room.code,
    name: room.name,
    day: room.game.day,
    status: room.status,
    nextAt: room.nextAt,
    remainingMs: room.remainingMs,
    durationMs: DAY_DURATION_MS,
    revision: room.revision,
    serverNow: now,
  };
}
export function memberSnapshot(member, now) {
  const s = member.game,
    assets = totalAssets(s);
  return {
    id: member.id,
    name: member.name,
    day: s.day,
    joinDay: member.joinDay,
    lastSeen: member.lastSeen,
    online: now - member.lastSeen < 15000,
    totalAssets: assets,
    returnPercent: (assets / INITIAL_CASH - 1) * 100,
    cash: s.cash,
    savings: s.savings,
    fixed: s.deposits.reduce((a, d) => a + d.amount, 0),
    trades: s.trades,
    holdings: STOCKS.filter((st) => s.holdings[st.id]).map((st) => {
      const h = s.holdings[st.id],
        price = s.market[st.id].price;
      return {
        id: st.id,
        name: st.name,
        qty: h.qty,
        cost: h.cost,
        price,
        value: Math.round(price * h.qty * 100) / 100,
      };
    }),
  };
}

// 觀眾只收到報價、歷史行情和公開新聞，不建立參賽者帳戶。
export function spectatorSnapshot(room, now) {
  const { day, finished, market } = room.game;
  const quotes = Object.fromEntries(
    Object.entries(market).map(([id, { price, history }]) => [id, { price, history }]),
  );
  return {
    room: roomSnapshot(room, now),
    game: { day, finished, market: quotes },
    news: news(room.game),
  };
}
