import test from 'node:test';
import assert from 'node:assert/strict';
import { STOCKS, createGame, advanceDay, quote, maxBuy, totalAssets, validateSave } from '../dist/engine.js';
import { REPORTS } from '../dist/fundamentals.js';
import { createCompetition, advanceCompetition, competitionStandings, validCompetition } from '../dist/competition.js';

function act(game, reports = REPORTS) {
  advanceCompetition(game, { stocks: STOCKS, quote, maxBuy, reports });
}

function checkOrders(game, previous, opponent) {
  let cash = previous.cash, fees = previous.fees, trades = previous.trades;
  for (const { id } of STOCKS) {
    const before = previous.holdings[id], after = opponent.holdings[id];
    const change = (after?.qty ?? 0) - (before?.qty ?? 0);
    if (!change) continue;
    const order = quote(game, id, change > 0 ? 'buy' : 'sell', Math.abs(change));
    cash += change > 0 ? -order.total : order.total;
    fees += order.fee + order.tax;
    trades++;
    if (after) {
      const cost = change > 0 ? (before?.cost ?? 0) + order.total : before.cost * (after.qty / before.qty);
      assert.equal(after.cost, Math.round(cost * 100) / 100);
    }
  }
  assert.equal(opponent.cash, Math.round(cash * 100) / 100);
  assert.equal(opponent.fees, fees);
  assert.equal(opponent.trades, trades);
}

test('opponents use the same quoted commissions and stay in bounds across a complete game', () => {
  const game = createGame(42, { competition: true });
  let sawSale = false;
  act(game);
  for (const opponent of game.competition.opponents) checkOrders(game, { cash: 1_000_000, fees: 0, trades: 0, holdings: {} }, opponent);
  while (game.day < 60) {
    const before = structuredClone(game.competition);
    act(game);
    assert.deepEqual(game.competition, before, 'processing a day twice must not create extra trades');
    advanceDay(game);
    act(game);
    assert.ok(validCompetition(game.competition, game.day, game.market));
    for (const [index, opponent] of game.competition.opponents.entries()) {
      assert.ok(opponent.cash >= 0);
      assert.ok(Object.keys(opponent.holdings).length <= 4);
      const previous = before.opponents[index];
      checkOrders(game, previous, opponent);
      sawSale ||= Object.entries(previous.holdings).some(([id, position]) => (opponent.holdings[id]?.qty ?? 0) < position.qty);
    }
  }
  assert.ok(sawSale, 'the simulation must exercise sell commission and tax');
  const final = structuredClone(game.competition);
  act(game);
  assert.deepEqual(game.competition, final, 'day 60 marks existing holdings without new orders');
  const standings = competitionStandings(game, totalAssets);
  assert.equal(standings.length, 4);
  assert.equal(standings.find(entry => entry.isPlayer).assets, totalAssets(game));
  assert.ok(standings.every((entry, index) => index === 0 || entry.assets <= standings[index - 1].assets));
});

test('portfolios respect opening and ongoing position limits across different markets', () => {
  for (let seed = 0; seed < 64; seed++) {
    const game = createGame(seed, { competition: true });
    const allocations = [];
    const mostPositions = [0, 0, 0];
    for (const [index, opponent] of game.competition.opponents.entries()) {
      const positions = Object.entries(opponent.holdings);
      const sectors = new Map();
      for (const [id, holding] of positions) {
        const { sector } = STOCKS.find(stock => stock.id === id);
        const marketValue = holding.qty * game.market[id].price;
        assert.ok(marketValue <= 1_000_000 * [.29, .23, .26][index]);
        sectors.set(sector, (sectors.get(sector) ?? 0) + marketValue);
      }
      assert.ok([...sectors.values()].every(value => value <= 1_000_000 * [.32, .36, .30][index]));
      assert.ok(opponent.cash >= 1_000_000 * [.11, .24, .20][index]);
    }
    for (let day = 0; day < 60; day++) {
      const portfolios = [];
      for (const [index, opponent] of game.competition.opponents.entries()) {
        const holdings = Object.keys(opponent.holdings).sort();
        assert.ok(holdings.length <= [3, 4, 3][index]);
        mostPositions[index] = Math.max(mostPositions[index], holdings.length);
        portfolios.push(holdings.join(','));
      }
      allocations.push(portfolios.join('/'));
      advanceDay(game);
    }
    assert.ok(mostPositions.every(n => n >= 2), `seed ${seed}, positions ${mostPositions}`);
    assert.ok(new Set(allocations).size > 1);
  }
});

