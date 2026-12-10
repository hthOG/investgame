import test from 'node:test';
import assert from 'node:assert/strict';
import { createTechnicalState, nextTechnicalCandle, validTechnicalState } from '../dist/technical.js';

const stock = { risk: 1, etf: false };
function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function market(seed) {
  const rng = seeded(seed);
  return { rng, value: { price: 100, history: [], technical: createTechnicalState(rng, stock, 100, undefined, false, { natural: true }) } };
}

test('natural charts vary without turning every pivot into a doji or a repeated setup', () => {
  let total = 0, dojis = 0, engulfing = 0, harami = 0, gaps = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const { rng, value } = market(seed);
    for (let day = 1; day <= 90; day++) {
      const previous = value.history.at(-1);
      const candle = nextTechnicalCandle(rng, value, stock, { day });
      assert.ok(validTechnicalState(value.technical));
      assert.equal(value.technical.version, 2);
      assert.ok(candle.low > 0 && candle.low <= Math.min(candle.open, candle.close));
      assert.ok(candle.high >= Math.max(candle.open, candle.close) && candle.volume > 0);
      total++;
      if ((Math.abs(candle.close - candle.open) / (candle.high - candle.low)) < .1) dojis++;
      if (previous) {
        const rising = candle.close > candle.open;
        const priorRising = previous.close > previous.open;
        const high = Math.max(candle.open, candle.close), low = Math.min(candle.open, candle.close);
        const priorHigh = Math.max(previous.open, previous.close), priorLow = Math.min(previous.open, previous.close);
        if (rising !== priorRising && high > priorHigh && low < priorLow) engulfing++;
        if (rising !== priorRising && high < priorHigh && low > priorLow) harami++;
        if (candle.low > previous.high || candle.high < previous.low) gaps++;
      }
      value.history.push(candle);
    }
  }
  assert.ok(dojis / total < .15);
  assert.ok(dojis > 10 && engulfing > 10 && harami > 10 && gaps > 10);
});

test('news retains its signed price shock and does not alter unrelated random draws', () => {
  for (let seed = 1; seed <= 50; seed++) {
    for (const event of [-.08, .08]) {
      const actual = market(seed), control = market(seed);
      for (let day = 1; day <= 30; day++) {
        for (const m of [actual, control]) m.value.history.push(nextTechnicalCandle(m.rng, m.value, stock, { day }));
      }
      const before = actual.value.price;
      const a = nextTechnicalCandle(actual.rng, actual.value, stock, { day: 31, event });
      const b = nextTechnicalCandle(control.rng, control.value, stock, { day: 31 });
      assert.ok(Math.abs(a.close - b.close - before * event) <= .011);
      assert.ok(Math.abs(a.open - b.open - before * event * .55) <= .011);
      assert.equal(Math.sign(a.close - before), Math.sign(event));
      assert.ok(a.volume > b.volume * 1.3);
    }
  }
});
