import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advanceDay, FINANCIAL_EVENTS, news, STOCKS, upgradeGame } from '../dist/engine.js';
import { REPORTS } from '../dist/fundamentals.js';
import { renderReports } from '../dist/reports-ui.js';
import { ClassroomService } from '../worker/classroom.js';

test('each company has two internally consistent quarters and its own release day', () => {
  assert.deepEqual(Object.keys(REPORTS), STOCKS.filter(s => !s.etf).map(s => s.id));
  assert.equal(new Set(FINANCIAL_EVENTS.map(e => e.day)).size, 8);
  for (const report of Object.values(REPORTS)) {
    for (const q of [report.previous, report.current]) {
      assert.equal(q.assets, q.liabilities + q.equity);
      assert.equal(q.net, q.revenue - q.costs - q.expenses + q.other - q.tax);
      assert.equal(q.freeCash, q.operatingCash - q.capex);
    }
    if (report.change) assert.equal(Math.sign(report.change), Math.sign(report.current.eps - report.expectedEps));
  }
  assert.ok(REPORTS['2804'].current.eps > REPORTS['2804'].previous.eps && REPORTS['2804'].change < 0);
  assert.ok(REPORTS['2802'].current.eps < REPORTS['2802'].previous.eps && REPORTS['2802'].change > 0);
  assert.equal(REPORTS['2805'].change, 0);
});

test('public news and financial statement values are released on the same day', () => {
  const s = createGame(42, { scenario: false });
  for (let day = 0; day <= 60; day++) {
    for (const e of FINANCIAL_EVENTS) {
      const published = day >= e.day;
      const articles = news(s).filter(item => item.report && item.id === e.id);
      assert.equal(articles.length, Number(published));
      if (published) assert.ok(articles[0].body.includes('公告前模擬法人共識'));
      const html = renderReports(s, STOCKS, e.id);
      const report = REPORTS[e.id];
      const epsRow = html.match(/每股盈餘（EPS）<\/th>(.*?)<\/tr>/)?.[1];
      assert.ok(epsRow.includes(`>${report.previous.eps.toFixed(2)}</td>`));
      assert.ok(epsRow.endsWith(published ? `>${report.current.eps.toFixed(2)}</td>` : '>—</td>'));
      assert.doesNotMatch(html, /市場預期|法人共識/);
      assert.equal(html.includes('公告日收盤漲跌'), published);
      assert.equal(html.includes('本季實際數字於公告後揭露'), !published);
    }
    if (day < 60) advanceDay(s);
  }
});

test('financial releases match their modeled shock across 40 seeds while other stocks retain their path', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = createGame(seed, { scenario: false });
    for (let day = 1; day <= 60; day++) {
      const e = FINANCIAL_EVENTS.find(event => event.day === day);
      const control = e && structuredClone(s);
      advanceDay(s);
      if (!e) continue;
      const previous = control.market[e.id].price;
      advanceDay(control, { reports: [] });
      const actual = s.market[e.id], baseline = control.market[e.id];
      assert.ok(Math.abs(actual.price - baseline.price - previous * e.change) <= .011, `seed ${seed}, day ${day}`);
      const candle = actual.history.at(-1), noReport = baseline.history.at(-1);
      assert.ok(Math.abs(candle.open - noReport.open - previous * e.change * .55) <= .011);
      assert.ok(Math.abs(actual.technical.origin - baseline.technical.origin - Math.log1p(e.change)) < 1e-10);
      if (e.change) assert.ok(candle.volume > noReport.volume);
      else assert.deepEqual(actual, baseline);
      for (const st of STOCKS.filter(st => st.id !== e.id)) assert.deepEqual(s.market[st.id], control.market[st.id]);
    }
  }
});

test('upgraded classroom members and late arrivals get the same prices without retroactive repricing', () => {
  const room = { game: createGame(284, { scenario: false }) }, member = { game: createGame(284, { scenario: false }) };
  for (let day = 1; day <= 22; day++) {
    advanceDay(room.game, { reports: [] });
    if (day <= 6) advanceDay(member.game, { reports: [] });
  }
  const oldMarket = structuredClone(room.game.market);
  delete room.game.financialsFrom;
  delete member.game.financialsFrom;
  upgradeGame(room.game);
  assert.deepEqual(room.game.market, oldMarket);
  while (room.game.day < 32) advanceDay(room.game);
  const service = new ClassroomService();
  const late = { game: createGame(284, { scenario: false }) };
  for (const student of [member, late]) {
    service.sync(student, room);
    assert.deepEqual(student.game.market, room.game.market);
    assert.deepEqual(news(student.game), news(room.game));
  }
  assert.equal(news(room.game).some(n => n.report && n.day < 23), false);
  assert.ok(renderReports(room.game, STOCKS, '2801').includes('既有存檔補列財報'));
});
