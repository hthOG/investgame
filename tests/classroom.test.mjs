import test from 'node:test';
import assert from 'node:assert/strict';
import { localDatabase } from '../scripts/local-database.mjs';
import { ClassroomStore } from '../worker/store.js';
import { ClassroomService, handleClassroomRequest } from '../worker/classroom.js';
import { news, scenarioFor, totalAssets } from '../dist/engine.js';
function fixture(t) {
  const db = localDatabase();
  t.after(() => db.close());
  let now = 100000;
  const service = new ClassroomService(new ClassroomStore(db), () => now);
  return { db, service, setTime: (v) => (now = v), advance: (ms) => (now += ms) };
}
const command = (command, day) => ({ command, expectedDay: day, requestId: crypto.randomUUID() });
const student = (name) => ({
  name,
  id: crypto.randomUUID(),
  secret: [...crypto.getRandomValues(new Uint8Array(32))]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join(''),
});
const action = (data, expectedDay = 0) => ({ ...data, expectedDay, requestId: crypto.randomUUID() });

test('room ownership is required and other hosts cannot control or inspect a room', async (t) => {
  const f = fixture(t);
  await assert.rejects(f.service.create(null, 'test'), (e) => e.status === 400);
  const r = await f.service.create('teacher-a', '測試班');
  await assert.rejects(f.service.teacher(r.code, 'teacher-b'), (e) => e.status === 403);
  await assert.rejects(
    f.service.control(r.code, 'teacher-b', command('start', 0)),
    (e) => e.status === 403,
  );
  assert.equal((await f.service.currentRoom(r.code)).status, 'waiting');
});
test('joining is idempotent, names cannot collide, and student credentials are room-scoped', async (t) => {
  const f = fixture(t),
    r = await f.service.create('teacher', '測試班'),
    s = student('01');
  await f.service.join(r.code, s);
  await f.service.join(r.code, s);
  assert.equal((await f.service.teacher(r.code, 'teacher')).students.length, 1);
  await assert.rejects(f.service.join(r.code, student('01')), (e) => e.status === 409);
  await assert.rejects(f.service.player(r.code, s.id, 'wrong'), (e) => e.status === 403);
  const other = await f.service.create('teacher', '另一班');
  await assert.rejects(f.service.player(other.code, s.id, s.secret), (e) => e.status === 403);
});
test('students cannot trade before opening, advance a day, or submit fake asset numbers', async (t) => {
  const f = fixture(t),
    r = await f.service.create('teacher', '測試班'),
    s = student('01');
  await f.service.join(r.code, s);
  await assert.rejects(
    f.service.player(
      r.code,
      s.id,
      s.secret,
      action({ type: 'trade', stock: '2801', side: 'buy', qty: 100 }),
    ),
    (e) => e.status === 409,
  );
  await f.service.control(r.code, 'teacher', command('start', 0));
  await assert.rejects(
    f.service.player(r.code, s.id, s.secret, action({ type: 'next', cash: 999999999 })),
    (e) => e.status === 403,
  );
  const p = await f.service.player(
    r.code,
    s.id,
    s.secret,
    action({ type: 'trade', stock: '2801', side: 'buy', qty: 100, cash: 999999999, day: 60 }),
  );
  assert.equal(p.game.day, 0);
  assert.equal(p.game.holdings['2801'].qty, 100);
  assert.ok(p.game.cash < 1000000);
  assert.equal(p.game.trades, 1);
  assert.equal(p.game.seed, undefined);
  assert.equal(p.game.rng, undefined);
  assert.equal(p.game.market['2801'].technical, undefined);
});
test('identical trade requests and concurrent duplicate requests execute only once', async (t) => {
  const f = fixture(t),
    r = await f.service.create('teacher', '測試班'),
    s = student('01');
  await f.service.join(r.code, s);
  await f.service.control(r.code, 'teacher', command('start', 0));
  const a = action({ type: 'trade', stock: '2801', side: 'buy', qty: 100 });
  await Promise.all([
    f.service.player(r.code, s.id, s.secret, a),
    f.service.player(r.code, s.id, s.secret, a),
  ]);
  const p = await f.service.player(r.code, s.id, s.secret, a);
  assert.equal(p.game.trades, 1);
  assert.equal(p.game.holdings['2801'].qty, 100);
});
test('all students share one server clock, with a complete 45 seconds per day', async (t) => {
  const f = fixture(t),
    r = await f.service.create('teacher', '測試班'),
    a = student('01'),
    b = student('02');
  await f.service.join(r.code, a);
  await f.service.join(r.code, b);
  await f.service.control(r.code, 'teacher', command('start', 0));
  f.advance(44999);
  assert.equal((await f.service.player(r.code, a.id, a.secret)).game.day, 0);
  f.advance(1);
  const results = await Promise.all(Array.from({ length: 12 }, () => f.service.currentRoom(r.code)));
  assert.ok(results.every((r) => r.game.day === 1));
  const p = await f.service.player(r.code, a.id, a.secret),
    q = await f.service.player(r.code, b.id, b.secret);
  assert.equal(p.game.day, 1);
  assert.equal(q.game.day, 1);
  assert.deepEqual(p.game.market, q.game.market);
  f.advance(44999);
  assert.equal((await f.service.currentRoom(r.code)).game.day, 1);
  f.advance(1);
  assert.equal((await f.service.currentRoom(r.code)).game.day, 2);
});
test('teacher pause freezes all trading and resumes the same remaining time', async (t) => {
  const f = fixture(t),
    r = await f.service.create('teacher', '測試班'),
    a = student('01');
  await f.service.join(r.code, a);
  await f.service.control(r.code, 'teacher', command('start', 0));
  f.advance(10000);
  const paused = await f.service.control(r.code, 'teacher', command('pause', 0));
  assert.equal(paused.remainingMs, 35000);
  f.advance(90000);
  assert.equal((await f.service.player(r.code, a.id, a.secret)).game.day, 0);
  await assert.rejects(
    f.service.player(r.code, a.id, a.secret, action({ type: 'bank', action: 'save', amount: 10000 })),
    (e) => e.status === 409,
  );
  await f.service.control(r.code, 'teacher', command('start', 0));
  f.advance(34999);
  assert.equal((await f.service.currentRoom(r.code)).game.day, 0);
  f.advance(1);
  assert.equal((await f.service.currentRoom(r.code)).game.day, 1);
});
test('stale quotes are rejected when the teacher advances during order confirmation', async (t) => {
  const f = fixture(t),
    r = await f.service.create('teacher', '測試班'),
    a = student('01');
  await f.service.join(r.code, a);
  await f.service.control(r.code, 'teacher', command('start', 0));
  await f.service.control(r.code, 'teacher', command('next', 0));
  await assert.rejects(
    f.service.player(
      r.code,
      a.id,
      a.secret,
      action({ type: 'trade', stock: '2801', side: 'buy', qty: 100 }, 0),
    ),
    (e) => e.status === 409,
  );
  const p = await f.service.player(r.code, a.id, a.secret);
  assert.equal(p.game.day, 1);
  assert.equal(p.game.trades, 0);
  assert.equal(p.game.cash, 1000000);
});
test('teacher roster catches up offline students, holdings, interest, assets and return accurately', async (t) => {
  const f = fixture(t),
    r = await f.service.create('teacher', '測試班'),
    a = student('01'),
    b = student('02');
  await f.service.join(r.code, a);
  await f.service.join(r.code, b);
  await f.service.control(r.code, 'teacher', command('start', 0));
  await f.service.player(
    r.code,
    a.id,
    a.secret,
    action({ type: 'trade', stock: '2801', side: 'buy', qty: 100 }),
  );
  await f.service.player(
    r.code,
    b.id,
    b.secret,
    action({ type: 'bank', action: 'fixed', amount: 100000, term: 20 }),
  );
  for (let d = 0; d < 20; d++) await f.service.control(r.code, 'teacher', command('next', d));
  const dashboard = await f.service.teacher(r.code, 'teacher');
  assert.equal(dashboard.room.status, 'paused');
  assert.ok(dashboard.students.every((s) => s.day === 20));
  const sa = dashboard.students.find((s) => s.id === a.id),
    sb = dashboard.students.find((s) => s.id === b.id);
  assert.equal(sa.holdings[0].qty, 100);
  assert.equal(sa.holdings[0].price, dashboard.game.market['2801'].price);
  assert.equal(sb.cash, 1000400);
  assert.equal(sb.totalAssets, 1000400);
  const p = await f.service.player(r.code, a.id, a.secret);
  assert.equal(sa.totalAssets, totalAssets(p.game));
  assert.ok(Math.abs(sa.returnPercent - (sa.totalAssets / 1000000 - 1) * 100) < 1e-10);
});
test('scheduled releases are shared by teacher and offline students and are only recorded once', async (t) => {
  const f = fixture(t),
    r = await f.service.create('teacher', '測試班'),
    a = student('01');
  await f.service.join(r.code, a);
  await f.service.control(r.code, 'teacher', command('start', 0));
  for (let d = 0; d < 4; d++) await f.service.control(r.code, 'teacher', command('next', d));
  assert.ok(!news((await f.service.player(r.code, a.id, a.secret)).game).some((n) => n.day === 5));
  const next = command('next', 4);
  await f.service.control(r.code, 'teacher', next);
  await f.service.control(r.code, 'teacher', next);
  const teacher = await f.service.teacher(r.code, 'teacher'),
    player = await f.service.player(r.code, a.id, a.secret);
  const { events, financialEvents } = scenarioFor(r.game);
  const published = [...events, ...financialEvents].filter((event) => event.day <= 5);
  assert.equal(teacher.room.day, 5);
  assert.deepEqual(news(teacher.game), news(player.game));
  assert.equal(player.game.journal.filter((j) => j.type === 'news').length, published.length);
  for (const event of published)
    assert.equal(
      player.game.journal.filter((j) => j.type === 'news' && j.title === event.title).length,
      1,
    );
});
test('API blocks cross-origin writes and never gives a student access to the roster', async (t) => {
  const f = fixture(t),
    r = await f.service.create('teacher', '測試班');
  const cross = await handleClassroomRequest(
    new Request('https://game.test/api/classrooms', {
      method: 'POST',
      headers: {
        origin: 'https://evil.test',
        'content-type': 'application/json',
        'oai-authenticated-user-id': 'teacher',
      },
      body: JSON.stringify({ name: '測試' }),
    }),
    f.db,
  );
  assert.equal(cross.status, 403);
  const roster = await handleClassroomRequest(
    new Request(`https://game.test/api/classrooms/${r.code}/teacher`, {
      headers: { 'oai-authenticated-user-id': 'student' },
    }),
    f.db,
  );
  assert.equal(roster.status, 403);
  assert.equal((await roster.json()).students, undefined);
});
test('late polling advances at most one day instead of skipping student order time', async (t) => {
  const f = fixture(t),
    r = await f.service.create('teacher', '測試班');
  await f.service.control(r.code, 'teacher', command('start', 0));
  f.advance(900000);
  const room = await f.service.currentRoom(r.code);
  assert.equal(room.game.day, 1);
  assert.equal(room.nextAt, 100000 + 900000 + 45000);
});
test('teacher roster and students finish at day 60 and cannot continue or trade', async (t) => {
  const f = fixture(t),
    r = await f.service.create('teacher', '測試班'),
    a = student('01');
  await f.service.join(r.code, a);
  await f.service.control(r.code, 'teacher', command('start', 0));
  for (let day = 0; day < 60; day++) {
    const room = await f.service.currentRoom(r.code);
    if (room.status === 'paused') await f.service.control(r.code, 'teacher', command('start', day));
    await f.service.control(r.code, 'teacher', command('next', day));
  }
  const dashboard = await f.service.teacher(r.code, 'teacher'),
    player = await f.service.player(r.code, a.id, a.secret);
  assert.equal(dashboard.room.status, 'finished');
  assert.equal(player.game.day, 60);
  assert.equal(player.game.finished, true);
  assert.equal(dashboard.students[0].day, 60);
  await assert.rejects(
    f.service.control(r.code, 'teacher', command('next', 60)),
    (e) => e.status === 409,
  );
  await assert.rejects(
    f.service.player(
      r.code,
      a.id,
      a.secret,
      action({ type: 'trade', stock: '2801', side: 'buy', qty: 100 }, 60),
    ),
    (e) => e.status === 409,
  );
});

