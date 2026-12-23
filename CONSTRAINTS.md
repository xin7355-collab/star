# 品質底線（CONSTRAINTS.md）

最後檢查：2026-12-20。

這份檔案是這個 App「多好才能上線」的約定，數字都量過、會被機器檢查。
這個 repo 的改動由 AI 直接合併到 main、沒有人逐行看，測試也是 AI 寫的；所以要有一份 AI 不能自己放寬的底線。

改程式前先讀這份檔案。收尾跑 `npm run check`（底線＋覆蓋率，約 20 秒）。

**加嚴可以直接改**（調高門檻、加規則）。**放寬要使用者明確同意**：調低門檻、刪規則、加例外、刪測試、加 skip 都算。
同意後在 commit 說明寫一行「底線例外：規則名稱 原因」，例如「底線例外：test-deleted 舊的天賦卡整張拿掉」。
`scripts/floor-guard.mjs` 會擋沒寫例外的放寬，CI 每次 push 都跑。

（這一段和下面的說明用段落寫、不用條列：條列和表格每一列都會被 floor-guard 當成規則比對。）

## 底線（floor-guard 檢查這次的變更，一律擋）

- skipped-test：測試不新增 skip、only、todo、fixme（only 會讓其他測試不跑）
- test-deleted：不刪測試檔（改名、搬家不算）
- assertion-removed：留著的測試檔，斷言（expect、assert）不能比原本少
- silenced-checker：不新增關掉檢查的註解（eslint-disable、@ts-ignore、istanbul ignore、guardrails: ignore、gitleaks:allow…）
- new-waiver：不新增版面稽核的放行（docs/qa/design-qa-waivers.csv）或金鑰掃描的放行（.commit-craft-allow）
- unfinished-work：不留沒做完的程式（Not implemented、空的 catch、TODO）；catch 真的不用處理時寫註解說為什麼
- new-network-request：前端（js/、sw.js）不新增對外請求（fetch、sendBeacon、WebSocket、EventSource、XMLHttpRequest、WebRTC、window.open、寫死的外站網址）——生日、名單、紀錄只能留在手機
- rule-removed、threshold-loosened、threshold-removed、threshold-changed：這份檔案的規則不能刪、門檻不能放寬或拿掉；看不出方向的數字（例如「四類問題都是 0」）一變就要說明
- new-exception：例外表不能自己加一列
- csp-loosened：index.html 的內容安全政策（CSP）不能多准任何來源、不能拿掉限制；這是「生日、名單不會被送到別的網站」在瀏覽器層級的保證，之後接 AI 短評 Worker 也要使用者同意

## 有數字的檢查（擋）

| 項目 | 規則 | 檢查指令 | 什麼時候跑 |
|---|---|---|---|
| 底線 | 上面的底線都沒有違反 | `node scripts/floor-guard.mjs` | 收尾、CI |
| 單元測試 | 全部通過 | `npm test` | 每次改完、CI |
| 單元測試數 | ≥ 812 個 | `node scripts/coverage-gate.mjs` | 收尾、CI |
| 計算核心覆蓋率（行） | ≥ 98.5% | `node scripts/coverage-gate.mjs` | 收尾、CI |
| 計算核心覆蓋率（分支） | ≥ 90.5% | `node scripts/coverage-gate.mjs` | 收尾、CI |
| 計算核心覆蓋率（函式） | ≥ 97.5% | `node scripts/coverage-gate.mjs` | 收尾、CI |
| E2E（iPhone 尺寸，Chromium 和 WebKit） | 全部通過、沒有對外請求 | `npm run test:e2e` | 收尾、CI |
| 版面稽核 | 每張快照都 CLEAN | `npm run qa:design` | 收尾、CI |
| 文案稽核 | 十類問題都是 0（含老師口吻、叮嚀不重講斷語和三行結論的標題與「怎麼做」、不再判一次看得到的年份、斷語不逐字重講三行結論、寫到的命盤事實對得回命盤） | `npm run qa:copy` | 收尾、CI |
| 金鑰 | 推上去的變更沒有金鑰（只報位置、不印出值） | `secret_gate.py --range` | CI |
| 套件漏洞（外部資料庫） | 沒有 high 以上 | `npm audit --audit-level=high` | CI |
| 程式碼弱點（Semgrep ERROR） | ≤ 0 個 | `node scripts/code-scan.mjs` | CI |
| 程式碼弱點（Semgrep WARNING） | ≤ 34 個 | `node scripts/code-scan.mjs` | CI |
| 程式碼弱點（Semgrep 掃不了的） | ≤ 0 個 | `node scripts/code-scan.mjs` | CI |
| 首次開啟下載量（gzip） | ≤ 270 KB | `node scripts/perf-budget.mjs` | 收尾、CI |
| 寫死的字級（css） | 剛好等於設計變數的寫變數；其他 ≤ 39 個 | `node scripts/design-tokens.mjs` | 收尾、CI |
| 寫死的間距（css） | 剛好等於設計變數的寫變數；其他 ≤ 361 個 | `node scripts/design-tokens.mjs` | 收尾、CI |
| 寫死的動畫時長（css） | 剛好等於設計變數的寫變數；其他 ≤ 79 個 | `node scripts/design-tokens.mjs` | 收尾、CI |

