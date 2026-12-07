import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_DURATION_MS, createTradingClock } from '../dist/clock.js';
function fixture(onDay) {
  let time = 0, seq = 0, days = 0;
  const queue = new Map();
  const clock = createTradingClock({ now: () => time, schedule: (fn, delay) => { const id = ++seq; queue.set(id, { at: time + delay, fn }); return id; }, cancel: id => queue.delete(id), onDay: () => { days++; onDay?.(clock); } });
  const next = () => [...queue.entries()].sort((a, b) => a[1].at - b[1].at)[0];
  return { clock, get days() { return days; }, get queued() { return queue.size; }, advance(ms) { const end = time + ms; let item; while ((item = next()) && item[1].at <= end) { time = item[1].at; queue.delete(item[0]); item[1].fn(); } time = end; }, stall(ms) { time += ms; const item = next(); if (item) { queue.delete(item[0]); item[1].fn(); } } };
}
test('a day is fixed at exactly 45 seconds with no speed setting', () => {
  assert.equal(DAY_DURATION_MS, 45000); const f = fixture(); f.clock.start(); f.advance(44999); assert.equal(f.days, 0); assert.equal(f.clock.remainingMs, 1); f.advance(1); assert.equal(f.days, 1); assert.equal(f.clock.remainingMs, 45000);
});
test('each subsequent trading day gets a full 45 seconds', () => {
  const f = fixture(); f.clock.start(); f.advance(90000); assert.equal(f.days, 2); f.advance(44999); assert.equal(f.days, 2); f.advance(1); assert.equal(f.days, 3);
});
test('pausing for an order preserves remaining time without advancing days', () => {
  const f = fixture(); f.clock.start(); f.advance(10000); f.clock.pause(); assert.equal(f.clock.remainingMs, 35000); assert.equal(f.queued, 0); f.advance(180000); assert.equal(f.days, 0); f.clock.start(); f.advance(34999); assert.equal(f.days, 0); f.advance(1); assert.equal(f.days, 1);
});
test('repeated start does not create duplicate timers', () => {
  const f = fixture(); f.clock.start(); f.clock.start(); f.clock.start(); assert.equal(f.queued, 1); f.advance(45000); assert.equal(f.days, 1); assert.equal(f.queued, 1);
});
test('a delayed callback never skips multiple trading days', () => {
  const f = fixture(); f.clock.start(); f.stall(180000); assert.equal(f.days, 1); assert.equal(f.clock.remainingMs, 45000); f.advance(44999); assert.equal(f.days, 1); f.advance(1); assert.equal(f.days, 2);
});
test('month-end callback can pause; manual advance or reset restores 45 seconds', () => {
  const f = fixture(clock => clock.pause()); f.clock.start(); f.advance(45000); assert.equal(f.days, 1); assert.equal(f.clock.running, false); assert.equal(f.queued, 0); f.advance(90000); assert.equal(f.days, 1); f.clock.start(); f.advance(30000); f.clock.pause(); assert.equal(f.clock.remainingMs, 15000); f.clock.reset(); assert.equal(f.clock.remainingMs, 45000); assert.equal(f.clock.running, false);
});
