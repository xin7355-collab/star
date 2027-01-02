# 給 Codex（或其他 AI）的檢查說明：星命玄境 PWA

更新：2027-01-02（main 分支，版本 2026.12.18-92）。這份是給「幫忙找優化空間」的檢查者看的濃縮版。完整的規則在 `CLAUDE.md`、品質底線在 `CONSTRAINTS.md`、
每個設計決定的來龍去脈在 `docs/DECISIONS.md`。

## 請你做什麼

- **先只檢查、回報，不要直接改程式。** 使用者看過之後才決定要做哪幾項。
- 範圍：效能（特別是 iPhone 第一次打開）、記憶體、計算正確性、程式結構與可維護性、安全、測試與 CI。
- 每一項請寫：
  1. **在哪裡**：檔案與行號。
  2. **現在怎樣**：證據，例如量到的數字、重現步驟、相關程式片段。
  3. **建議怎麼改**。
  4. **預期效果**：盡量給數字，例如「首次下載少 xx KB」「某函式快 xx ms」。
  5. **風險**：會不會改壞什麼，現有哪個測試會保護。
  6. **工作量**。
- 依「效果 ÷ 風險」排序。沒有實際量或沒驗證的，請寫「推測，需要驗證」，不要寫成定論。
- 下面「已經看過、刻意不做的事」列的項目，除非你有新的證據，否則不用重提。

## 這是什麼

- 手機優先（iPhone）的星座、命理 PWA，台灣繁體中文介面。
- 功能：運勢（今天、這個月、今年順不順和怎麼做）、吉時擇日、近期提醒、偏財與樂透選號、星盤、八字、流年、紫微斗數、姓名學、血型、瑪雅曆、人類圖、農曆、
  多系統綜合解讀（可存成一張圖或 PDF 報告）、人生專題、工作與未來方向、開運佈置、家人關係、困境解惑（梅花易數、六爻）、配對、塔羅、掌紋。
- **全部在手機上計算。** 使用者的生日、名單、紀錄只存在手機（localStorage、IndexedDB），不會送到任何伺服器。
- 部署：GitHub Pages，全部測試綠燈才上線（`.github/workflows/test.yml` 的 `site`、`deploy`；Pages 的 Source 在 2026-12-23 切成 GitHub Actions，有紅燈就不上線、網站留在上一版），沒有後端。選用的 AI 短評是另外一個 Cloudflare Worker（`worker/`），只拿「期間」產生
  12 星座的通用文字，不收個資。
- 使用者沒有電腦，全部在 iPhone 上操作；程式由 AI 寫、直接合併到 main（沒有人逐行審），所以 CI 的關卡很重要。

## 技術與架構

- **不用框架、應用程式本身不需要打包**：原生 ES module，`index.html` → `js/app.js`。
  - 各分頁、命盤工具用 `import()` 用到才載入。
  - 第一次打開會用到的模組列在 `<link rel="modulepreload">`（`node scripts/gen-preload.mjs` 從 import 關係產生），讓瀏覽器一開始就平行下載。
- **第三方函式庫**由固定版本的 npm 套件打包成 `vendor/`（`npm run build:vendor`，esbuild）：
  - lunar-typescript 1.8.6：農曆、節氣、八字、黃曆。
  - iztro 2.6.5：紫微斗數。
  - astronomy-engine 2.1.19：星盤、星體位置。
  - MediaPipe tasks-vision 1.2.2：掌紋找手，按了才下載，已關掉它的使用量回報。
  - 授權全部是 MIT 或 Apache-2.0，登記在 `NOTICE.md`。
- **Service worker**（`sw.js`）：先用快取開（秒開、離線可用）。`ASSETS` 清單列出要快取的檔案，`VERSION` 改了就換新快取。
  每一版的快取裝好就不再改（不在背景更新），安裝時檢查 `js/version.js` 是同一版，避免新舊檔案混在一起。
  service worker 回的 `index.html` 把程式網址改成 `v/版本~打開的時間/js/…`（再對應回快取裡的檔案）：iPhone 的 Safari 重新載入時，
  上一頁預先載入過的同網址程式會直接從記憶體拿、不經過 service worker；帶版本才不會拿到上一版的，帶時間才不會一直拿到壞掉的那一份。
  `js/ui/update.js` 在打開和切回 App 時比對 `version.json`，有新版就請 service worker 更新；新版接手（`controllerchange`）就重載一次。
  用到才載入的檔案還是對不上時，`js/ui/stale-module.js` 自動重載一次，再壞就請使用者把 App 滑掉重開。
