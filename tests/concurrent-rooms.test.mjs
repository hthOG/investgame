import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { localDatabase } from '../scripts/local-database.mjs';
import { ClassroomService, handleClassroomRequest } from '../worker/classroom.js';
import { ClassroomStore } from '../worker/store.js';

function student(name) {
  return { id: randomUUID(), name, secret: randomBytes(32).toString('hex') };
}

function classroom(t) {
  const db = localDatabase();
  t.after(() => db.close());
  const now = () => 100_000;
  const service = new ClassroomService(new ClassroomStore(db), now);

  // Use a new request and service instance per client, sharing only SQLite and the clock.
  function join(code, entrant) {
    return handleClassroomRequest(
      new Request(`https://game.test/api/classrooms/${code}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entrant),
      }),
      db,
      now,
    );
  }
  return { service, join };
}

test('a burst of 105 joins admits 100 distinct students and still allows reconnects', async (t) => {
  const { service, join } = classroom(t);
  const { code } = await service.create('host', '滿班測試');
  const entrants = Array.from({ length: 105 }, (_, i) => student(`座號${i + 1}`));
  const replies = await Promise.all(entrants.map((s) => join(code, s)));
  const accepted = entrants.filter((_, i) => replies[i].status === 201);
  assert.equal(accepted.length, 100);
  assert.equal(replies.filter((r) => r.status === 409).length, 5);

  const retries = await Promise.all(accepted.map((s) => join(code, s)));
  for (const [i, reply] of retries.entries()) {
    assert.equal(reply.status, 201);
    assert.equal((await reply.json()).member.id, accepted[i].id);
  }
  const { students } = await service.teacher(code, 'host');
  assert.deepEqual(students.map((s) => s.id).sort(), accepted.map((s) => s.id).sort());
});

test('simultaneous claims on one nickname admit only one identity per room', async (t) => {
  const { service, join } = classroom(t);
  const rooms = await Promise.all(['甲', '乙'].map((name) => service.create('host', name)));
  const winners = await Promise.all(
    rooms.map(async ({ code }) => {
      const candidates = Array.from({ length: 8 }, () => student('第一組'));
      const replies = await Promise.all(candidates.map((s) => join(code, s)));
      assert.equal(replies.filter((r) => r.status === 201).length, 1);
      assert.equal(replies.filter((r) => r.status === 409).length, 7);
      return candidates[replies.findIndex((r) => r.status === 201)];
    }),
  );

  await Promise.all(
    rooms.map(async ({ code }, index) => {
      const other = winners[1 - index];
      await assert.rejects(service.player(code, other.id, other.secret), { status: 403 });
      const { students } = await service.teacher(code, 'host');
      assert.deepEqual(
        students.map((s) => s.id),
        [winners[index].id],
      );
    }),
  );
});

test('duplicate joins and reconnects preserve a single portfolio after the room advances', async (t) => {
  const { service, join } = classroom(t);
  const { code } = await service.create('host', '斷線測試');
  const entrant = student('第一組');
  async function reconnect() {
    return Promise.all(
      Array.from({ length: 6 }, async () => {
        const reply = await join(code, entrant);
        assert.equal(reply.status, 201);
        return reply.json();
      }),
    );
  }

  await reconnect();
  await service.control(code, 'host', { command: 'start', expectedDay: 0, requestId: randomUUID() });
  const order = await service.player(code, entrant.id, entrant.secret, {
    type: 'trade',
    stock: '2801',
    side: 'buy',
    qty: 100,
    expectedDay: 0,
    requestId: randomUUID(),
  });
  await service.control(code, 'host', { command: 'next', expectedDay: 0, requestId: randomUUID() });

  for (const { member, game } of await reconnect()) {
    assert.equal(member.id, entrant.id);
    assert.equal(game.day, 1);
    assert.equal(game.cash, order.game.cash);
    assert.equal(game.trades, 1);
    assert.equal(game.holdings['2801'].qty, 100);
  }
  assert.equal((await service.teacher(code, 'host')).students.length, 1);
});
