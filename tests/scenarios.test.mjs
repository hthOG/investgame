import test from 'node:test';
import assert from 'node:assert/strict';
import { STOCKS, EVENTS, CLUES } from '../dist/engine.js';
import { createScenario } from '../dist/scenarios.js';

const inputs = { baseEvents: EVENTS, baseClues: CLUES, stocks: STOCKS };

test('scenarios produce many business outcomes with coherent dated events, reports and clues', () => {
  const combinations = new Set();
  const clueOutcomes = new Set();
  for (let seed = 1; seed <= 512; seed++) {
    const scenario = createScenario(seed, inputs);
    assert.deepEqual(scenario, createScenario(seed, inputs));
    const primary = {};
    for (const event of scenario.events) primary[event.id] ??= event;
    combinations.add(Object.keys(scenario.reports).map(id => Math.sign(primary[id].change)).join(','));
    assert.equal(new Set(Object.values(scenario.reports).map(report => report.day)).size, 8);
    for (const [id, report] of Object.entries(scenario.reports)) {
      assert.ok(report.day > primary[id].day);
      assert.ok(!scenario.events.some(event => event.id === id && event.day === report.day));
      for (const quarter of [report.previous, report.current]) {
        assert.equal(quarter.assets, quarter.liabilities + quarter.equity);
        assert.equal(quarter.net, quarter.revenue - quarter.costs - quarter.expenses + quarter.other - quarter.tax);
        assert.equal(quarter.freeCash, quarter.operatingCash - quarter.capex);
        assert.ok(quarter.cash >= 0 && quarter.cash <= quarter.assets);
      }
      assert.equal(Math.sign(report.current.operating - report.previous.operating), Math.sign(primary[id].change));
      if (report.change) assert.equal(Math.sign(report.change), Math.sign(report.current.eps - report.expectedEps));
      const announcement = scenario.financialEvents.find(event => event.id === id);
      assert.equal(announcement.day, report.day);
      assert.equal(announcement.change, report.change);
      assert.ok(announcement.title.includes(report.current.eps.toFixed(2)));
    }
    for (const clue of Object.values(scenario.clues)) {
      const event = scenario.events.find(item => item.id === clue.stock && item.day === clue.target);
      assert.ok(event);
      clueOutcomes.add(Math.sign(event.change) === clue.direction);
      assert.ok(clue.text.includes(`第 ${clue.target} 日`));
    }
  }
  assert.ok(combinations.size >= 100, `只有 ${combinations.size} 組不同企業事件方向`);
  assert.deepEqual([...clueOutcomes].sort(), [false, true]);
});
