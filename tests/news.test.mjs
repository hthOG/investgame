import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS, STOCKS, createGame, advanceDay, news } from '../dist/engine.js';

test('existing games retain their nine scheduled news releases without early publication', () => {
  assert.equal(EVENTS.length, 9); const s = createGame(42, { scenario: false });
  for (let day = 0; day <= 60; day++) {
    const published = news(s); assert.ok(published.every(n => n.day <= day)); assert.ok(published.every((n, i) => i === 0 || n.day <= published[i - 1].day));
    for (const e of EVENTS) assert.equal(published.filter(n => n.title === e.title).length, day >= e.day ? 1 : 0);
    if (day < 60) advanceDay(s);
  }
  for (const e of EVENTS) assert.equal(s.journal.filter(j => j.type === 'news' && j.title === e.title).length, 1);
});
test('news causal price shock, opening gap and permanent repricing match the schedule across 40 seeds', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = createGame(seed, { scenario: false });
    for (let day = 1; day <= 60; day++) {
      const e = EVENTS.find(e => e.day === day), before = e ? s.market[e.id].price : null, control = e ? structuredClone(s) : null;
      advanceDay(s);
      if (!e) continue;
      advanceDay(control, { events: [] });
      const actual = s.market[e.id], baseline = control.market[e.id];
      assert.ok(Math.abs((actual.price - baseline.price) - before * e.change) <= .011, `day ${day}, seed ${seed}: incorrect news shock`);
      assert.ok(Math.abs((actual.history.at(-1).open - baseline.history.at(-1).open) - before * e.change * .55) <= .011);
      assert.ok(Math.abs((actual.technical.origin - baseline.technical.origin) - Math.log1p(e.change)) < 1e-10);
      assert.equal(Math.sign(actual.price - before), Math.sign(e.change));
      assert.ok(actual.history.at(-1).volume > baseline.history.at(-1).volume * 1.3);
      for (const st of STOCKS.filter(st => st.id !== e.id)) assert.deepEqual(s.market[st.id], control.market[st.id]);
    }
  }
});
