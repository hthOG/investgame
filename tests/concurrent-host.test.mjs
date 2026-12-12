import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { DAY_DURATION_MS } from '../dist/clock.js';
import { totalAssets } from '../dist/engine.js';
import { localDatabase } from '../scripts/local-database.mjs';
import { ClassroomService } from '../worker/classroom.js';
import { ClassroomStore } from '../worker/store.js';

async function openSession(t) {
  const db = localDatabase();
  t.after(() => db.close());
  let now = 100_000;
  const service = new ClassroomService(new ClassroomStore(db), () => now);
  const host = 'host';
  const { code } = await service.create(host, '團體同步測試');
  const users = Array.from({ length: 12 }, (_, i) => ({
    name: '玩家' + (i + 1),
    id: randomUUID(),
    secret: randomBytes(32).toString('hex'),
  }));
  await Promise.all(users.map((user) => service.join(code, user)));

  function control(command, expectedDay, requestId = randomUUID()) {
    return service.control(code, host, { command, expectedDay, requestId });
  }

  async function poll() {
    const [dashboard, spectator, ...players] = await Promise.all([
      service.teacher(code, host),
      service.spectate(code),
      ...users.map((user) => service.player(code, user.id, user.secret)),
    ]);
    assert.equal(dashboard.students.length, users.length);
    assert.deepEqual(spectator.room, dashboard.room);
    for (const player of players) {
      assert.deepEqual(player.room, dashboard.room);
      assert.equal(player.game.day, dashboard.room.day);
      assert.deepEqual(player.game.market['2801'].history, spectator.game.market['2801'].history);
      const row = dashboard.students.find((student) => student.id === player.member.id);
      assert.equal(row.day, player.game.day);
      assert.equal(row.totalAssets, totalAssets(player.game));
      assert.equal(row.trades, player.game.trades);
    }
    return dashboard;
  }

  function order(user, expectedDay) {
    return service.player(code, user.id, user.secret, {
      type: 'trade',
      side: 'buy',
      stock: '2801',
      qty: 100,
      expectedDay,
      requestId: randomUUID(),
    });
  }

  await control('start', 0);
  return {
    users,
    control,
    poll,
    order,
    advance: (ms) => {
      now += ms;
    },
  };
}

test('duplicate host commands freeze and resume one shared deadline for all players', async (t) => {
  const { users, control, poll, order, advance } = await openSession(t);
  advance(DAY_DURATION_MS - 1500);
  const id = randomUUID();
  const pauses = await Promise.all(Array.from({ length: 5 }, () => control('pause', 0, id)));
  assert.ok(pauses.every((room) => room.revision === pauses[0].revision));
  advance(2 * DAY_DURATION_MS);
  const [paused] = await Promise.all([
    poll(),
    ...users.map((user) => assert.rejects(order(user, 0), { status: 409 })),
  ]);
  assert.equal(paused.room.status, 'paused');
  assert.equal(paused.room.remainingMs, 1500);
  assert.equal(paused.room.nextAt, null);
  assert.ok(paused.students.every((row) => row.trades === 0));

  await control('start', 0);
  advance(1499);
  await control('pause', 0, id); // A late retry must not pause the resumed game.
  const before = await poll();
  assert.equal(before.room.status, 'active');
  assert.equal(before.room.day, 0);
  advance(1);
  const after = await poll();
  assert.equal(after.room.day, 1);
  assert.equal(after.room.revision, before.room.revision + 1);
});

test('monthly stops and final settlement stay consistent under simultaneous roster and player reads', async (t) => {
  const { users, control, poll, order, advance } = await openSession(t);
  await Promise.all(users.map((user) => order(user, 0)));

  // Players do not poll between month ends. The host and reconnecting players
  // race to bring each portfolio up to date when the shared deadline expires.
  for (const end of [20, 40, 60]) {
    for (let day = end - 20; day < end - 1; day++) await control('next', day);
    advance(DAY_DURATION_MS);
    const dashboard = await poll();
    assert.equal(dashboard.room.day, end);
    assert.equal(dashboard.room.status, end === 60 ? 'finished' : 'paused');
    assert.equal(dashboard.room.nextAt, null);
    assert.ok(dashboard.students.every((row) => row.trades === 1 && row.holdings[0].qty === 100));
    if (end < 60) await control('start', end);
  }

  const final = await poll();
  advance(DAY_DURATION_MS);
  await Promise.all([
    assert.rejects(control('start', 60), { status: 409 }),
    assert.rejects(control('next', 60), { status: 409 }),
    ...users.map((user) => assert.rejects(order(user, 60), { status: 409 })),
  ]);
  const frozen = await poll();
  assert.equal(frozen.room.revision, final.room.revision);
  assert.deepEqual(
    frozen.students.map((row) => row.totalAssets),
    final.students.map((row) => row.totalAssets),
  );
});
