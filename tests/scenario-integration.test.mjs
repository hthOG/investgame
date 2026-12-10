import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STOCKS, createGame, advanceDay, clueOutcome, news, scenarioFor,
  publicScenarioFor, unlock, validateSave,
} from '../dist/engine.js';
import { localDatabase } from '../scripts/local-database.mjs';
import { ClassroomStore } from '../worker/store.js';
import { ClassroomService } from '../worker/classroom.js';

const seeds = Array.from({ length: 128 }, (_, index) => index + 1);
const stockIds = new Set(STOCKS.map(stock => stock.id));
const closeEnough = (a, b, tolerance = 1e-8) => Math.abs(a - b) <= tolerance;

test('seeded stories are repeatable and provide over 100 distinct combinations', () => {
  const combinations = new Set();
  for (const seed of seeds) {
    const first = createGame(seed), second = createGame(seed);
    const scenario = scenarioFor(first);
    assert.deepEqual(scenario, scenarioFor(second), `seed ${seed}`);
    assert.deepEqual(first.market, second.market, `seed ${seed}`);
    assert.ok(validateSave(first), `seed ${seed}`);
    combinations.add(JSON.stringify({
      events: scenario.events.map(({ id, day, change, title }) => [id, day, change, title]),
      reports: Object.values(scenario.reports).map(({ id, day, current }) => [id, day, current.eps]),
    }));
  }
  assert.ok(combinations.size >= 100, `only ${combinations.size} distinct stories`);
});

test('reports balance and clues agree with their associated event across seeded stories', () => {
  const outcomes = new Set();
  for (const seed of seeds) {
    const game = createGame(seed);
    const { events, reports, financialEvents, clues } = scenarioFor(game);
    assert.equal(Object.keys(reports).length, STOCKS.filter(stock => !stock.etf).length);
    assert.equal(financialEvents.length, Object.keys(reports).length);
    for (const report of Object.values(reports)) {
      assert.ok(stockIds.has(report.id));
      assert.ok(Number.isInteger(report.day) && report.day >= 1 && report.day <= 60);
      assert.equal(events.some(event => event.id === report.id && event.day === report.day), false);
      const companyEvent = events.find(event => event.id === report.id);
      assert.ok(companyEvent && companyEvent.day < report.day);
      assert.equal(Math.sign(report.current.revenue - report.previous.revenue), Math.sign(companyEvent.change));
      assert.equal(Math.sign(report.current.operating - report.previous.operating), Math.sign(companyEvent.change));
      for (const quarter of [report.previous, report.current]) {
        assert.ok(closeEnough(quarter.assets, quarter.liabilities + quarter.equity));
        assert.ok(closeEnough(quarter.gross, quarter.revenue - quarter.costs));
        assert.ok(closeEnough(quarter.operating, quarter.gross - quarter.expenses));
        assert.ok(closeEnough(quarter.net, quarter.operating + quarter.other - quarter.tax));
        assert.ok(closeEnough(quarter.freeCash, quarter.operatingCash - quarter.capex));
      }
      if (report.change) assert.equal(Math.sign(report.change), Math.sign(report.current.eps - report.expectedEps));
      const event = financialEvents.find(item => item.id === report.id);
      assert.ok(event);
      assert.equal(event.day, report.day);
      assert.equal(event.change, report.change);
      assert.ok(event.title.includes(report.current.eps.toFixed(2)));
    }
    for (const [key, clue] of Object.entries(clues)) {
      const event = events.find(item => item.id === clue.stock && item.day === clue.target);
      assert.ok(event, `missing event for clue ${key}, seed ${seed}`);
      assert.equal(clueOutcome(game, key), 'pending');
      game.day = clue.target;
      const expected = Math.sign(event.change) === clue.direction ? 'confirmed' : 'false';
      assert.equal(clueOutcome(game, key), expected, `seed ${seed}, ${key}`);
      outcomes.add(expected);
      game.day = 0;
    }
  }
  assert.deepEqual(outcomes, new Set(['confirmed', 'false']));
});

test('news and financial releases appear on their scheduled days and drive the prices', () => {
  for (const seed of seeds) {
    const game = createGame(seed);
    const { events, financialEvents } = scenarioFor(game);
    const scheduled = [...events, ...financialEvents];
    const keys = scheduled.map(event => `${event.id}:${event.day}`);
    assert.equal(new Set(keys).size, keys.length, `overlap in seed ${seed}`);
    for (let day = 0; day <= 60; day++) {
      const published = news(game);
      assert.ok(published.every(item => item.day <= day), `premature publication, seed ${seed}, day ${day}`);
      for (const event of scheduled) {
        assert.equal(published.filter(item => item.id === event.id && item.title === event.title).length,
          Number(event.day <= day), `seed ${seed}, day ${day}, ${event.title}`);
      }
      if (day === 60) break;
      const tomorrow = scheduled.filter(event => event.day === day + 1);
      const control = tomorrow.length ? structuredClone(game) : null;
      const before = Object.fromEntries(tomorrow.map(event => [event.id, game.market[event.id].price]));
      advanceDay(game);
      if (control) {
        advanceDay(control, {
          events: events.filter(event => event.day !== day + 1),
          reports: financialEvents.filter(event => event.day !== day + 1),
        });
        for (const event of tomorrow) {
          const actual = game.market[event.id], baseline = control.market[event.id];
          assert.ok(closeEnough(actual.price - baseline.price, before[event.id] * event.change, .021),
            `shock mismatch for ${event.title}, seed ${seed}`);
          if (event.change) {
            assert.equal(Math.sign(actual.price - before[event.id]), Math.sign(event.change),
              `close contradicts ${event.title}, seed ${seed}`);
          }
        }
      }
      for (const stock of STOCKS) {
        const candle = game.market[stock.id].history.at(-1);
        assert.ok(candle.low > 0 && candle.high >= Math.max(candle.open, candle.close)
          && candle.low <= Math.min(candle.open, candle.close) && candle.volume > 0,
        `invalid candle for ${stock.id}, seed ${seed}, day ${day + 1}`);
      }
    }
    assert.ok(validateSave(game), `invalid final save for seed ${seed}`);
  }
});

