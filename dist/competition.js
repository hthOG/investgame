// Computer accounts use the same closing prices and transaction quotes as the player.
// Their rules only inspect the price history and reports available on the current day.
const STARTING_CASH = 1_000_000;
const MAX_SHARES = 10_000_000;
const MAX_POSITIONS = 4;
const round = value => Math.round(value * 100) / 100;

const STRATEGIES = [
  { id: 'trend', name: '趨勢交易員', target: .20, sectorCap: .32, cashReserve: .22 },
  { id: 'value', name: '價值投資員', target: .18, sectorCap: .30, cashReserve: .24 },
  { id: 'swing', name: '波段交易員', target: .15, sectorCap: .25, cashReserve: .35 },
];

export function createCompetition() {
  return {
    version: 1,
    lastDay: -1,
    opponents: STRATEGIES.map(({ id, name }) => ({
      id, name,
      cash: STARTING_CASH,
      holdings: {},
      fees: 0,
      trades: 0,
      lastAction: '觀察市場',
      lastTradeDay: -1,
    })),
  };
}

function accountValue(account, market) {
  return round(account.cash + Object.entries(account.holdings).reduce((sum, [id, holding]) =>
    sum + holding.qty * market[id].price, 0));
}

function metrics(market) {
  const closes = market.history.map(candle => candle.close);
  const current = closes.at(-1);
  const average = count => {
    const recent = closes.slice(-count);
    return recent.reduce((sum, close) => sum + close, 0) / recent.length;
  };
  return {
    current,
    ma5: average(5),
    ma10: average(10),
    ma20: average(20),
    return1: current / closes.at(-2) - 1,
    return5: current / closes.at(-6) - 1,
    return20: current / closes.at(-21) - 1,
  };
}

function reportAtDay(game, report) {
  if (!report) return null;
  const isNewRelease = report.day >= (game.financialsFrom ?? game.day + 1);
  return isNewRelease && game.day >= report.day ? report.current : report.previous;
}

function rankCandidates(strategy, signals) {
  const candidates = signals.map(({ stock, price, financial }) => {
    if (strategy === 'trend') {
      if (price.ma5 < price.ma20 * .99 || price.current < price.ma10 * .99 || price.return5 < -.008) return null;
      const confirmed = price.ma5 > price.ma20 && price.current > price.ma10 && price.return5 >= .012;
      return { stock, score: price.return5 * .65 + price.return20 * .35, strength: confirmed ? 1 : .55 };
    }
    if (strategy === 'value') {
      if (!financial || financial.eps <= 0 || financial.equity <= 0 || financial.freeCash <= 0 ||
          price.current > price.ma20 * 1.04 || price.return5 < -.065) return null;
      const yieldScore = financial.eps * 4 / price.current;
      const cashFlowMargin = financial.freeCash / Math.max(1, financial.revenue);
      const score = yieldScore + Math.min(.06, cashFlowMargin * .4) - Math.max(0, price.return20) * .15;
      return { stock, score, strength: price.current <= price.ma20 && cashFlowMargin >= .025 ? 1 : .7 };
    }
    const discount = 1 - price.current / price.ma10;
    if (discount < -.002 || price.return1 < -.014 || price.return5 > .004) return null;
    const rebound = price.return1 >= 0 && price.return5 <= -.008;
    return { stock, score: discount + Math.max(0, price.return1), strength: rebound ? 1 : .6 };
  });
  return candidates.filter(Boolean).sort((a, b) => b.score - a.score || a.stock.id.localeCompare(b.stock.id));
}

function shouldSell(strategy, holding, { price, financial }) {
  const profit = price.current * holding.qty / holding.cost - 1;
  if (strategy === 'trend') return profit < -.08 || (price.current < price.ma10 * .985 && price.ma5 < price.ma10);
  if (strategy === 'value') return financial?.eps < 0 || profit < -.12 || (profit > .12 && price.return5 < 0);
  return profit < -.065 || profit > .045 || (profit > .01 && price.current >= price.ma10);
}

function executeOrder(opponent, order) {
  const holding = opponent.holdings[order.id] ?? { qty: 0, cost: 0 };
  const buy = order.side === 'buy';
  const cash = round(opponent.cash + (buy ? -order.total : order.total));
  if (cash < 0) return false;
  const qty = holding.qty + (buy ? order.qty : -order.qty);
  if (qty) {
    const cost = buy ? holding.cost + order.total : holding.cost * (qty / holding.qty);
    opponent.holdings[order.id] = { qty, cost: round(cost) };
  } else {
    delete opponent.holdings[order.id];
  }
  opponent.cash = cash;
  opponent.fees = round(opponent.fees + order.fee + order.tax);
  opponent.trades++;
  return true;
}

