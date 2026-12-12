import { money, percent, signClass, icon, esc, stockSymbol } from './ui.js';
import { STOCKS, INITIAL_CASH, totalAssets, stockValue, benchmark, clueOutcome } from './engine.js';
import { competitionStandings } from './competition.js';
function allocation(state) {
  const total = totalAssets(state),
    fixed = state.deposits.reduce((a, d) => a + d.amount, 0),
    parts = [
      { name: '股票與 ETF', amount: stockValue(state), color: '#275c48' },
      { name: '可用現金', amount: state.cash, color: '#93b8cd' },
      { name: '活期存款', amount: state.savings, color: '#cfb6ed' },
      { name: '定期存款', amount: fixed, color: '#ddb987' },
    ];
  return `<div class="allocation-bar">${parts.map((p) => `<span style="width:${(p.amount / total) * 100}%;background:${p.color}"></span>`).join('')}</div>${parts.map((p) => `<div class="allocation-row"><span><i style="background:${p.color}"></i>${p.name}</span><strong>$${money(p.amount)} <small>${money((p.amount / total) * 100, 1)}%</small></strong></div>`).join('')}`;
}
export function renderPortfolio(state) {
  const holdings = STOCKS.filter((st) => state.holdings[st.id]),
    returns = (totalAssets(state) / INITIAL_CASH - 1) * 100;
  return (
    `${
      state.finished
        ? `<div class="scorecard"><h2>${returns > benchmark(state) ? '本局報酬高於比較基準' : '本局報酬未超過比較基準'}</h2>` +
          `<p>挑戰報酬 ${percent(returns)}，同期未來 50 ETF ${percent(benchmark(state))}。回顧消息判讀、交易成本與資產配置，準備你的下一次出發。</p>` +
          `<button class="text-button guide-link" data-action="result">結算明細</button></div>`
        : ''
    }` +
    `<div class="wide-layout portfolio-layout"><div class="stack"><section class="panel"><div class="panel-header">` +
    `<h2>資產走勢</h2><small>${state.day ? `準備日至第 ${state.day} 交易日` : '準備日'}</small></div><div class="panel-body history-chart">${state.day || state.trades || state.equity[0] !== INITIAL_CASH ? '<div class="equity-plot"></div>' : '<div class="equity-start"><strong>起點 $1,000,000</strong><p>開始交易後，這裡會記錄你的資產變化。</p></div>'}</div></section>` +
    `<section class="panel"><div class="panel-header"><h2>我的持股</h2><small>成本包含買進手續費</small></div>${
      holdings.length
        ? `<div class="table-container"><table><thead><tr><th>標的</th><th class="right">股數</th><th class="right">均價 / 現價</th>` +
          `<th class="right">未實現損益</th><th></th></tr></thead><tbody>${holdings
            .map((st) => {
              const h = state.holdings[st.id],
                val = h.qty * state.market[st.id].price,
                profit = val - h.cost;
              return (
                `<tr><td><div class="stock-cell">${stockSymbol(st)}<span><strong>${st.name}</strong><small>${st.id}</small></span></div></td>` +
                `<td class="right">${money(h.qty)}</td><td class="right">${money(h.cost / h.qty, 2)}<br><small class="neutral">${money(state.market[st.id].price, 2)}</small></td>` +
                `<td class="right ${signClass(profit)}">${profit >= 0 ? '+' : '−'}$${money(Math.abs(profit))}<br>` +
                `<small>${percent((profit / h.cost) * 100)}</small></td><td><button class="text-button guide-link" data-select="${st.id}">交易</button></td></tr>`
              );
            })
            .join('')}</tbody></table></div>`
        : `<div class="empty-state">${icon('wallet')}<strong>尚無持股</strong>成交後將顯示持股、成本與損益。<br><button class="button secondary" data-view="market">前往市場挑選標的</button></div>`
    }</section></div>` +
    `<div class="stack"><section class="panel"><div class="panel-header"><h2>資產配置</h2><small>TWD</small></div>` +
    `<div class="panel-body">${allocation(state)}</div></section><section class="panel"><div class="panel-header">` +
    `<h2>投資表現</h2></div><div class="panel-body metric-list">${metric('未實現損益', `$${money(stockValue(state) - Object.values(state.holdings).reduce((a, h) => a + h.cost, 0))}`)}${metric('已實現損益', `$${money(state.realized)}`)}${metric('累計銀行利息', `$${money(state.interest, 2)}`)}${metric('累計交易費稅', `$${money(state.fees)}`)}${metric('最大資產回落', `${money(state.maxDrawdown, 2)}%`)}` +
    `<p class="muted-copy">期末以持股市值結算，不強制賣出；未實現損益尚未扣除賣出費用。</p></div></section></div></div>`
  );
}
function metric(label, value) {
  return `<div class="allocation-row"><span>${label}</span><strong>${value}</strong></div>`;
}
export function renderBank(state) {
  return (
    `<div class="wide-layout"><div class="stack"><section class="panel bank-card"><div class="panel-header">` +
    `<h2>${icon('bank')}活期存款</h2><span class="rate-badge">每月 0.1%</span></div><div class="panel-body">` +
    `<div class="bank-card-balance">$ ${money(state.savings, 2)}</div><form id="savings-form" class="form-stack">` +
    `<label>存入 / 提領金額<input id="savings-amount" type="number" min="1" step="1" inputmode="numeric" value="10000" required ${state.finished ? 'disabled' : ''}></label>` +
    `<div class="form-actions"><button class="button primary" name="operation" value="save" ${state.finished ? 'disabled' : ''}>存入活存</button>` +
    `<button class="button secondary" name="operation" value="withdraw" ${state.finished ? 'disabled' : ''}>提領至現金</button></div></form>` +
    `<small>隨時存提，於第 20、40、60 日按當日活存餘額付息。提領後即可用於股票交易。</small></div></section><section class="panel bank-card">` +
    `<div class="panel-header"><h2>${icon('clock')}定期存款</h2><span class="rate-badge">最高 1.0%</span></div>` +
    `<div class="panel-body"><p class="section-copy">到期本息自動轉入可用現金。</p><form id="fixed-form" class="form-stack">` +
    `<label>存款期限<select id="fixed-term"><option value="20">一個月（20 日）· 期滿 0.4%</option><option value="40">二個月（40 日）· 期滿 1.0%</option></select></label>` +
    `<label>存款金額<input id="fixed-amount" type="number" min="1" step="1" inputmode="numeric" value="50000" required ${state.finished ? 'disabled' : ''}></label>` +
    `<button class="button primary" ${state.finished ? 'disabled' : ''}>建立定存</button></form><small>到期自動退還本金與利息至可用現金。提前解約只退本金；到期日必須在第 60 日以內。</small></div></section></div>` +
    `<div class="stack"><section class="panel"><div class="panel-header"><h2>進行中的定存</h2><small>${state.deposits.length} 筆</small></div>` +
    `<div class="panel-body">${
      state.deposits.length
        ? state.deposits
            .map(
              (d) =>
                `<article class="deposit-item"><div class="deposit-top"><strong>$ ${money(d.amount)}</strong>` +
                `<span class="rate-badge">${d.term === 20 ? '一' : '二'}個月</span></div><div class="deposit-meta">第 ${d.maturity} 日到期 · 預計利息 $${money(d.amount * d.rate, 2)}</div>` +
                `<div class="progress-track"><span style="width:${(1 - (d.maturity - state.day) / d.term) * 100}%"></span></div>` +
                `<div class="progress-meta"><span>剩餘 ${d.maturity - state.day} 日</span><button class="text-button" data-cancel="${d.id}">提前解約</button></div></article>`,
            )
            .join('')
        : `<div class="empty-state">${icon('clock')}<strong>尚無定存</strong>建立後顯示本金、利息及到期日。</div>`
    }</div></section>` +
    `<section class="panel"><div class="panel-header"><h2>資金概況</h2></div><div class="panel-body">${metric('可用現金', `$${money(state.cash)}`)}${metric('活存餘額', `$${money(state.savings, 2)}`)}${metric('定存本金', `$${money(state.deposits.reduce((a, d) => a + d.amount, 0))}`)}${metric('已領利息', `$${money(state.interest, 2)}`)}</div></section></div></div>` +
    `<aside class="bank-rate-note"><strong>遊戲利率</strong><p>每 20 個交易日為一個月。各項利率均為遊戲期間利率，非真實銀行年利率。所有存款本金都計入總資產。</p></aside>`
  );
}
export function renderCompetition(state) {
  const standings = competitionStandings(state, totalAssets);
  const day = state.finished ? '最終排名' : state.day ? `截至第 ${state.day} 交易日` : '準備日';
  return (
    `<section class="panel">
    <div class="panel-header"><h2>競賽排名</h2><small>${day}</small></div>
    ` +
    `<div class="table-container"><table class="competition-table">
      <thead><tr><th scope="col">名次</th>` +
    `<th scope="col">參賽者</th><th scope="col" class="right">總資產</th><th scope="col" class="right">報酬率</th></tr></thead>
      ` +
    `<tbody>${standings
      .map(
        (row) =>
          `<tr${row.isPlayer ? ' class="competition-player"' : ''}>
        <td>${standings.findIndex((entry) => entry.assets === row.assets) + 1}</td>
        ` +
          `<th scope="row">${esc(row.name)}</th>
        <td class="right">$${money(row.assets, 2)}</td>` +
          `<td class="right ${signClass(row.returnRate)}">${percent(row.returnRate)}</td>
      </tr>`,
      )
      .join('')}</tbody>
    </table></div>
    ` +
    `<div class="panel-body form-actions">
      <button class="button primary" data-view="market">前往市場</button>
      ` +
    `<button class="button secondary" data-action="competition-leave">返回一般單人</button>
    </div>
  </section>
  ` +
    `<section class="panel"><div class="panel-header"><h2>對手最近操作</h2></div><div class="panel-body">
    ${standings
      .filter((row) => !row.isPlayer)
      .map(
        (row) =>
          `<div class="allocation-row competition-activity">
      <strong>${esc(row.name)}</strong>
      ` +
          `<div class="competition-actions">${row.lastAction
            .split('\n')
            .map((action) => `<div>${esc(action.split('，', 1)[0])}</div>`)
            .join('')}</div>
    </div>`,
      )
      .join('')}
  </div></section>`
  );
}
export function renderJournal(state, journalFilter) {
  const items = state.journal.filter(
    (j) =>
      journalFilter === 'all' ||
      (journalFilter === 'trade'
        ? ['buy', 'sell'].includes(j.type)
        : journalFilter === 'bank'
          ? ['bank', 'interest'].includes(j.type)
          : ['intel', 'news'].includes(j.type)),
  );
  return (
    `<div class="wide-layout"><section class="panel"><div class="panel-header"><h2>決策時間線</h2><button class="text-button" data-action="export">${icon('download')} 匯出紀錄</button></div>` +
    `<div class="table-toolbar"><div class="segmented">${[
      ['all', '全部'],
      ['trade', '交易'],
      ['bank', '銀行'],
      ['intel', '消息'],
    ]
      .map(
        ([key, label]) =>
          `<button data-journal-filter="${key}" class="${journalFilter === key ? 'active' : ''}">${label}</button>`,
      )
      .join('')}</div></div>` +
    `<div class="journal-list">${
      items.length
        ? items
            .map(
              (j) =>
                `<article class="journal-item"><span class="journal-icon">${icon(j.type === 'intel' ? 'spy' : j.type === 'news' ? 'news' : ['bank', 'interest'].includes(j.type) ? 'bank' : 'coins')}</span>` +
                `<div class="journal-info"><h3>${esc(j.title)}</h3><p>${esc(j.detail || (j.type === 'news' ? '事件已公開，可至市場新聞閱讀完整內容。' : '資金異動已記錄'))}</p></div>` +
                `<div class="journal-amount ${signClass(j.amount)}">${j.amount ? `${j.amount > 0 ? '+' : '−'}$${money(Math.abs(j.amount), 2)}` : '—'}` +
                `<small>第 ${j.day} 日</small></div></article>`,
            )
            .join('')
        : `<div class="empty-state">${icon('journal')}<strong>尚無紀錄</strong>成交、存提與情報事件會依時間列出。</div>`
    }</div></section>` +
    `<div class="stack"><section class="panel"><div class="panel-header"><h2>本局摘要</h2></div><div class="panel-body">${metric('挑戰進度', `${state.day} / 60 日`)}${metric('累計交易', `${state.trades} 筆`)}${metric('已發現情報', `${state.clues.length} / 5`)}${metric('情報方向應驗', `${state.clues.filter((c) => clueOutcome(state, c.key) === 'confirmed').length} 則`)}${metric('交易費用與稅', `$${money(state.fees)}`)}` +
    `<p class="muted-copy">進度只儲存在目前瀏覽器。清除網站資料會移除存檔；匯出紀錄可以保留本局決策。</p></div></section><section class="panel">` +
    `<div class="panel-header"><h2>投資人的小提醒</h2></div><div class="panel-body"><p class="section-copy">回顧時，除了「賺了多少」，也可以問自己：</p>` +
    `<p class="muted-copy">我為什麼買進？<br>我願意承受多少損失？<br>我有沒有把傳言當成事實？<br>下一次，我想做出什麼改變？</p></div></section></div></div>`
  );
}