- **計算核心** `js/core/`：純函式，可以在 Node 直接測（單元測試覆蓋率約 99%）。畫面在 `js/views/`、共用元件在 `js/ui/`。
- 簡體字一律經 `js/core/zh.js` 轉成台灣繁中。

### 規模（2027-01-02 量的）

| 位置 | 檔案 | 行數 | 說明 |
|---|---|---|---|
| `js/core/` | 159 | 約 38,900 | 計算核心（最大的：`jobs.js` 149KB、`kangxi-data.js` 129KB 是產生的資料、`master-texts.js` 122KB、`topics.js` 96KB、`occupations.js` 81KB、`people-texts.js` 62KB） |
| `js/views/` | 40 | 約 11,000 | 分頁與命盤工具（`destiny.js` 有 19 個工具） |
| `js/ui/` | 48（含子資料夾 57） | 約 8,700 | DOM 小工具、圖卡、報告排版、人體圖、名詞白話、動畫、牌組倉庫、手部辨識 |
| `css/` | 8 | 約 2,200 | `tokens.css`（顏色、字級、間距、時長的變數）、`app.css`（128KB，gzip 33KB）、6 個用到才載入的動畫與分頁樣式 |
| `tests/` | 193 個單元測試檔＋1 個 E2E | 約 51,400 | 單元測試＋E2E（`tests/e2e/app.spec.js` 約 14,500 行） |
| `scripts/` | 29 | 約 6,400 | 產生檔、稽核、量測、CI 關卡 |

### 產生的檔案（改來源再重新產生，不要直接改）

| 檔案 | 怎麼產生 |
|---|---|
| `vendor/*` | `npm run build:vendor`（mediapipe 用 `npm run build:mediapipe`） |
| `worker/dist/star-ai-worker.js` | `npm run build:worker` |
| `index.html` 的 modulepreload 清單 | `node scripts/gen-preload.mjs` |
| `js/core/zh-data.js` | `python3 scripts/gen-zh-map.py` |
| `js/core/kangxi-data.js` | `python3 scripts/gen-kangxi.py` |
| `js/core/career-ids.js` | `node scripts/gen-career-ids.mjs` |
| `js/core/ephem-fix.js` | `python3 scripts/gen-ephem-fix.py` |
| `tests/fixtures/human-design-de440.csv` | `python3 scripts/gen-hd-reference.py` |
| `js/ui/illos/*.js`、`vendor/hairline/kernel.js` | `node scripts/build-illos.mjs` |
| `docs/img/*.svg` | `node scripts/diagrams.mjs` |

## 命理預警（2026-12-04 V1.0）

- `js/core/warnings.js`（流年、流月、神煞）、`js/core/warnings-base.js`（每筆的格式與流日）、`js/core/warning-texts.js`（文字）、
  `js/core/shensha-rules.js`（羊刃、飛刃、劫煞、災煞、白虎的查表與出處）。每筆預警是結構化資料（id、category、period、trigger、
  pillar、severity、school、score、sameAs、title、condition、position、explanation、advice），程式只看代號與型別。
- 規則（使用者確認過，**請不要建議改成全部扣分**）：新增的刑害破、半合、神煞在流年、流月只提醒、不扣分；流日的刑害破 -2、一天一次；
  同一對地支只扣一次；八字的一年從立春算。查法逐字核對過《三命通會》《協紀辨方書》，血刃因為沒有出處所以沒做（docs/DECISIONS.md）。
- 2026-12-08 加「今年要注意」（`js/core/warning-focus.js`）：一年的預警歸納成生活領域、附做法和依據，放在運勢（今年）和人生時間軸。
  交通只來自災煞、羊刃；仍不寫「一定、車禍」這類定論、不寫機率（使用者沒有同意放寬）。

## 資料與隱私（最重要的限制）

