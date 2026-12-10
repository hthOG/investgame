// Computer accounts use the same closing prices and transaction quotes as the player.
// Their rules only inspect the price history and reports available on the current day.
const STARTING_CASH = 1_000_000;
const MAX_SHARES = 10_000_000;
const round = value => Math.round(value * 100) / 100;

const STRATEGIES = [
  { id: 'trend', name: '趨勢交易員', strategy: '順勢與風險控管' },
  { id: 'value', name: '價值投資員', strategy: '財報與合理價格' },
  { id: 'swing', name: '波段交易員', strategy: '區間與反彈' },
];

export function createCompetition() {
  return {
    version: 1,
    lastDay: -1,
    opponents: STRATEGIES.map(strategy => ({
      ...strategy,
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

function rankCandidates(game, opponent, stocks, reports) {
  const candidates = stocks.map(stock => {
    const market = game.market[stock.id];
    const price = metrics(market);
    const report = reports?.[stock.id];
    const financial = reportAtDay(game, report);
    if (opponent.id === 'trend') {
      if (price.ma5 <= price.ma20 || price.current <= price.ma10 || price.return5 < .012) return null;
      return { stock, score: price.return5 * .65 + price.return20 * .35 };
    }
    if (opponent.id === 'value') {
      if (!financial || financial.eps <= 0 || financial.equity <= 0 || financial.freeCash <= 0 ||
          price.current > price.ma20 * 1.035 || price.return5 < -.055) return null;
      const yieldScore = financial.eps * 4 / price.current;
      return { stock, score: yieldScore + Math.min(.08, financial.operating / Math.max(1, financial.revenue) * .12) - Math.max(0, price.return20) * .15 };
    }
    if (price.current >= price.ma10 * .985 || price.return1 < -.012 || price.return5 >= -.012) return null;
    return { stock, score: (price.ma10 - price.current) / price.ma10 + Math.max(0, price.return1) };
  });
  return candidates.filter(Boolean).sort((a, b) => b.score - a.score || a.stock.id.localeCompare(b.stock.id));
}

function shouldSell(game, opponent, stock, reports) {
  const holding = opponent.holdings[stock.id];
  const price = metrics(game.market[stock.id]);
  const profit = price.current * holding.qty / holding.cost - 1;
  if (opponent.id === 'trend') {
    if (profit < -.08) return '跌破風險上限';
    if (price.current < price.ma10 * .985 && price.ma5 < price.ma10) return '短期趨勢轉弱';
    return null;
  }
  if (opponent.id === 'value') {
    const financial = reportAtDay(game, reports?.[stock.id]);
    if (financial && financial.eps < 0) return '已公布財報轉為虧損';
    if (profit < -.12) return '控制個股跌幅';
    if (profit > .12 && price.return5 < 0) return '獲利後分散風險';
    return null;
  }
  if (profit < -.065) return '控制波段虧損';
  if (profit > .045 || (profit > .01 && price.current >= price.ma10)) return '區間反彈後獲利了結';
  return null;
}

function sell(game, opponent, stock, reason, quote) {
  const holding = opponent.holdings[stock.id];
  const order = quote(game, stock.id, 'sell', holding.qty);
  if (opponent.cash + order.total < 0) return false;
  opponent.cash = round(opponent.cash + order.total);
  opponent.fees = round(opponent.fees + order.fee + order.tax);
  opponent.trades++;
  opponent.lastTradeDay = game.day;
  opponent.lastAction = `第 ${game.day} 日賣出 ${stock.name} ${holding.qty.toLocaleString('en-US')} 股，${reason}`;
  delete opponent.holdings[stock.id];
  return true;
}

function buy(game, opponent, stock, quote, maxBuy) {
  const value = accountValue(opponent, game.market);
  const budget = Math.min(opponent.cash - value * .12, value * .24);
  if (budget <= 20) return false;
  const qty = maxBuy({ cash: budget, market: game.market }, stock.id);
  if (!qty) return false;
  const order = quote(game, stock.id, 'buy', qty);
  opponent.cash = round(opponent.cash - order.total);
  opponent.holdings[stock.id] = { qty, cost: order.total };
  opponent.fees = round(opponent.fees + order.fee + order.tax);
  opponent.trades++;
  opponent.lastTradeDay = game.day;
  const reason = opponent.id === 'trend' ? '價格與均線偏強'
    : opponent.id === 'value' ? '已公布財報及價格符合條件' : '價格回落後尋找反彈';
  opponent.lastAction = `${game.day ? `第 ${game.day} 日` : '準備日'}買進 ${stock.name} ${qty.toLocaleString('en-US')} 股，${reason}`;
  return true;
}

export function advanceCompetition(game, { stocks, quote, maxBuy, reports }) {
  const competition = game.competition;
  if (!competition || game.day >= 60 || game.day <= competition.lastDay) return;
  for (const opponent of competition.opponents) {
    const held = stocks.filter(stock => opponent.holdings[stock.id]);
    const exit = held.map(stock => ({ stock, reason: shouldSell(game, opponent, stock, reports) }))
      .find(candidate => candidate.reason);
    if (exit && sell(game, opponent, exit.stock, exit.reason, quote)) continue;
    if (held.length >= 4) continue;
    const candidate = rankCandidates(game, opponent, stocks, reports)
      .find(candidate => !opponent.holdings[candidate.stock.id]);
    if (candidate) buy(game, opponent, candidate.stock, quote, maxBuy);
  }
  competition.lastDay = game.day;
}

export function competitionStandings(game, totalAssets) {
  if (!game.competition) return [];
  const playerAssets = totalAssets(game);
  const player = {
    id: 'player', name: '你', strategy: '', assets: playerAssets,
    returnRate: (playerAssets / STARTING_CASH - 1) * 100,
    cash: game.cash, holdings: game.holdings, lastAction: '', isPlayer: true,
  };
  const opponents = game.competition.opponents.map(opponent => {
    const assets = accountValue(opponent, game.market);
    return {
      id: opponent.id, name: opponent.name, strategy: opponent.strategy,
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
      opponent.strategy === strategy.strategy && Number.isFinite(opponent.cash) && opponent.cash >= 0 &&
      Number.isFinite(opponent.fees) && opponent.fees >= 0 && Number.isInteger(opponent.trades) &&
      opponent.trades >= 0 && opponent.trades <= 60 && Number.isInteger(opponent.lastTradeDay) && opponent.lastTradeDay >= -1 &&
      opponent.lastTradeDay <= competition.lastDay && typeof opponent.lastAction === 'string' && opponent.lastAction.length <= 150 &&
      opponent.holdings && typeof opponent.holdings === 'object' && !Array.isArray(opponent.holdings) &&
      Object.keys(opponent.holdings).length <= 4 &&
      Object.entries(opponent.holdings).every(([id, holding]) =>
        /^\d{4}$/.test(id) && (!market || Object.hasOwn(market, id)) && holding && Number.isSafeInteger(holding.qty) && holding.qty > 0 &&
        holding.qty <= MAX_SHARES && Number.isFinite(holding.cost) && holding.cost > 0);
  });
}

