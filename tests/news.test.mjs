import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS, STOCKS, createGame, advanceDay, news } from '../dist/engine.js';

test('existing games retain their nine scheduled news releases without early publication', () => {
  assert.equal(EVENTS.length, 9);
  const s = createGame(42, { scenario: false });
  for (let day = 0; day <= 60; day++) {
    const published = news(s);
    assert.ok(published.every((n) => n.day <= day));
    assert.ok(published.every((n, i) => i === 0 || n.day <= published[i - 1].day));
    for (const e of EVENTS)
      assert.equal(published.filter((n) => n.title === e.title).length, day >= e.day ? 1 : 0);
    if (day < 60) advanceDay(s);
  }
  for (const e of EVENTS)
    assert.equal(s.journal.filter((j) => j.type === 'news' && j.title === e.title).length, 1);
});
test('news causal price shock, opening gap and permanent repricing match the schedule across 40 seeds', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = createGame(seed, { scenario: false });
    for (let day = 1; day <= 60; day++) {
      const e = EVENTS.find((e) => e.day === day),
        before = e ? s.market[e.id].price : null,
        control = e ? structuredClone(s) : null;
      advanceDay(s);
      if (!e) continue;
      advanceDay(control, { events: [] });
      const actual = s.market[e.id],
        baseline = control.market[e.id];
      assert.ok(
        Math.abs(actual.price - baseline.price - before * e.change) <= 0.011,
        `day ${day}, seed ${seed}: incorrect news shock`,
      );
      assert.ok(
        Math.abs(actual.history.at(-1).open - baseline.history.at(-1).open - before * e.change * 0.55) <=
          0.011,
      );
      assert.ok(
        Math.abs(actual.technical.origin - baseline.technical.origin - Math.log1p(e.change)) < 1e-10,
      );
      assert.equal(Math.sign(actual.price - before), Math.sign(e.change));
      assert.ok(actual.history.at(-1).volume > baseline.history.at(-1).volume * 1.3);
      for (const st of STOCKS.filter((st) => st.id !== e.id))
        assert.deepEqual(s.market[st.id], control.market[st.id]);
    }
  }
});

test('important releases alert once, stay unread until read, and are isolated by game or room', async () => {
  const { NewsInbox, newsKey } = await import('../dist/news-inbox.js');
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const s = createGame(42, { scenario: false });
  const inbox = new NewsInbox(storage);
  const scope = 'solo:game-a';
  assert.deepEqual(inbox.update(scope, news(s)), []);
  for (let day = 1; day <= 4; day++) {
    advanceDay(s);
    assert.deepEqual(inbox.update(scope, news(s)), []);
  }
  advanceDay(s);
  const releases = inbox.update(scope, news(s));
  assert.ok(releases.length > 0);
  assert.ok(releases.every((item) => item.day === s.day));
  assert.equal(inbox.unreadCount, releases.length);
  assert.deepEqual(inbox.update(scope, news(s)), []);

  const restored = new NewsInbox(storage);
  assert.deepEqual(restored.update(scope, news(s)), []);
  assert.equal(restored.unreadCount, releases.length);
  assert.deepEqual(restored.update('room:ROOMAA', news(s)), []);
  assert.equal(restored.unreadCount, 0);
  restored.update(scope, news(s));
  restored.markRead([newsKey(releases[0])]);
  inbox.mergeRead();
  assert.equal(inbox.unreadCount, releases.length - 1);
  restored.markRead();
  assert.equal(restored.unreadCount, 0);

  for (let day = 6; day <= 10; day++) advanceDay(s);
  const catchup = restored.update(scope, news(s));
  assert.ok(catchup.some((item) => item.report));
  assert.ok(catchup.every((item) => item.day > 5));
});

test('an initial mid-game connection does not flag past announcements', async () => {
  const { NewsInbox } = await import('../dist/news-inbox.js');
  const inbox = new NewsInbox({
    getItem() {
      throw Error('Storage unavailable');
    },
    setItem() {
      throw Error('Storage unavailable');
    },
  });
  const s = createGame(42, { scenario: false });
  while (s.day < 10) advanceDay(s);
  assert.deepEqual(inbox.update('room:ROOMAA', news(s)), []);
  assert.equal(inbox.unreadCount, 0);
  while (s.day < 20) advanceDay(s);
  const newReleases = inbox.update('room:ROOMAA', news(s));
  assert.ok(newReleases.length > 0);
  assert.equal(inbox.unreadCount, newReleases.length);
  inbox.markRead();
  inbox.update('room:ROOMBB', news(s));
  inbox.update('room:ROOMAA', news(s));
  assert.equal(inbox.unreadCount, 0);
});