- 名單、紀錄存在 localStorage，自訂牌組的圖片存在 IndexedDB。
- 讀進來（包括匯入備份檔）都會經過白名單整理：`js/core/records.js` 的 `sanitizePerson`；工作那一塊用 `js/core/career-sanitize.js`。
- **不得新增任何把個資送出去的請求、分析或追蹤。** E2E 會監聽所有網路請求，有對外請求就失敗（測試只負責發現；真正擋住請求的是下面的 CSP）；`scripts/floor-guard.mjs`
  也會擋前端新增的 `fetch`、`sendBeacon`、`WebSocket`。
- `index.html` 最前面有內容安全政策（CSP，`<meta>`）：只准自己的網站、不准行內程式和 eval，瀏覽器本身就會擋下往別的網站送資料。
  `tests/csp.test.js` 鎖住規則，floor-guard 的 `csp-loosened` 擋放寬，每個 E2E 都監聽違規事件。
- 分享圖卡可以匿名（`js/core/privacy.js`）。八字的匿名圖另外講一份，不寫四柱和大運（`js/core/master-texts.js` 的 `baziCardAnon`）；其他圖的內容還是照生日算的，量到的數字在 `docs/DECISIONS.md` 2027-01-02。
- 網站有 `noindex`；repo 是公開的（Actions 分鐘數不限），所以文件不放個人資料。

## 品質關卡（`CONSTRAINTS.md`，CI 每次 push 都跑）

| 關卡 | 指令 | 現在 |
|---|---|---|
| 單元測試＋測試數 | `npm run test:coverage` | 1,726 個全過（底線 812） |
| 計算核心覆蓋率 | 同上（自己讀報表；Node 內建的門檻參數會捨去小數） | 行 99.8%、分支 97.31%、函式 99.65%（底線 98.5／90.5／97.5） |
| E2E（iPhone 13 尺寸，Chromium；CI 另跑 WebKit） | `npm run test:e2e` | 每種瀏覽器 240 項，全過（WebKit 略過 1 項手部辨識：Linux 版沒有 WebGL，要用 iPhone 驗） |
| 版面稽核（對比、觸控大小、焦點、320／390／1440 寬） | `npm run qa:design` | 219 張快照全部 CLEAN |
| 文案稽核（唸標題、結論和依據重複、術語沒白話、壞掉的字、老師口吻、對不上命盤等十類） | `npm run qa:copy` | 927 張卡 0 問題 |
| 品質底線沒被放寬（刪測試、加 skip、斷言變少、放寬門檻） | `node scripts/floor-guard.mjs` | 通過 |
| 金鑰掃描 | `secret_gate.py --range` | 乾淨 |
| 套件漏洞 | `npm audit --audit-level=high` | 0 個 |
| 程式碼弱點（Semgrep 1.187.0、規則固定 commit） | `node scripts/code-scan.mjs` | ERROR 0、WARNING 34（上限 34）、掃不了的 0（上限 0） |
| 首次開啟下載量（gzip，上線的那一份） | `node scripts/perf-budget.mjs` | 269.2KB（上限 270KB；原始檔 359.7KB） |

門檻只能往上調；要放寬得由使用者同意，並在 commit 說明寫「底線例外：規則名稱 原因」。
GitHub Actions 的 action 都固定到 commit（不用版本標籤）。

## 效能現況

- **第一次打開要下載**：56 個檔，gzip 後 269.2KB（2027-01-02 量 -94；上線的那一份，拿掉註解和空白，原始檔是 359.7KB）。
  離上限只剩 0.8KB：再往一打開就載入的檔加東西，要先把用不到的搬走。
  2026-11-30 原始檔從 413.9KB 瘦下來：名單驗證原本引用整份職業目錄，改成只用代號清單。
  - **這個數字少算一段**：它只算 `index.html` 宣告的檔。「運勢」一打開還會接著動態載入 15 個檔、28.3KB（`today-master.js`、`sky-day.js`、`day-panel.js` 等），
    慢速網路下今天那一段要等它們到齊才畫得出來。`npm run check:perf` 會印這個數字，沒有設上限。
  - 最大的檔：`vendor/shared-chunk.js` 98.5KB（農曆函式庫）、`vendor/astronomy.min.js` 43KB、`css/app.css` 18.6KB、
    `js/core/bazi.js` 13.7KB、`js/views/me.js` 8.5KB、`js/core/glossary.js` 6.7KB。
  - 農曆、天文函式庫是「運勢」計算本身要用的（一天的判斷看八字流日和占星行運，兩個都要），目前判斷拿不掉。
