import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { renderClassroom } from '../dist/classroom-ui.js';
import { INITIAL_CASH, maxBuy, quote } from '../dist/engine.js';
import { localDatabase } from '../scripts/local-database.mjs';
import { ClassroomService, handleClassroomRequest } from '../worker/classroom.js';
import { ClassroomStore } from '../worker/store.js';

const stock = '2801';
const now = () => 100_000;
const order = (side, qty) => ({
  type: 'trade',
  stock,
  side,
  qty,
  expectedDay: 0,
  requestId: randomUUID(),
});

async function openRoom(t, count) {
  const db = localDatabase();
  t.after(() => db.close());
  const store = new ClassroomStore(db);
  const service = new ClassroomService(store, now);
  const { code, game } = await service.create('host', '團體交易測試');
  const players = Array.from({ length: count }, (_, i) => ({
    name: `Team-${i + 1}`,
    id: randomUUID(),
    secret: randomBytes(32).toString('hex'),
  }));
  await Promise.all(players.map((player) => service.join(code, player)));
  await service.control(code, 'host', { command: 'start', expectedDay: 0, requestId: randomUUID() });
  return { db, store, service, code, game, players };
}

test('30 simultaneous traders: duplicate buys and mixed orders reconcile with the host ranking', async (t) => {
  const { db, service, code, game, players } = await openRoom(t, 30);
  async function send(player, action) {
    const request = new Request(`https://game.test/api/classrooms/${code}/players/${player.id}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${player.secret}`, 'content-type': 'application/json' },
      body: JSON.stringify(action),
    });
    const response = await handleClassroomRequest(request, db, now);
    const result = await response.json();
    assert.equal(response.status, 200, result.error);
    assert.equal(result.member.id, player.id);
    return result.game;
  }

  const first = order('buy', 500);
  // Even identical request IDs must only deduplicate within a single account.
  await Promise.all(players.flatMap((player) => [send(player, first), send(player, first)]));
  const orders = players.map((_, i) => order(i % 2 ? 'sell' : 'buy', (1 + (i % 4)) * 100));
  await Promise.all(players.map((player, i) => send(player, orders[i])));
  // Replaying the older request must return the current state without a third trade.
  const states = await Promise.all(players.map((player) => send(player, first)));
  const dashboard = await service.teacher(code, 'host');
  assert.equal(dashboard.students.length, players.length);

  const opening = quote(game, stock, first.side, first.qty);
  const expected = players.map((player, i) => {
    const { side, qty } = orders[i];
    const direction = side === 'buy' ? 1 : -1;
    const second = quote(game, stock, side, qty);
    const shares = first.qty + direction * qty;
    const cash = INITIAL_CASH - opening.total - direction * second.total;
    const assets = cash + shares * second.price;
    const row = dashboard.students.find((student) => student.id === player.id);
    assert.equal(states[i].trades, 2);
    assert.equal(states[i].cash, cash);
    assert.equal(states[i].holdings[stock].qty, shares);
    assert.equal(row.trades, 2);
    assert.equal(row.holdings[0].qty, shares);
    assert.equal(row.cash, cash);
    assert.equal(row.totalAssets, assets);
    return { name: player.name, assets };
  });

  const html = renderClassroom({ role: 'teacher', active: true, connected: true, payload: dashboard });
  const ranks = [...html.matchAll(/<tr><td>(\d+)<\/td><td>(Team-\d+)<\/td>/g)];
  assert.equal(ranks.length, players.length);
  const byName = new Map(expected.map((row) => [row.name, row.assets]));
  const sorted = expected.map((row) => row.assets).sort((a, b) => b - a);
  for (const [index, [, rank, name]] of ranks.entries()) {
    assert.equal(byName.get(name), sorted[index]);
    assert.equal(Number(rank), sorted.indexOf(sorted[index]) + 1);
  }
});

test('two tabs racing to spend the same cash or sell the same shares can only fill one order', async (t) => {
  const {
    store,
    service,
    code,
    game,
    players: [player],
  } = await openRoom(t, 1);
  const submit = (action) => service.player(code, player.id, player.secret, action);
  const qty = maxBuy(game, stock);
  for (const side of ['buy', 'sell']) {
    // Force both requests to read the same revision before either commits.
    const ready = Promise.withResolvers();
    const save = store.saveMember.bind(store);
    let arrivals = 0;
    const barrier = t.mock.method(store, 'saveMember', async (...args) => {
      if (++arrivals === 2) ready.resolve();
      await ready.promise;
      return save(...args);
    });
    const results = await Promise.allSettled([submit(order(side, qty)), submit(order(side, qty))]);
    barrier.mock.restore();
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(results.find((result) => result.status === 'rejected').reason.status, 400);
    const { game: state } = await submit();
    assert.equal(state.trades, side === 'buy' ? 1 : 2);
    assert.equal(state.holdings[stock]?.qty ?? 0, side === 'buy' ? qty : 0);
    assert.ok(state.cash >= 0);
  }
});
