// Computer accounts use the same closing prices and transaction quotes as the player.
// Their rules only inspect the price history and reports available on the current day.
const STARTING_CASH = 1_000_000;
const MAX_SHARES = 10_000_000;
const MAX_POSITIONS = 4;
const round = (value) => Math.round(value * 100) / 100;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const STRATEGIES = [
  {
    id: 'trend',
    name: '趨勢交易員',
    positions: 3,
    target: 0.29,
    sectorCap: 0.32,
    cashReserve: 0.11,
    entry: 0.0025,
    exit: -0.0023,
    minHold: 2,
    stop: -0.085,
  },
  {
    id: 'value',
    name: '價值投資員',
    positions: 4,
    target: 0.23,
    sectorCap: 0.36,
    cashReserve: 0.24,
    entry: 0.0032,
    exit: -0.0023,
    minHold: 3,
    stop: -0.09,
  },
  {
    id: 'swing',
    name: '波段交易員',
    positions: 3,
    target: 0.26,
    sectorCap: 0.3,
    cashReserve: 0.2,
    entry: 0.0025,
    exit: -0.0011,
    minHold: 2,
    stop: -0.07,
  },
];

export function createCompetition() {
  return {
    version: 1,
    lastDay: -1,
    opponents: STRATEGIES.map(({ id, name }) => ({
      id,
      name,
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
  return round(
    account.cash +
      Object.entries(account.holdings).reduce(
        (sum, [id, holding]) => sum + holding.qty * market[id].price,
        0,
      ),
  );
}

function metrics(market) {
  const closes = market.history.slice(-19).map((candle) => candle.close);
  const current = closes.at(-1),
    range = closes.slice(-11, -1);
  // Limit the contribution of a single gap to the trend estimate.
  const returns = closes
    .slice(1)
    .reverse()
    .map((price, index) => clamp(Math.log(price / closes.at(-2 - index)), -0.019, 0.019));
  const average = (start, count) =>
    returns.slice(start, start + count).reduce((sum, value) => sum + value, 0) / count;
  return {
    current,
    today: returns[0],
    yesterday: returns[1],
    twoDaysAgo: returns[2],
    recent: average(1, 4),
    prior: average(5, 5),
    older: average(10, 8),
    rangePosition: Math.log(current / Math.sqrt(Math.min(...range) * Math.max(...range))),
  };
}

function reportAtDay(game, report) {
  if (!report) return null;
  const isNewRelease = report.day >= (game.financialsFrom ?? game.day + 1);
  return isNewRelease && game.day >= report.day ? report.current : report.previous;
}

function priceSignal(strategy, { today, yesterday, twoDaysAgo, recent, prior, older, rangePosition }) {
  if (strategy === 'trend') {
    return (
      0.85 * today +
      0.2 * yesterday -
      0.2 * twoDaysAgo +
      0.55 * (prior - recent) +
      0.05 * older -
      0.02 * rangePosition
    );
  }
  if (strategy === 'value') {
    return (
      0.35 * today +
      0.05 * yesterday -
      0.25 * twoDaysAgo -
      0.04 * recent +
      0.5 * prior +
      0.02 * older -
      0.065 * rangePosition
    );
  }
  return 0.5 * today + 0.15 * yesterday - 0.2 * recent + 0.3 * prior - 0.13 * rangePosition;
}

function valueScore(financial, price) {
  if (!financial || financial.eps <= 0 || financial.equity <= 0 || financial.freeCash <= 0) return null;
  const earningsYield = (financial.eps * 4) / price;
  const cashFlowMargin = financial.freeCash / financial.revenue;
  const debtRatio = financial.liabilities / financial.assets;
  return clamp(0.045 * earningsYield + 0.035 * cashFlowMargin - 0.002 * debtRatio, -0.003, 0.005);
}

function executeOrder(opponent, order, day) {
  const holding = opponent.holdings[order.id] ?? { qty: 0, cost: 0 };
  const buy = order.side === 'buy';
  const cash = round(opponent.cash + (buy ? -order.total : order.total));
  if (cash < 0) return false;
  const qty = holding.qty + (buy ? order.qty : -order.qty);
  if (qty) {
    const cost = buy ? holding.cost + order.total : holding.cost * (qty / holding.qty);
    opponent.holdings[order.id] = { qty, cost: round(cost), openedDay: holding.openedDay ?? day };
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
  const signals = stocks.map((stock) => {
    const price = metrics(game.market[stock.id]);
    return { stock, price, value: valueScore(reportAtDay(game, reports?.[stock.id]), price.current) };
  });
  for (const [index, opponent] of competition.opponents.entries()) {
    const strategy = STRATEGIES[index];
    const actions = [],
      sold = new Set();
    const candidates = signals.map((signal) => ({
      ...signal,
      momentum: priceSignal(strategy.id, signal.price),
    }));
    const date = game.day ? `第 ${game.day} 日` : '準備日';
    const placeOrder = (stock, side, qty) => {
      if (!executeOrder(opponent, quote(game, stock.id, side, qty), game.day)) return false;
      actions.push(
        `${date} · ${side === 'buy' ? '買進' : '賣出'} ${stock.name} ${qty.toLocaleString('en-US')} 股`,
      );
      return true;
    };
    const equity = accountValue(opponent, game.market);
    for (const { stock, price, value, momentum } of candidates) {
      const holding = opponent.holdings[stock.id];
      if (!holding) continue;
      const overdue =
        holding.openedDay === undefined || game.day - holding.openedDay >= strategy.minHold;
      const returnRate = (holding.qty * price.current) / holding.cost - 1;
      const exit =
        returnRate < strategy.stop ||
        (strategy.id === 'value' && value === null) ||
        (overdue && momentum < strategy.exit);
      const overweight = holding.qty * price.current > equity * (strategy.target + 0.12);
      const qty = exit
        ? holding.qty
        : overweight
          ? Math.ceil(holding.qty - (equity * strategy.target) / price.current)
          : 0;
      if (qty && placeOrder(stock, 'sell', qty)) sold.add(stock.id);
    }

    const buyingEquity = accountValue(opponent, game.market);
    const buyList = candidates
      .filter(
        ({ stock, value, momentum }) =>
          !opponent.holdings[stock.id] &&
          !sold.has(stock.id) &&
          momentum >= strategy.entry &&
          (strategy.id !== 'value' || value !== null),
      )
      .map((candidate) => ({
        ...candidate,
        score: candidate.momentum + (strategy.id === 'value' ? candidate.value : 0),
      }))
      .sort((a, b) => b.score - a.score || a.stock.id.localeCompare(b.stock.id));
    for (const { stock, momentum } of buyList) {
      if (Object.keys(opponent.holdings).length >= strategy.positions) break;
      const sectorValue = stocks
        .filter((item) => item.sector === stock.sector)
        .reduce(
          (value, item) => value + (opponent.holdings[item.id]?.qty ?? 0) * game.market[item.id].price,
          0,
        );
      const strength = clamp(0.86 + 30 * (momentum - strategy.entry), 0.86, 1);
      const budget = Math.min(
        buyingEquity * strategy.target * strength,
        buyingEquity * strategy.sectorCap - sectorValue,
        opponent.cash - buyingEquity * strategy.cashReserve,
      );
      if (budget < buyingEquity * 0.08) continue;
      const qty = maxBuy({ cash: budget, market: game.market }, stock.id);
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
    id: 'player',
    name: '你',
    assets: playerAssets,
    returnRate: (playerAssets / STARTING_CASH - 1) * 100,
    cash: game.cash,
    holdings: game.holdings,
    lastAction: '',
    isPlayer: true,
  };
  const opponents = game.competition.opponents.map((opponent) => {
    const assets = accountValue(opponent, game.market);
    return {
      id: opponent.id,
      name: opponent.name,
      assets,
      returnRate: (assets / STARTING_CASH - 1) * 100,
      cash: opponent.cash,
      holdings: opponent.holdings,
      lastAction: opponent.lastAction,
      isPlayer: false,
    };
  });
  return [player, ...opponents].sort((a, b) => b.assets - a.assets || a.id.localeCompare(b.id));
}

export function validCompetition(competition, day, market) {
  if (
    !competition ||
    competition.version !== 1 ||
    !Number.isInteger(competition.lastDay) ||
    competition.lastDay < -1 ||
    competition.lastDay > Math.min(day, 59) ||
    !Array.isArray(competition.opponents) ||
    competition.opponents.length !== STRATEGIES.length
  )
    return false;
  return competition.opponents.every((opponent, index) => {
    const strategy = STRATEGIES[index];
    return (
      opponent &&
      opponent.id === strategy.id &&
      opponent.name === strategy.name &&
      Number.isFinite(opponent.cash) &&
      opponent.cash >= 0 &&
      Number.isFinite(opponent.fees) &&
      opponent.fees >= 0 &&
      Number.isInteger(opponent.trades) &&
      opponent.trades >= 0 &&
      opponent.trades <= (competition.lastDay + 1) * MAX_POSITIONS * 2 &&
      Number.isInteger(opponent.lastTradeDay) &&
      opponent.lastTradeDay >= -1 &&
      opponent.lastTradeDay <= competition.lastDay &&
      typeof opponent.lastAction === 'string' &&
      opponent.lastAction.length <= 512 &&
      opponent.holdings &&
      typeof opponent.holdings === 'object' &&
      !Array.isArray(opponent.holdings) &&
      Object.keys(opponent.holdings).length <= MAX_POSITIONS &&
      Object.entries(opponent.holdings).every(
        ([id, holding]) =>
          /^\d{4}$/.test(id) &&
          (!market || Object.hasOwn(market, id)) &&
          holding &&
          Number.isSafeInteger(holding.qty) &&
          holding.qty > 0 &&
          holding.qty <= MAX_SHARES &&
          Number.isFinite(holding.cost) &&
          holding.cost > 0 &&
          (holding.openedDay === undefined ||
            (Number.isInteger(holding.openedDay) &&
              holding.openedDay >= 0 &&
              holding.openedDay <= competition.lastDay)),
      )
    );
  });
}