test('60-day cash-only players rarely finish in the top two across a fixed validation sample', () => {
  const sampleSize = 128;
  let topTwo = 0;
  const bestReturns = [];
  for (let index = 0; index < sampleSize; index++) {
    const seed = Math.imul(710_000 + index, 0x9e3779b9) >>> 0;
    const game = createGame(seed, { competition: true });
    while (game.day < 60) advanceDay(game);
    const opponents = competitionStandings(game, totalAssets).filter(row => !row.isPlayer);
    topTwo += Number(opponents.filter(row => row.assets > totalAssets(game)).length < 2);
    bestReturns.push(opponents[0].returnRate);
  }
  const median = bestReturns.sort((a, b) => a - b)[Math.floor(sampleSize / 2)];
  assert.ok(topTwo / sampleSize <= .2, `cash finished in the top two ${topTwo} times`);
  assert.ok(median > 6, `median winning return was ${median}%`);
});

test('a previously saved competition keeps its existing positions and moves to the new rules on the next day', () => {
  const game = createGame(42);
  const order = quote(game, '2801', 'buy', 1200);
  const competition = createCompetition();
  competition.lastDay = 0;
  competition.opponents.forEach((opponent, index) => {
    opponent.strategy = ['順勢與風險控管', '財報與合理價格', '區間與反彈'][index];
    opponent.cash -= order.total;
    opponent.holdings['2801'] = { qty: order.qty, cost: order.total };
    opponent.fees = order.fee;
    opponent.trades = 1;
    opponent.lastTradeDay = 0;
    opponent.lastAction = '準備日買進 晶曜半導體 1,200 股，價格與均線偏強';
  });
  game.competition = JSON.parse(JSON.stringify(competition));
  assert.ok(validateSave(game));
  act(game);
  assert.deepEqual(game.competition, competition);
  advanceDay(game);
  assert.ok(validateSave(game));
  assert.equal(game.competition.lastDay, 1);
  game.competition.opponents.forEach((opponent, index) => checkOrders(game, competition.opponents[index], opponent));
  assert.equal(totalAssets(game), 1_000_000);
});

test('strategies react to different markets and survive serialization', () => {
  const run = seed => {
    let game = createGame(seed, { competition: true });
    for (let day = 0; day < 30; day++) {
      act(game);
      advanceDay(game);
      game = JSON.parse(JSON.stringify(game));
      assert.ok(validateSave(game));
    }
    act(game);
    return game.competition;
  };
  const a = run(1), repeat = run(1), b = run(2);
  assert.deepEqual(a, repeat);
  assert.notDeepEqual(a, b);
  assert.ok(a.opponents.every(opponent => opponent.trades > 0));
  assert.notDeepEqual(a.opponents.map(opponent => Object.keys(opponent.holdings).sort()), [[], [], []]);
  const invalid = structuredClone(a);
  invalid.opponents[0].holdings['9999'] = { qty: 1, cost: 100 };
  assert.equal(validCompetition(invalid, 30, createGame(1).market), false);
});

test('future report figures cannot influence decisions before announcement', () => {
  const market = createGame(2026, { scenario: false });
  const first = createCompetition(), second = createCompetition();
  const altered = structuredClone(REPORTS);
  for (const report of Object.values(altered)) {
    report.current.eps = -1000;
    report.current.freeCash = -100000;
    report.current.operating = -100000;
  }
  for (let day = 0; day < 8; day++) {
    const a = { ...market, competition: first }, b = { ...market, competition: second };
    b.seed = 0;
    b.rng = 0;
    b.market = Object.fromEntries(Object.entries(market.market).map(([id, { price, history }]) => [id, { price, history }]));
    act(a, REPORTS);
    act(b, altered);
    assert.deepEqual(first, second);
    advanceDay(market);
  }
});

