import { scenarioFor, STOCKS } from './engine.js';
import { money, esc as escapeText } from './ui.js';
const esc = (value) => escapeText(value ?? '');
const pct = (n) => `${n >= 0 ? '+' : ''}${Number(n).toFixed(2)}%`;
const status = (s) =>
  ({ waiting: '等待開盤', active: '交易中', paused: '暫停交易', finished: '已結束' })[s] || '同步中';
export function renderClassroom(client, selectedStudent) {
  const error = client.error
    ? `<div class="info-banner class-error" role="alert">${esc(client.error)}</div>`
    : '';
  if (!client.active) {
    const params = new URLSearchParams(location.search);
    const joiningCode = esc(params.get('room') || '');
    const watchingCode = esc(params.get('watch') || joiningCode);
    const disabled = client.busy ? 'disabled' : '';
    const watchForm =
      `<section class="panel">
      <div class="panel-header"><h2>加入觀戰</h2></div>
      <div class="panel-body">
        ` +
      `<form id="class-watch-form" class="form-stack">
          <label>班級代碼<input id="class-watch-code" maxlength="6" placeholder="六位代碼" autocomplete="off" required value="${watchingCode}"></label>
          ` +
      `<button class="button primary" ${disabled}>開始觀戰</button>
        </form>
        <p class="muted-copy">免填名稱。可同步看盤與閱讀公開新聞。</p>
      </div>
    </section>`;
    const joinForm =
      `<section class="panel">
      <div class="panel-header"><h2>參賽</h2></div>
      <div class="panel-body">
        ` +
      `<form id="class-join-form" class="form-stack">
          <label>班級代碼<input id="class-code" maxlength="6" placeholder="六位代碼" autocomplete="off" required value="${joiningCode}"></label>
          ` +
      `<label>組名、座號或暱稱<input id="class-student-name" maxlength="30" autocomplete="off" required></label>
          ` +
      `<button class="button primary" ${disabled}>加入課堂</button>
        </form>
        <p class="muted-copy">小組競賽可由一位代表使用組名加入並下單。</p>
      </div>
    </section>`;
    return (
      `${error}<p class="mode-back"><button class="text-button" data-view="modes">回模式選擇</button></p>
      ` +
      `<div class="classroom-entry">
        ${params.has('watch') ? watchForm + joinForm : joinForm + watchForm}
        ` +
      `<section class="panel"><div class="panel-header"><h2>主辦房間</h2></div>
          <div class="panel-body">
            ` +
      `<form id="class-create-form" class="form-stack">
              <label>房間名稱<input id="class-name" maxlength="60" placeholder="例如：投資入門 101" required></label>
              ` +
      `<button class="button primary" ${disabled}>建立房間</button>
            </form>
            <p class="muted-copy">免登入。此瀏覽器會保留房間控制權。</p>
          </div>
        </section>
      </div>`
    );
  }
  if (!client.payload)
    return `${error}<section class="panel"><div class="empty-state">正在恢復課堂連線。<br><button class="text-button" data-action="class-leave">回到單人模式</button></div></section>`;
  const { room } = client.payload;
  const head =
    `<section class="panel class-room-head"><div><span class="class-room-name">${esc(room.name)}</span>` +
    `<div class="class-code-display">${room.code}<div class="class-invite"><button class="text-button" data-action="class-copy">複製參賽連結</button>` +
    `<button class="text-button" data-action="class-copy" data-invite="watch">複製觀戰連結</button></div></div></div>` +
    `<div class="class-room-status"><span>${status(room.status)} · 第 ${room.day} / 60 日</span><small>${client.connected ? '連線正常' : '連線中斷'}</small></div></section>`;
  if (client.role === 'student')
    return (
      `${error}${head}<section class="panel"><div class="panel-header"><h2>${esc(client.payload.member.name)}</h2>` +
      `<small>學生</small></div><div class="panel-body"><p class="section-copy">${room.status === 'waiting' ? '等待老師開始課程。' : room.status === 'paused' ? '老師已暫停，全班暫停下單。' : room.status === 'finished' ? '課程已完成，可至投資組合查看結果。' : '交易中。換日、暫停與結算由老師控制。'}</p>` +
      `<div class="form-actions"><button class="button primary" data-view="market">查看行情</button><button class="button secondary" data-view="portfolio">投資組合</button>` +
      `<button class="text-button" data-action="class-leave">離開課堂</button></div><p class="muted-copy">進度由伺服器保存，重新連線會同步目前交易日。此裝置保留加入憑證，請勿清除網站資料。</p></div></section>`
    );
  const { events, financialEvents } = scenarioFor(client.payload.game);
  const published = [...events, ...financialEvents]
    .filter((event) => event.day <= room.day)
    .sort((a, b) => b.day - a.day);
  const students = [...(client.payload.students || [])].sort((a, b) => b.totalAssets - a.totalAssets),
    selected = students.find((s) => s.id === selectedStudent);
  return `${error}${head}${roomControls(room, client)}${studentRoster(students)}${studentDetails(selected)}${publishedNews(published)}`;
}
function roomControls(room, client) {
  return (
    `<section class="panel class-controls"><div><strong>全班進度</strong><span>固定每交易日 45 秒</span></div>` +
    `<div class="form-actions"><button class="button primary" data-class-command="start" ${room.status === 'active' || room.status === 'finished' || client.busy ? 'disabled' : ''}>${room.status === 'waiting' ? '開始課程' : '繼續交易'}</button>` +
    `<button class="button secondary" data-class-command="pause" ${room.status !== 'active' || client.busy ? 'disabled' : ''}>暫停交易</button>` +
    `<button class="button secondary" data-class-command="next" ${['waiting', 'finished'].includes(room.status) || client.busy ? 'disabled' : ''}>下一交易日</button>` +
    `<button class="text-button" data-action="class-leave">返回單人模式</button></div></section>`
  );
}
function studentRoster(students) {
  return (
    `<section class="panel"><div class="panel-header"><h2>參賽排名 <small>${students.length} 組／人</small></h2>` +
    `<button class="text-button" data-action="class-export">匯出班級紀錄</button></div><div class="table-container">` +
    `<table class="class-roster"><thead><tr><th scope="col">名次</th><th scope="col">組名／座號／暱稱</th><th scope="col">狀態</th>` +
    `<th class="right">總資產</th><th class="right">報酬率</th><th class="right">可用現金</th><th class="right">持股</th></tr></thead>` +
    `<tbody>${students
      .map(
        (s) =>
          `<tr><td>${students.findIndex((row) => row.totalAssets === s.totalAssets) + 1}</td><td>${esc(s.name)}${s.joinDay ? `<small class="late-join">第 ${s.joinDay} 日加入</small>` : ''}</td>` +
          `<td><span class="${s.online ? 'class-online' : 'neutral'}">${s.online ? '在線' : '離線'}</span></td>` +
          `<td class="right">$${money(s.totalAssets)}</td><td class="right ${s.returnPercent >= 0 ? 'up' : 'down'}">${pct(s.returnPercent)}</td>` +
          `<td class="right">$${money(s.cash)}</td><td class="right"><button class="text-button guide-link" data-student="${s.id}">${s.holdings.length} 檔 · 查看</button></td></tr>`,
      )
      .join(
        '',
      )}</tbody></table></div>${!students.length ? '<div class="empty-state">尚無參賽者。可分享班級代碼或參賽連結。</div>' : ''}</section>`
  );
}
function studentDetails(selected) {
  return `${
    selected
      ? `<section class="panel"><div class="panel-header"><h2>${esc(selected.name)} · 持股明細</h2><button class="text-button" data-student="">收起</button></div>` +
        `<div class="table-container"><table><thead><tr><th>標的</th><th class="right">股數</th><th class="right">成本均價</th>` +
        `<th class="right">現價</th><th class="right">持股市值</th></tr></thead><tbody>${selected.holdings.map((h) => `<tr><td>${h.id} ${esc(h.name)}</td><td class="right">${money(h.qty)}</td><td class="right">${money(h.cost / h.qty, 2)}</td><td class="right">${money(h.price, 2)}</td><td class="right">$${money(h.value)}</td></tr>`).join('')}</tbody></table></div>${!selected.holdings.length ? '<div class="empty-state">尚無持股。</div>' : ''}</section>`
      : ''
  }`;
}
function publishedNews(published) {
  return (
    `<section class="panel"><div class="panel-body class-news-schedule"><details><summary>已公布新聞與事件衝擊</summary>` +
    `<p class="muted-copy">衝擊為額外疊加幅度；當日實際總漲跌仍包含技術行情。</p><div class="table-container"><table><thead>` +
    `<tr><th>交易日</th><th>標的</th><th>新聞</th><th class="right">額外衝擊</th><th>發布狀態</th></tr></thead><tbody>${published.map((e) => `<tr><td>${e.day}</td><td>${STOCKS.find((s) => s.id === e.id).name}</td><td>${e.title}</td><td class="right ${e.change > 0 ? 'up' : 'down'}">${pct(e.change * 100)}</td><td>已發布</td></tr>`).join('')}</tbody></table></div>${published.length ? '' : '<p class="muted-copy">目前尚無影響行情的公告。</p>'}</details></div></section>`
  );
}