- **時間**（`scripts/load-time.mjs`：Chromium 模擬 iPhone 13、CPU 降速 4 倍、第一次打開不走快取、5 次中位數）：

  | 網路 | 骨架出現 | 今天的運勢完成 |
  |---|---|---|
  | 4G | 約 0.36 秒 | 1.97 秒 |
  | 慢速 4G（1.6Mbps、150ms） | 約 0.37 秒 | 3.73 秒 |

  雲端量時間不穩，所以只拿來比前後、不當門檻；門檻用下載量。**沒有在真的 iPhone 上量過。**
- 第二次以後由 service worker 快取直接開，今天的運勢約 0.3～0.4 秒出現（較早的量測，見 `docs/qa/performance.md`）。

## 已經看過、刻意不做的事（附理由）

- **CSS 拆分**：`app.css` 裡「工作、開運佈置、解惑」區段約 9KB（gzip），只有命盤工具用得到；「瑪雅曆」區段 7.7KB，有一部分「運勢」會用。
  能拆的約 9～13KB，慢速 4G 估計快 0.05～0.07 秒，但要改各分頁載入樣式的方式（怕樣式慢一步出來）。先不做，**歡迎你評估**。
- **「我的」分頁改成用到才載入**：只有 10.4KB，而且 App 啟動就會先掛好這一頁（新使用者也落在這頁），改了會動到啟動流程。不做。
- **防禦健檢的「建議修」已經是 0**：最後 1 個是 `js/ui/deck-store.js` 的 `bytesOf`，讀的是縮過的小圖（600×1000 JPEG，約 200KB，有 4MB 上限擋），
  規則看不出大小的誤報；使用者 2026-12-04 同意標成已審核（`guardrails: ignore`，commit 登記底線例外）。
- **防禦健檢的 5 個「沒有重試」提醒**：
  - 版本檢查每次切回 App 都會再查一次。
  - service worker 故意不重試，好讓離線時頁面快點說明。
  - 其他是開發腳本和測試。
  - 這條規則只看有沒有出現 retry 之類的英文字，不能靠加字消掉。
- **Semgrep 的 34 個 WARNING** 逐條判斷過，都是誤報或已知低風險，理由在 `docs/DECISIONS.md`（2026-11-30 判斷時是 37 個，12-09 改名少了 3 個誤報）。例如：`$` 是自己的 querySelector、
  用變數取函式前都比對過白名單、組正規表示式前有跳脫。`worker/model_router.cjs` 是從 skl 技能庫原封不動複製的，要改在上游改。

## 第一次審查（Codex，2026-12-01）的處理結果

逐條對照程式和實測後的決定（細節與數字在 `docs/DECISIONS.md`、`docs/qa/performance.md`）。**不做的請不要再提，除非有新的證據。**

| # | 建議 | 結果 |
|---|---|---|
| 1 | 今日分階段渲染 | 不做：計算約 0.24 秒（CPU 降速 4 倍），4G 打開約 2 秒，大頭是下載農曆函式庫；分階段會讓卡片晚插進來、畫面跳 |
| 2 | 命盤快取沒有淘汰 | 不做：改名單、設定、換人都會清空，一人最多一筆、名單上限 50 人 |
| 3 | Worker 沒設 `ALLOWED_ORIGINS` 時全部放行 | **已修**：沒設定就全部 403，首頁回報 `originsConfigured`。只擋得住瀏覽器（非瀏覽器可以自己填 Origin），費用上限靠同一期間只產生一次（`worker/README.md`） |
| 4 | 掌紋記憶體尖峰 | 不做：要實機量；已有縮圖 1280px、預先配置、用完釋放 |
| 5 | DOM／動畫量測 | 量過不用處理：分頁 185～1081 節點，常駐動畫 1～3 個、只動透明度或位移 |
| 6 | 牌組匯出記憶體 | 不做：匯入時已縮到約 200KB／張，整副約 40MB 尖峰 |
| 7 | `<meta>` CSP | **已加**（見上面「資料與隱私」） |
| 8 | Service worker 更新失敗 | **修了一個真 bug**：記不住「重載過」時原本照樣重載、可能停不下來；`tests/update.test.js` |
| 9 | 日期／時區邊界 | 實測都正確；`tests/edge-dates.test.js` 鎖住 1900、2100、閏月 |
| 10 | E2E 固定等待 | **已改**：等「畫面畫完」而不是固定秒數（隱私測試原本可能漏看請求） |
| 11 | 畫面的單元測試 | 不做：已有 E2E、版面快照、文案稽核；邏輯在 `js/core`（覆蓋率 99%） |

