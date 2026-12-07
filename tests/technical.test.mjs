import test from 'node:test';
import assert from 'node:assert/strict';
import { createTechnicalState, nextTechnicalCandle, movingAverage, validTechnicalState } from '../dist/technical.js';
import { createGame, upgradeGame, advanceDay, trade, bank, totalAssets, validateSave } from '../dist/engine.js';

const stock = { risk: 1, etf: false };
function scenario(kind, eventDay = -1) {
  const rng = () => .5;
  const m = { price: 100, history: [], technical: createTechnicalState(rng, stock, 100, kind) };
  const length = m.technical.length;
  for (let day = 1; day <= length; day++) m.history.push(nextTechnicalCandle(rng, m, stock, { day, event: day === eventDay ? .08 : 0 }));
  return m;
}
const windowCloses = (m, a, b) => m.history.slice(Math.floor(m.history.length * a), Math.ceil(m.history.length * b)).map(c => c.close);
const avg = a => a.reduce((s, v) => s + v, 0) / a.length;

test('double bottom produces two troughs, a neckline rally and a retest', () => {
  const m = scenario('doubleBottom'), first = Math.min(...windowCloses(m, .12, .27)), second = Math.min(...windowCloses(m, .54, .68)), neck = Math.max(...windowCloses(m, .32, .46));
  assert.ok(Math.abs(first / second - 1) < .025);
  assert.ok(neck / first > 1.04);
  assert.ok(m.price > neck * 1.04);
  const breakout = Math.max(...windowCloses(m, .8, .87)), retest = Math.min(...windowCloses(m, .88, .95));
  assert.ok(breakout > retest && m.price > breakout);
});
test('double top reverses below the valley between its peaks', () => {
  const m = scenario('doubleTop'), first = Math.max(...windowCloses(m, .12, .27)), second = Math.max(...windowCloses(m, .54, .68)), neck = Math.min(...windowCloses(m, .32, .46));
  assert.ok(Math.abs(first / second - 1) < .025);
  assert.ok(first / neck > 1.04 && m.price < neck * .97);
});
test('head and shoulders has a higher head; inverse has a lower head', () => {
  const top = scenario('headShoulders'), bottom = scenario('inverseHeadShoulders');
  assert.ok(Math.max(...windowCloses(top, .35, .48)) > Math.max(...windowCloses(top, .1, .22)) * 1.02);
  assert.ok(Math.max(...windowCloses(top, .35, .48)) > Math.max(...windowCloses(top, .63, .75)) * 1.02);
  assert.ok(top.price < 100);
  assert.ok(Math.min(...windowCloses(bottom, .35, .48)) < Math.min(...windowCloses(bottom, .1, .22)) * .98);
  assert.ok(bottom.price > 100);
});
test('same consolidation can confirm or fail after an apparent breakout', () => {
  const confirmed = scenario('rangeBreakout'), failed = scenario('failedBreakout');
  assert.deepEqual(confirmed.history.slice(0, 24).map(c => c.close), failed.history.slice(0, 24).map(c => c.close));
  assert.ok(Math.max(...windowCloses(failed, .74, .85)) > 104);
  assert.ok(confirmed.price > 106 && failed.price < 101);
});
test('second bottom contracts in volume and the neckline breakout expands it', () => {
  const m = scenario('doubleBottom'), volumes = m.history.map(c => c.volume), n = volumes.length;
  const first = avg(volumes.slice(Math.floor(n * .12), Math.ceil(n * .24))), second = avg(volumes.slice(Math.floor(n * .54), Math.floor(n * .64)));
  const expansion = Math.max(...volumes.slice(Math.floor(n * .75)));
  assert.ok(second < first * .8);
  assert.ok(expansion > first * 1.5);
});
test('news creates a lasting repricing and elevated event-day volume', () => {
  const regular = scenario('uptrend'), shocked = scenario('uptrend', 8), event = shocked.history[7];
  assert.ok(event.open > shocked.history[6].close * 1.04);
  assert.ok(event.volume > regular.history[7].volume * 2);
  assert.ok(Math.abs(shocked.technical.origin - regular.technical.origin - Math.log1p(.08)) < 1e-10);
  assert.ok(shocked.price > regular.price * 1.06);
});
test('old saves gain technical state without changing assets, history or completed days', () => {
  const s = createGame(42); trade(s, '2801', 'buy', 100); bank(s, 'save', 10000);
  for (let i = 0; i < 12; i++) advanceDay(s);
  Object.values(s.market).forEach(m => delete m.technical);
  const before = structuredClone(s), assets = totalAssets(s);
  assert.ok(validateSave(s)); upgradeGame(s);
  assert.equal(s.day, before.day); assert.equal(totalAssets(s), assets); assert.deepEqual(s.holdings, before.holdings); assert.deepEqual(s.journal, before.journal);
  for (const id of Object.keys(s.market)) { assert.deepEqual(s.market[id].history, before.market[id].history); assert.ok(validTechnicalState(s.market[id].technical)); }
  const resumed = JSON.parse(JSON.stringify(s)); advanceDay(s); advanceDay(resumed); assert.deepEqual(s, resumed);
});
test('malformed persisted technical parameters are rejected', () => {
  const original = createGame(42);
  for (const change of [t => t.step = -1, t => t.length = 1, t => t.origin = null, t => t.amplitude = 9, t => t.anchors.reverse(), t => t.kind = 'unknown']) {
    const bad = structuredClone(original); change(bad.market['2801'].technical); assert.equal(validateSave(bad), false);
  }
});
test('moving averages use only the observed past, including at the edge of a viewport', () => {
  const history = Array.from({ length: 25 }, (_, i) => ({ close: i + 1 }));
  const ma5 = movingAverage(history, 5), ma20 = movingAverage(history, 20);
  assert.deepEqual(ma5.slice(0, 4), [null, null, null, null]); assert.equal(ma5[4], 3); assert.equal(ma5.at(-1), 23); assert.equal(ma20[19], 10.5);
  assert.deepEqual(movingAverage([...history, { close: 999999 }], 5).slice(0, 25), ma5);
  assert.equal(ma20.slice(-7)[0], null); assert.equal(ma20.slice(-7)[1], 10.5);
});
