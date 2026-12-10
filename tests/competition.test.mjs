import test from 'node:test';
import assert from 'node:assert/strict';
import { STOCKS, createGame, advanceDay, quote, maxBuy, totalAssets, validateSave } from '../dist/engine.js';
import { REPORTS } from '../dist/fundamentals.js';
import { createCompetition, advanceCompetition, competitionStandings, validCompetition } from '../dist/competition.js';

function act(game, reports = REPORTS) {
  advanceCompetition(game, { stocks: STOCKS, quote, maxBuy, reports });
}

test('opponents use the same quoted commissions and stay in bounds across a complete game', () => {
  const game = createGame(42, { competition: true });
  let sawSale = false;
  act(game);
  for (const opponent of game.competition.opponents) {
    for (const [id, holding] of Object.entries(opponent.holdings)) {
      const order = quote(game, id, 'buy', holding.qty);
      assert.equal(holding.cost, order.total);
      assert.equal(opponent.cash, 1_000_000 - order.total);
      assert.equal(opponent.fees, order.fee);
    }
  }
  while (game.day < 60) {
    const before = structuredClone(game.competition);
    act(game);
    assert.deepEqual(game.competition, before, 'processing a day twice must not create extra trades');
    advanceDay(game);
    act(game);
    assert.ok(validCompetition(game.competition, game.day, game.market));
    for (const [index, opponent] of game.competition.opponents.entries()) {
      assert.ok(opponent.cash >= 0);
      assert.ok(opponent.fees >= 0);
      assert.ok(Object.keys(opponent.holdings).length <= 4);
      const previous = before.opponents[index];
      const soldId = Object.keys(previous.holdings).find(id => !opponent.holdings[id]);
      if (soldId) {
        const order = quote(game, soldId, 'sell', previous.holdings[soldId].qty);
        assert.equal(opponent.cash, Math.round((previous.cash + order.total) * 100) / 100);
        assert.equal(opponent.fees, previous.fees + order.fee + order.tax);
        sawSale = true;
      }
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
    act(a, REPORTS);
    act(b, altered);
    assert.deepEqual(first, second);
    advanceDay(market);
  }
});