## 建議你優先看的地方（我們自己沒有把握的）

1. **第一次打開的關鍵路徑**：
   - 今天的運勢要下載＋解析約 350KB，還要在主執行緒算八字、星盤、吉時。值不值得把計算搬到 Web Worker？
   - 能不能讓「運勢」先畫出一部分（例如先畫日期、七天）再補星盤？
   - `astronomy` 是不是只用到一小部分、可以更小？
2. **CSS**：`app.css` 127KB raw 有沒有死掉的規則（從來沒有元素用到的 selector）、能不能安全拆分。
3. **大型計算模組的可維護性**：`jobs.js`（145KB）、`occupations.js`、`topics.js`、`master-texts.js` 是不是該拆，
   資料和邏輯有沒有混在一起。
4. **正確性的邊界**：1900／2100 年、閏月、夏令時間、子時、節氣已有測試（第一次審查後補了 `tests/edge-dates.test.js`）。
   還歡迎找：算錯、但測試沒蓋到的具體日期（請附日期和你認為的正確答案）。
5. **記憶體**（iPhone 記憶體吃緊時整頁會被重載）：
   - 自訂牌組匯入／匯出（一次很多張圖）。
   - 掌紋照片與手部模型（下載 14.6MB＋7.8MB）。
   - 長頁面的 DOM 數量。
6. **Service worker 的快取策略**：
   - 更新時會不會有一段時間新舊檔案混用。
   - 快取清單漏檔的風險（`tests/pwa.test.js` 有檢查清單）。
7. **安全**：
   - CSP 已經加了（第一次審查後）：規則還能不能更緊，或有沒有哪個功能在 Safari 會被擋（E2E 只跑 Chromium 和 WebKit）。
   - 畫面文字一律用 `textContent`（測試會擋 `innerHTML`），有沒有漏網的。
   - Worker 的速率限制（來源限制已改成沒設定就全部擋）。
8. **測試**：`js/views/` 只有 E2E 測，有沒有容易壞、但 E2E 沒蓋到的互動（固定等待已在第一次審查後拿掉）。

## 如果之後請你改程式，要守的規則

- 上面的隱私限制。畫面、註解、commit 訊息一律台灣繁體中文。第三方程式只收 MIT 等相容授權，並登記 `NOTICE.md`。
- 新增前端檔案（`js/`、`css/`、`vendor/`）要加進 `sw.js` 的 `ASSETS`。改前端要同時改 `js/version.js`、`sw.js`、`version.json` 的版本號。
  改了 import 關係要跑 `node scripts/gen-preload.mjs`。
- 不能放寬 `CONSTRAINTS.md`（刪測試、加 skip、調低門檻、加忽略註解）。修 bug 要先寫會失敗的測試，修好再確認拿掉修正會失敗。
- 收尾跑 `npm run check`、`npm test`、`npm run test:e2e`；動到畫面再跑 `npm run qa:design`、`npm run qa:copy`。

## 怎麼跑

```bash
npm ci --ignore-scripts            # 開發套件（版本固定在 package-lock.json；不跑安裝腳本）
npm run build:vendor               # 只有拿到的壓縮檔沒附 vendor/ 時才需要；少了它 42 個測試會失敗（找不到第三方函式庫）
npm test                           # 單元測試（只要 Node 22）
npm run check                      # 品質底線＋效能預算＋覆蓋率（先 git fetch origin main）
npx playwright install chromium    # 第一次跑 E2E 前
npm run test:e2e                   # E2E（iPhone 13 尺寸）
npm run qa:design && npm run qa:copy
node scripts/serve.mjs 4173        # 本機預覽 http://127.0.0.1:4173/
RUNS=5 node scripts/load-time.mjs http://127.0.0.1:4173/   # 量第一次打開的時間
pip install -r requirements-dev.txt && npm run scan:code    # 程式碼弱點掃描（Semgrep）
```
