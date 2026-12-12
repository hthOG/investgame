export function renderGuide(spectating, inClassroom) {
  const actions = (target, label) =>
    `<button class="text-button" data-guide-market="${target}">${label}</button>`;
  return `<div class="modal-copy game-guide">
    <p>${spectating ? '你正在跟著教室的交易日看盤，可以和組員討論行情與新聞。' : '你有 100 萬元模擬資金和 60 個交易日。先用一筆小額交易熟悉操作，再決定怎麼配置資金。'}</p>
    <section>
      <h3>從行情列表選一檔股票</h3>
      <div class="guide-example guide-market-example" aria-label="行情示意，晶曜半導體上漲 1.28%">
        <span><small>行情列表</small><strong>晶曜半導體</strong></span><b class="up">＋1.28%</b>
      </div>
      <p>點股票名稱查看 K 線、5／10／20 日均線和成交量。在圖上移動滑鼠、觸碰或使用左右方向鍵，可查看每日開盤、最高、最低、收盤價。紅色代表上漲，綠色代表下跌。</p>
      ${actions('quotes', '前往行情列表')}
    </section>
    <section>
      <h3>把新聞與股價放在一起看</h3>
      <p>在「消息」查看公開新聞，注意是哪一天發布、影響哪家公司。可以從新聞點進相關標的，比較公告前後的股價和成交量。${spectating ? '' : '有小道消息時，先用公開新聞與公司財報交叉確認。'}</p>
      <button class="text-button" data-view="news">前往市場新聞</button>
    </section>
    ${
      spectating
        ? ''
        : `<section>
      <h3>試算再送出第一筆交易</h3>
      <div class="guide-example guide-order-example" aria-label="下單示意，輸入 100 股，用加號增加至 200 股">
        <small>交易股數</small><div class="guide-example-controls"><span>−</span><strong>100 股</strong><span>＋</span></div>
        <small>按一下 ＋ 可加到 200 股</small>
      </div>
      <p>選擇「買進」或「賣出」，直接輸入整數股數，或用 ＋、− 每次調整 100 股。確認畫面會列出價格、費稅和實際支出或入帳，送出後立即成交。成交後可到「持股」看成本與損益。</p>
      ${actions('trade', '前往交易區')}
    </section>
    <section>
      <h3>推進交易日與查看結算</h3>
      <p>${inClassroom ? '由主辦者開始、暫停或換日。開盤後即可下單，第 60 日結算。' : '用上方的「下一交易日」手動換日，或啟動每 45 秒換日的「自動推進」。輸入、開啟確認視窗、抵達月底或切換到背景時，計時會暫停。'}期末以現金、持股市值與存款合計，可以在持股與投資紀錄查看結果。</p>
    </section>
    <section>
      <h3>費率與資金規則</h3>
      <p>現股以股為單位，禁止放空或借款。手續費 0.1425%，最低 20 元。賣出另收證交稅，股票 0.3%、ETF 0.1%。活存每 20 日付息 0.1%，20 日定存期滿 0.4%，40 日定存期滿 1.0%，提前解約退回本金。</p>
    </section>`
    }
    <section>
      <h3>模式選擇與進度</h3>
      <p>單人練習和單人競賽的存檔可從「模式」繼續。多人課堂由主辦者控制交易日，小組可派一人用組名參賽，其餘同學用同一組班級代碼觀戰。</p>
      <button class="text-button" data-view="modes">前往模式選擇</button>
    </section>
  </div>`;
}
