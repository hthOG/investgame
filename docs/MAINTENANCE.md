# 未來交易所維護指南

使用 Node.js 22.13 以上版本。專案以原生 ES modules 運作，開發與測試不需要安裝第三方套件。

| 要修改的內容 | 先看這裡 | 驗證方式 |
| --- | --- | --- |
| 行情、下單、導覽、單人與課堂切換 | `dist/app.js` 的 render、handleButtonClick、handleAction、executePendingOrder | 搜尋股票、切換標的、確認和取消訂單，切換模式後檢查原存檔 |
| K 線、均線、查價、資產曲線 | `dist/charts.js`、`dist/technical.js` | 切換週期，以鍵盤和觸控查價，再離開持股頁確認 observer 已解除 |
| 銀行、持股、單人競賽排名、投資紀錄 | `dist/account-ui.js` | 空帳戶、有持倉、定存到期、結算四種狀態 |
| 數字格式、圖示、HTML 跳脫 | `dist/ui.js` | 中文暱稱、特殊字元、負數、兩位小數 |
| 成交費用、存款、換日、存檔相容性 | `dist/engine.js` | `node --test tests/engine.test.mjs tests/scenario-integration.test.mjs` |
| 單人存檔和舊資料匯入 | `dist/solo-saves.js` | `node --test tests/solo-saves.test.mjs` |
| 公告、已讀狀態和操作指南 | `dist/news-inbox.js`、`dist/game-guide.js` | `node --test tests/news.test.mjs`，再從「更多」開啟指南 |
| 課堂介面與連線 | `dist/classroom-ui.js`、`dist/classroom-client.js` | 房主開房，另一個瀏覽器加入、重整、回到單人模式 |
| 課堂 API 與房間狀態 | `worker/classroom.js` | 下方的併發測試 |
| 瀏覽器可取得的資料 | `worker/classroom-views.js` | 確認尚未公布的行情資訊、亂數種子與憑證不會被送出 |
| 資料庫讀寫 | `worker/store.js`、`drizzle/` | 本機 SQLite 測試及部署環境的 D1 驗證 |

## 多人操作的順序

1. 房主與玩家送出指令時，保留同一次操作的 requestId。伺服器記錄最近 50 個指令編號。重送同一筆交易時沿用原編號，避免重複成交。
2. currentRoom 檢查倒數，手動和自動換日都經過 advanceRoom。第 20、40 日暫停，第 60 日結算。玩家讀取帳戶時補齊尚未同步的交易日。
3. 交易必須符合當下交易日。memberUpdate 在同一個 SQL 敘述核對房間和玩家的 revision。更新失敗時要重新讀取資料，不能直接寫回剛才的餘額。
4. 以可公開的快照回應瀏覽器。房主名冊和個人交易頁有不同的資料需求。觀戰端透過 GET /api/classrooms/{code}/spectate 取得公開資料，使用 spectatorSnapshot，無需建立玩家帳戶。

## 提交前

```sh
node --test tests/concurrent-*.test.mjs
npm test
npm run build
```

第一行可單獨重跑團體測試。涵蓋 105 人搶 100 個名額、跨房隔離、重連、30 人交易、兩分頁同時下單、12 人與房主、觀眾同步到結算。每個案例使用獨立的記憶體 SQLite，無法據此推估正式站的網路延遲或 D1 容量。

直接編輯 dist 根目錄的原始檔。dist/client、dist/server 和 dist/.openai 由建置產生。新增瀏覽器模組放在 dist 根目錄，新增 Worker 依賴則在 scripts/build-worker.mjs 的 modules 陣列依相依順序登記。打包器支援具名匯入和直接匯出的 const、function、class。建置會用打包後的 Worker 檢查 API 並在記憶體內建立房間。

介面變更請用相同視窗寬度、交易日、引導步驟與資料比較。桌面與窄螢幕都要檢查。若使用 Prettier，請沿用專案設定並保留樣板字串中的空白。