計算核心是 `js/core/`（可以在 Node 測的純計算）。覆蓋率門檻是 2026-11-30 量到的值（行 99.07%、分支 91.21%、函式 98.21%）
往下留 0.5 左右的緩衝：有些計算用到「現在幾點」，不同時間跑會差 0.1 左右；新程式要附測試，不能讓整體變差。
數字變好時可以往上調，不能往下調。測試數也一樣：加了測試就把底線往上調。

至少要有一項不是這個專案自己寫的判斷：套件漏洞用 npm 的外部漏洞資料庫、程式碼弱點用 Semgrep 的規則庫，AI 改程式騙不過它們。

程式碼弱點的 WARNING 上限是 2026-11-30 逐條判斷完的數量，37 個都是誤報或已知的低風險（判斷理由在 docs/DECISIONS.md）。
2026-12-09 收到 34 個：design-qa 腳本裡開 App 的函式原本叫 `open`，Semgrep 當成讀寫檔案的 `fs.open`，改名 `openApp` 後少了 3 個誤報。
新程式不能讓它變多；要嘛修掉，要嘛照上面的規矩問使用者。掃不了的原本有 2 個，以為是 Semgrep 的內部錯誤；
2026-12-09 查出是工作流 run 裡「比較基準」的「基」被 Semgrep 換成反引號、整段讀不懂，改掉後是 0 個，上限跟著收到 0
（有檔案沒被掃到就紅燈；工作流的 run 只寫 ASCII，tests/constraints.test.js 檢查）。Semgrep 版本（requirements-dev.txt）和規則庫的 commit
（scripts/code-scan.mjs）都固定，升級要一起改並重新判斷。

首次開啟下載量是 index.html 宣告的樣式表、預載模組、入口程式加起來 gzip 後的大小。量大小不量時間：雲端 CI 量時間每次差很多。
2026-11-30 從 414KB 瘦到 333KB（名單驗證改用代號清單，職業目錄約 81KB 不再第一次就下載），預算跟著從 450KB 收到 360KB：
留約 8% 給正常的小功能；擋的是大退步（大函式庫或職業目錄被改成一開始就載入）。
2026-12-23 起量的是上線的那一份（`scripts/build-site.mjs` 拿掉註解和空白），不是原始檔，上限跟著從 360KB 收到 270KB。
同一版 -85 原始檔 354.9KB、上線的 267.6KB，照這個比例以前的 360KB 等於 271KB，所以是收緊。多寫註解不再佔額度；
要加超過 2KB 的東西，放進用到才載入的模組。

寫死的字級、間距、動畫時長（2026-12-20 起，V2 U12、M2）：`css/tokens.css` 定了字級 `--fs-*`、間距 `--sp-*`、動畫時長 `--dur-*`，
值剛好等於變數的一律寫變數（tokens.css 加新變數時，等於那個值的寫死值也要一起換）。不在表上的舊值（11px、6px、0.45s…）分批換、
不回頭要求一次換完；上限是當天把剛好在表上的值都換成變數後數到的數量，換掉幾個就往下調幾個，不能變多。
不算的：0、≤ 0.01ms（減少動態時關掉動畫的寫法）、動畫延遲、百分比和 em 這類相對單位、JS 裡的 style 和 SVG 屬性。

## 量著、還沒擋（只能變好）

| 指標 | 今天 | 方向 |
|---|---|---|
| E2E 測試數（iphone-chromium） | 216 | 不能變少（刪測試由 floor-guard 擋） |

## 例外

| 編號 | 規則 | 路徑 | 原因 | 誰同意 | 到期 |
|---|---|---|---|---|---|