test('watching a room by code exposes the same market and news without adding a participant', async (t) => {
  const f = fixture(t);
  const room = await f.service.create('teacher', '小組競賽');
  const entrant = student('第一組');
  await f.service.join(room.code, entrant);
  const endpoint = `https://game.test/api/classrooms/${room.code}/spectate`;
  const watch = (method = 'GET') =>
    handleClassroomRequest(
      new Request(endpoint, {
        method,
        ...(method === 'POST'
          ? {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ type: 'trade', qty: 100 }),
            }
          : {}),
      }),
      f.db,
      () => 100000,
    );

  const waiting = await watch();
  assert.equal(waiting.status, 200);
  assert.equal((await waiting.json()).room.status, 'waiting');
  await f.service.control(room.code, 'teacher', command('start', 0));
  for (let day = 0; day < 5; day++) await f.service.control(room.code, 'teacher', command('next', day));

  const spectator = await (await watch()).json();
  const dashboard = await f.service.teacher(room.code, 'teacher');
  assert.deepEqual(
    dashboard.students.map((s) => s.name),
    ['第一組'],
  );
  assert.equal(spectator.game.day, 5);
  assert.deepEqual(spectator.game.market['2801'].history, dashboard.game.market['2801'].history);
  assert.deepEqual(spectator.news, news(dashboard.game));
  assert.ok(spectator.news.every((item) => item.day <= spectator.room.day));
  assert.deepEqual(Object.keys(spectator).sort(), ['game', 'news', 'room']);
  assert.deepEqual(Object.keys(spectator.game).sort(), ['day', 'finished', 'market']);
  assert.equal((await watch('POST')).status, 405);
});