test('the classroom projection never exposes unreleased events or financial results', () => {
  for (const seed of seeds.slice(0, 20)) {
    const game = createGame(seed);
    const scenario = scenarioFor(game);
    unlock(game, 'source');
    for (let day = 0; day <= 60; day++) {
      const publicView = publicScenarioFor(game);
      assert.ok(publicView.events.every(event => event.day <= day));
      assert.ok(publicView.financialEvents.every(event => event.day <= day));
      const encoded = JSON.stringify(publicView);
      for (const event of [...scenario.events, ...scenario.financialEvents]) {
        if (event.day > day) assert.equal(encoded.includes(event.title), false,
          `future event exposed, seed ${seed}, day ${day}`);
      }
      for (const [id, report] of Object.entries(scenario.reports)) {
        const visible = publicView.reports[id];
        assert.ok(visible);
        assert.deepEqual(visible.previous, report.previous);
        assert.equal(visible.day, report.day);
        if (day < report.day) {
          assert.equal(Object.hasOwn(visible, 'current'), false);
          assert.equal(Object.hasOwn(visible, 'expectedEps'), false);
          assert.equal(Object.hasOwn(visible, 'surprise'), false);
          assert.equal(Object.hasOwn(visible, 'change'), false);
          assert.equal(Object.hasOwn(visible, 'result'), false);
          assert.equal(Object.hasOwn(visible, 'note'), false);
        } else {
          assert.deepEqual(visible.current, report.current);
        }
      }
      if (day < 60) advanceDay(game);
    }
  }
});

test('classroom participants see the same public story without future releases', async t => {
  const db = localDatabase();
  t.after(() => db.close());
  const service = new ClassroomService(new ClassroomStore(db), () => 100000);
  const room = await service.create('host', '情境驗證');
  const identity = {
    id: crypto.randomUUID(),
    name: '學生',
    secret: [...crypto.getRandomValues(new Uint8Array(32))].map(value => value.toString(16).padStart(2, '0')).join(''),
  };
  await service.join(room.code, identity);
  await service.control(room.code, 'host', { command: 'start', expectedDay: 0, requestId: crypto.randomUUID() });
  for (let day = 0; day <= 15; day++) {
    const full = (await service.currentRoom(room.code)).game;
    const scenario = scenarioFor(full);
    const teacher = await service.teacher(room.code, 'host');
    const student = await service.player(room.code, identity.id, identity.secret);
    assert.equal(student.game.seed, undefined);
    assert.equal(teacher.game.seed, undefined);
    assert.deepEqual(student.game.market, teacher.game.market);
    assert.deepEqual(news(student.game), news(teacher.game));
    const studentData = JSON.stringify(student.game), teacherData = JSON.stringify(teacher.game);
    for (const event of [...scenario.events, ...scenario.financialEvents]) {
      if (event.day <= day) continue;
      assert.equal(studentData.includes(event.title), false, `student received future news on day ${day}`);
      assert.equal(teacherData.includes(event.title), false, `teacher received future news on day ${day}`);
    }
    if (day < 15) {
      await service.control(room.code, 'host', { command: 'next', expectedDay: day, requestId: crypto.randomUUID() });
    }
  }
});

test('late students join both existing and new classrooms at the same market state', async t => {
  const db = localDatabase();
  t.after(() => db.close());
  const service = new ClassroomService(new ClassroomStore(db), () => 100000);
  for (const scenario of [false, true]) {
    const created = await service.create('host', '延後加入');
    const room = await service.store.room(created.code);
    room.game = createGame(room.seed, { scenario });
    assert.ok(await service.store.saveRoom(room));
    await service.control(room.code, 'host', { command: 'start', expectedDay: 0, requestId: crypto.randomUUID() });
    for (let day = 0; day < 10; day++) {
      await service.control(room.code, 'host', { command: 'next', expectedDay: day, requestId: crypto.randomUUID() });
    }
    const identity = {
      id: crypto.randomUUID(),
      name: '晚加入',
      secret: [...crypto.getRandomValues(new Uint8Array(32))].map(value => value.toString(16).padStart(2, '0')).join(''),
    };
    await service.join(room.code, identity);
    for (let day = 10; day < 15; day++) {
      await service.control(room.code, 'host', { command: 'next', expectedDay: day, requestId: crypto.randomUUID() });
    }
    const teacher = await service.teacher(room.code, 'host');
    const student = await service.player(room.code, identity.id, identity.secret);
    assert.equal(student.game.day, 15);
    assert.deepEqual(student.game.market, teacher.game.market);
    assert.deepEqual(news(student.game), news(teacher.game));
  }
});