export function advanceCompetition(game, { stocks, quote, maxBuy, reports }) {
  const competition = game.competition;
  if (!competition || game.day >= 60 || game.day <= competition.lastDay) return;
  const signals = stocks.map(stock => ({
    stock, price: metrics(game.market[stock.id]), financial: reportAtDay(game, reports?.[stock.id]),
  }));
  for (const [index, opponent] of competition.opponents.entries()) {
    const strategy = STRATEGIES[index];
    const actions = [], sold = new Set();
    const date = game.day ? `第 ${game.day} 日` : '準備日';
    const placeOrder = (stock, side, qty) => {
      if (!executeOrder(opponent, quote(game, stock.id, side, qty))) return false;
      actions.push(`${date} · ${side === 'buy' ? '買進' : '賣出'} ${stock.name} ${qty.toLocaleString('en-US')} 股`);
      return true;
    };
    const equity = accountValue(opponent, game.market);
    for (const signal of signals) {
      const { stock, price } = signal;
      const holding = opponent.holdings[stock.id];
      if (!holding) continue;
      const overweight = holding.qty * price.current > equity * (strategy.target + .04);
      const qty = shouldSell(strategy.id, holding, signal) ? holding.qty
        : overweight ? Math.ceil(holding.qty - equity * strategy.target / price.current) : 0;
      if (qty && placeOrder(stock, 'sell', qty)) sold.add(stock.id);
    }

    const buyingEquity = accountValue(opponent, game.market);
    const buyList = rankCandidates(strategy.id, signals).filter(({ stock }) => !sold.has(stock.id));
    for (const [rank, { stock, strength }] of buyList.entries()) {
      const holding = opponent.holdings[stock.id];
      if (!holding && Object.keys(opponent.holdings).length >= MAX_POSITIONS) continue;
      const price = game.market[stock.id].price;
      const sectorValue = stocks.filter(item => item.sector === stock.sector).reduce((value, item) =>
        value + (opponent.holdings[item.id]?.qty ?? 0) * game.market[item.id].price, 0);
      // Allocate smaller positions when the signal is weaker or ranks lower.
      const target = buyingEquity * strategy.target * strength * Math.max(.7, 1 - rank * .08);
      const budget = Math.min(target - (holding?.qty ?? 0) * price,
        buyingEquity * strategy.sectorCap - sectorValue, opponent.cash - buyingEquity * strategy.cashReserve);
      // Small weight changes are cheaper to leave alone than to trade each day.
      if (budget < Math.max(100, buyingEquity * .035)) continue;
      const qty = Math.min(MAX_SHARES - (holding?.qty ?? 0), maxBuy({ cash: budget, market: game.market }, stock.id));
      if (qty > 0) placeOrder(stock, 'buy', qty);
    }
    if (actions.length) {
      opponent.lastTradeDay = game.day;
      opponent.lastAction = actions.join('\n');
    }
  }
  competition.lastDay = game.day;
}

export function competitionStandings(game, totalAssets) {
  if (!game.competition) return [];
  const playerAssets = totalAssets(game);
  const player = {
    id: 'player', name: '你', assets: playerAssets,
    returnRate: (playerAssets / STARTING_CASH - 1) * 100,
    cash: game.cash, holdings: game.holdings, lastAction: '', isPlayer: true,
  };
  const opponents = game.competition.opponents.map(opponent => {
    const assets = accountValue(opponent, game.market);
    return {
      id: opponent.id, name: opponent.name,
      assets, returnRate: (assets / STARTING_CASH - 1) * 100,
      cash: opponent.cash, holdings: opponent.holdings, lastAction: opponent.lastAction, isPlayer: false,
    };
  });
  return [player, ...opponents].sort((a, b) => b.assets - a.assets || a.id.localeCompare(b.id));
}

export function validCompetition(competition, day, market) {
  if (!competition || competition.version !== 1 || !Number.isInteger(competition.lastDay) ||
      competition.lastDay < -1 || competition.lastDay > Math.min(day, 59) ||
      !Array.isArray(competition.opponents) || competition.opponents.length !== STRATEGIES.length) return false;
  return competition.opponents.every((opponent, index) => {
    const strategy = STRATEGIES[index];
    return opponent && opponent.id === strategy.id && opponent.name === strategy.name &&
      Number.isFinite(opponent.cash) && opponent.cash >= 0 &&
      Number.isFinite(opponent.fees) && opponent.fees >= 0 && Number.isInteger(opponent.trades) &&
      opponent.trades >= 0 && opponent.trades <= (competition.lastDay + 1) * MAX_POSITIONS * 2 &&
      Number.isInteger(opponent.lastTradeDay) && opponent.lastTradeDay >= -1 &&
      opponent.lastTradeDay <= competition.lastDay && typeof opponent.lastAction === 'string' && opponent.lastAction.length <= 512 &&
      opponent.holdings && typeof opponent.holdings === 'object' && !Array.isArray(opponent.holdings) &&
      Object.keys(opponent.holdings).length <= MAX_POSITIONS &&
      Object.entries(opponent.holdings).every(([id, holding]) =>
        /^\d{4}$/.test(id) && (!market || Object.hasOwn(market, id)) && holding && Number.isSafeInteger(holding.qty) && holding.qty > 0 &&
        holding.qty <= MAX_SHARES && Number.isFinite(holding.cost) && holding.cost > 0);
  });
}