export function renderRoomHistory(client) {
  const rooms = new Map(client.rooms.map((room) => ['teacher:' + room.code, room]));
  const entries = [
    ...client.history.map((session) => {
      const key = session.role + ':' + session.code;
      const room = rooms.get(key);
      rooms.delete(key);
      return { ...session, ...room, key };
    }),
    ...[...rooms.values()].map((room) => ({ ...room, role: 'teacher' })),
  ];
  const labels = { teacher: '主辦', student: '參賽', spectator: '觀戰' };
  if (!entries.length) return '<p class="muted-copy">此瀏覽器尚無多人房間紀錄。</p>';
  return `<div class="mode-records">${entries
    .map(
      (entry) =>
        `
    <button class="owned-room mode-record" ${entry.key ? `data-resume-room="${esc(entry.key)}"` : `data-open-room="${esc(entry.code)}"`} ${client.busy ? 'disabled' : ''}>
      ` +
        `<span>${esc(entry.name || entry.code)}<small>${labels[entry.role]} · ${esc(entry.code)}${Number.isInteger(entry.day) ? ` · 第 ${entry.day} 日 · ${status(entry.status)}` : ''}</small></span>
      <span>開啟</span>
    </button>`,
    )
    .join('')}</div>`;
}
export function classroomCsv(payload) {
  const rows = [
    [
      '班級',
      '交易日',
      '座號或暱稱',
      '總資產',
      '報酬率%',
      '可用現金',
      '持股代號',
      '持股名稱',
      '股數',
      '市值',
    ],
  ];
  for (const s of payload.students || [])
    for (const h of s.holdings.length ? s.holdings : [null])
      rows.push([
        payload.room.name,
        payload.room.day,
        s.name,
        s.totalAssets,
        s.returnPercent.toFixed(2),
        s.cash,
        h?.id || '',
        h?.name || '',
        h?.qty || 0,
        h?.value || 0,
      ]);
  return (
    '\uFEFF' +
    rows
      .map((r) =>
        r
          .map((v) => {
            let text = String(v);
            if (typeof v === 'string' && /^[=+@-]/.test(text)) text = "'" + text;
            return `"${text.replaceAll('"', '""')}"`;
          })
          .join(','),
      )
      .join('\r\n')
  );
}
