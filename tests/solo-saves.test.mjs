import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advanceDay, trade } from '../dist/engine.js';
import { SoloSaves } from '../dist/solo-saves.js';

test('previous saves migrate while each new game keeps its own progress', (t) => {
  const previous = createGame(2026);
  trade(previous, '2801', 'buy', 100);
  advanceDay(previous);
  const competition = createGame(2027, { competition: true });
  const data = new Map([
    ['future-exchange-save-v1', JSON.stringify(previous)],
    ['future-exchange-competition-v1', JSON.stringify(competition)],
  ]);
  const original = globalThis.localStorage;
  globalThis.localStorage = {
    get length() {
      return data.size;
    },
    key(index) {
      return [...data.keys()][index];
    },
    getItem(key) {
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
  };
  t.after(() => {
    if (original === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = original;
  });

  const saves = new SoloSaves();
  assert.equal(saves.latest('regular').game.day, 1);
  assert.equal(saves.latest('competition').game.seed, competition.seed);
  saves.save({ id: 'new-game', game: createGame(2028) });

  const reopened = new SoloSaves();
  assert.equal(reopened.latest('regular').id, 'new-game');
  assert.equal(reopened.records.get('previous-regular').game.holdings['2801'].qty, 100);
  assert.equal(reopened.list().length, 3);
  assert.equal(reopened.invalid, false);
});
