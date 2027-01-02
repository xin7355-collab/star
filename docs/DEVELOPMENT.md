# 開發、測試與部署

## 部署

- **網站**：GitHub Pages，https://xin7355-collab.github.io/star/ 。推 main 之後由 `.github/workflows/test.yml` 上線：單元測試、弱點掃描、
  E2E（拆五份平行）、版面和文案稽核**全部綠燈才上線**；有一個紅燈，網站就留在上一版。
  - 上線的不是原始檔，是 `npm run build:site` 做出來的 `_site/`：只拿掉註解和多餘的空白，不改變數名、不改寫語法、不合併檔案
    （`vendor/`、圖示、授權檔原封不動）。E2E 測的就是這一份（`SITE_DIR=_site`）。
  - Pages 的 Source 是「GitHub Actions」（使用者 2026-12-23 切換）。推上去到看得到約 8～10 分鐘（看 GitHub 給的機器快慢）；想提早知道結果，看那次執行的 `deploy`。
  - `site` 失敗但測試都過（問不到 GitHub、下載套件斷線）：到那次執行的頁面按「Re-run failed jobs」，只重跑上線那一段，約 1 分鐘。
  - 要退回舊方式：https://github.com/xin7355-collab/star/settings/pages 的 Source 選「Deploy from a branch」→「main」、「/ (root)」→「Save」，
    GitHub 會改成直接送 main 的原始檔（推了就上線，不等測試）；這時 `site` 只印一行說明就略過、不會紅燈。
- **AI Worker（選用）**：把 `worker/dist/star-ai-worker.js` 貼到 Cloudflare，步驟見 [worker/README.md](../worker/README.md)。

## 常用指令

| 指令 | 用途 | 需要 |
|---|---|---|
| `npm test` | 單元測試（計算核心、紀錄、Worker、PWA 規則） | 只要 Node 20 以上，不用安裝套件 |
| `npm run check` | 收尾檢查：品質底線沒被放寬（floor-guard，和 origin/main 比）＋效能預算（首次開啟下載量）＋設計變數（字級、間距、動畫時長沒有新寫的寫死值，只跑這個用 `npm run check:tokens`）＋單元測試、計算核心覆蓋率、測試數（門檻都在 `CONSTRAINTS.md`） | Node 22、git；先 `git fetch origin main` |
| `npm run scan:code` | 程式碼弱點掃描（Semgrep；版本在 requirements-dev.txt、規則庫 commit 在 `scripts/code-scan.mjs`，第一次會用 git 抓規則到 `node_modules/.cache`） | `pip install -r requirements-dev.txt` |
| `npm ci --ignore-scripts` | 安裝開發套件（版本固定在 package-lock.json） | 下面幾個指令都要先跑 |
| `npm run build:site` | 做出要上線的那一份 `_site/`（去掉註解和空白），做完會逐檔檢查，有問題不寫檔 | npm |
| `npm run test:e2e` | 手機尺寸端對端測試（Playwright，iPhone 13）；每條測試分頭跑。`SITE_DIR=_site` 改成測要上線的那一份（先跑 `npm run build:site`） | 加 `PW_WEBKIT=1` 另跑 WebKit（Safari 的引擎；CI 兩個都跑，推之前本機也要兩個都跑，4 核心的機器加 `--workers=3` 約 20 分鐘；沒裝過先 `npx playwright install webkit`，雲端環境要允許 cdn.playwright.dev） |
| `npm run qa:design` | design-qa 版面稽核：320／390／1440 與長內容的快照全部要 CLEAN（張數隨分頁增加，2026-12-09 是 183 張；全畫面的樂透星落另外開動畫量，漸層背景用對比最差的那一格量）；可操作的控制項量測代號重複也算失敗（量測程式只往上找 4 層 id，巢狀太深要替外層容器加 id）；標著忙碌中（`aria-busy="true"`）的區塊等它做完才量，20 秒內沒做完也算失敗（App 補內容時要標、做完或出錯都要拿掉）；收著的摺疊一直打開到沒有收著的為止（打開才做卡的摺疊，做好後卡裡又有收著的），打開 5 輪還有收著的也算失敗；`node scripts/design-qa.cjs selftest` 只跑它自己的自我測試 | Python 3 |
| `npm run build` | 重新打包 `vendor/`（農曆、紫微、天文函式庫）與 `worker/dist/` | |
| `node scripts/gen-preload.mjs` | 重新產生 `index.html` 的 modulepreload 清單 | |
| `npm run gen:icons` | 重新產生 App 圖示 `icons/*.png`（192、512、iPhone 180、maskable 512）；設計是 `scripts/gen-icons.mjs` 裡的 SVG，改設計只改那裡 | npm（Playwright） |
| `python3 scripts/gen-zh-map.py` | 重新產生簡轉繁對照表 `js/core/zh-data.js` | `pip install -r requirements-dev.txt` |
| `python3 scripts/gen-kangxi.py` | 重新產生康熙筆畫與讀音 `js/core/kangxi-data.js`（自動下載 cjk-unihan 0.0.3、核對 sha512） | npm |
| `python3 scripts/gen-zhouyi.py` | 重新產生《周易》原文 `js/core/iching-zhouyi-data.js` 與比對報告 `docs/zhouyi-text.md`（維基文庫三份錄文逐字比對，頁面版本固定在 `scripts/zhouyi-sources.json`，下載的頁面快取在 `.cache/zhouyi/`、不進 git）；`selftest` 離線跑 | Python 3 |
| `python3 scripts/gen-ephem-fix.py` | 重新產生人類圖的星曆修正表 `js/core/ephem-fix.js`（手機上的 astronomy-engine 和 NASA DE440 差多少）；astronomy-engine 換版本要重做；`selftest` 只重算比對 | 套件和版本寫在檔案開頭，裝在自己的虛擬環境 |
| `python3 scripts/gen-hd-reference.py <bodygraph-api 的資料夾>` | 重算人類圖的標準答案 `tests/fixtures/human-design-de440.csv`（另一套程式＋DE440 算的 220 張盤）；`selftest` 只比對 | 同上；先 clone bodygraph-api（做法在檔案開頭） |
| `node scripts/build-illos.mjs` | 從 `scripts/illos/*.js`（hairline 技能格式的線條插圖原始碼）產生 App 載入的 `js/ui/illos/*.js` 和 `vendor/hairline/kernel.js`；`--check` 只比對（`tests/illos.test.js` 也會擋過期的產生檔） | hairline-create 技能要在 `.claude/skills/` |
| `RUNS=5 node scripts/load-time.mjs <網址> [網址…]` | 量第一次打開的時間（模擬 iPhone 13、CPU 降速 4 倍、4G／慢速 4G，取中位數）。只拿來比改之前、改之後，不當門檻（雲端量時間不穩）；先用 `node scripts/serve.mjs <port>` 開伺服器 | npm（Playwright） |
| `node scripts/gen-career-ids.mjs` | 重新產生 `js/core/career-ids.js`（名單驗證用的工作代號、技能、證照、選項值；改了職業目錄或工作頁的選項要跑，`tests/career-ids.test.js` 會擋過期的產生檔）。`--check` 只比對 | |
| `node scripts/diagrams.mjs` | 重做使用說明的圖解 `docs/img/*.svg`（來源 `docs/diagrams/*/candidate.json`，archify 檢查沒過就不蓋掉舊圖；App 規則改了要一起改）；`selftest` 只測瘦身與檢查 | npm |

## 改前端時的規則

- 新增前端檔案（`js/`、`css/`、`vendor/`）要加進 `sw.js` 的 `ASSETS`，否則離線打不開（`tests/pwa.test.js` 會擋）。
- 新寫的樣式，字級、間距、動畫時長用 `css/tokens.css` 的變數（`--fs-*`、`--sp-*`、`--dur-*`）；剛好等於變數卻寫死的、
  不在表上的寫死值變多的，`npm run check:tokens` 會指出檔案、行號、該寫哪一個。換掉幾個不在表上的值，就把 `CONSTRAINTS.md` 的上限往下調幾個。
- 字的大小照層級寫（E2E「字級」那條把 25 個畫面的摺疊全打開，在 320、390、1440 寬量）：老師說的結論、建議、做法至少 15px（`.say`，
  或元件自己的樣式）；整句的說明 14px（`.note`、段落的 `.small`）；13px 只給標籤（行內的 `.small`）和日期、圖例、出處、限制（`.fine`）；
  什麼字都不小於 12px。做了新的第一層元素，把選擇器加進那條測試的 `FIRST_LAYER`。塔羅牌面上的字是圖的一部分，不量。
- 圖（svg）裡的字會跟著圖一起縮小：svg 包 `js/ui/svg-fit.js` 的 `legible()`，字級寫 `calc(var(--fs-min) / var(--k, 1))`，圖縮多小畫面上都是 12px。
- 顏色照角色用（`css/tokens.css`）。金色 `--gold` 只給四種東西：頁面標題、結果（分數、結論旁邊那條線）、目前選的或「現在」、按得下去的
  （連結、主按鈕、焦點框）；摺疊標題、小標、圖示用月白 `--c-moon`，記號和裝飾用 `--muted`。到處都金色，就看不出哪個重要。
  吉凶用 `--c-positive`／`--c-caution`／`--c-low`／`--c-risk`，不要拿金色當「普通」。E2E「字級」那條會擋摺疊標題、小標、圖示用金色；
  沒人用的變數（顏色也算）`npm run check:tokens` 會擋；分享圖卡的顏色在 `js/ui/palette.js`（Canvas 讀不到變數），兩邊一起改（測試會比對）。
- 每次改前端都把 `js/version.js`、`version.json`、`sw.js` 的版本號一起改（測試檢查三者一致）；
  手機上的舊頁面看到新版本號會自動更新。
  - 版本號沒改就不會換快取：service worker 的快取裝好就不再改（不在背景更新），改了檔案沒改版本號，手機上永遠是舊檔。
  - 新版接手時，開著的舊頁面記憶體裡還是舊檔：一開始就載入的模組改了 export（改名、搬檔），舊頁面延後載入的新檔就會對不上。
    `js/ui/update.js` 會在接手時重載、`js/ui/stale-module.js` 會自動恢復，但改 export 時還是先想一下舊頁面會不會載到新檔。
  - `js/ui/stale-module.js` 不能 import 任何檔案（測試會擋）：換版途中舊頁面也可能載到新版的它。
- 改了 import 關係後跑 `node scripts/gen-preload.mjs`（測試檢查清單同步）。預設分頁「運勢」一定會動態載入的模組列在
  `EAGER`，也一起預載；其他分頁的模組維持用到才載入。
- 畫面文字一律用 `textContent`，不用 `innerHTML`（測試會擋）。換掉子元素用 `dom.js` 的 `fill()`，
  不要直接用 `replaceChildren`（它會把 null 印成文字「null」，測試會擋）。
- 動畫只動 transform／opacity（線條另可動 stroke-dashoffset）；要尊重「減少動態效果」與「我的 → 動畫強度」
  （`css/app.css` 檔尾、`:root[data-motion]`）。JS 裡一律問 `js/ui/motion.js` 的 `motionPolicy()`（full／lite／off，
  系統的「減少動態效果」已經算進去）：全畫面儀式只在 full 打開；建立時就決定要不要的東西（儀式開關）用 `onMotionChange()` 跟著重畫。
- 一直動的動畫只給「現在」和「等你、等資料」：現在時辰的脈動點、掌紋描線「點這裡」的光圈、載入圈。背景裝飾播幾輪就停（星空閃三輪停在中間亮度），
  不然每一頁都一直在重畫（E2E 會擋）。
  動畫跑不動的手機，打開 App 時會問一次要不要改成輕量（`motion.js` 的 `watchJank()`，連續 6 格都慢於 50 毫秒才算）。
- `motion.js` 的共用小工具：`scrollToEl()` 捲動（關動畫時直接跳）、`settle()` 回到看過的分頁／子面板時把進場動畫跳到最後一格
  （從 hidden 回來，瀏覽器會把 CSS 動畫從頭再播）、`swapIn()` 換內容時整塊淡入（不讓每格重新浮上來）、
  `pauseWhenHidden()` 切到背景時停掉感測器、相機（CSS 動畫由 html 的 `data-hidden` 統一暫停）。
- 結果揭曉用 `js/ui/reveal.js`：`revealResult(主結果, { delay: remaining(容器, 'CSS 動畫名') })` 等前面的動畫播完再亮一圈，
  `announce(文字)` 給讀螢幕軟體念一次。延遲從 CSS 讀，不要在 JS 另抄一份秒數。
  播報區是 `#sr-announce`（整個 App 共用一個），念完至少 7 秒就清空：不然 VoiceOver 滑到頁尾、換到別的分頁還念得到舊結論。
  它用 1px＋clip 藏起來，版面稽核會誤判成「字被切掉」；放行只登記這一個代號（使用者 2026-12-09 同意），別的藏起來的字不要沿用。
- 動畫要量位置（從哪飛到哪）時，量的那一刻卡片常還在進場（往下 16px、縮一點）：用 `offsetLeft`／`offsetTop` 量排版位置，
  不要用 `getBoundingClientRect()`（會把進場的位移算進去；梅花數字的落點曾因此整整高一爻）。
  E2E 量卡片間距也一樣：先等那一塊的進場動畫播完（`getAnimations({ subtree: true })` 全部 `finished`）再量。
  就算開了「減少動態效果」，WebKit 在下一次畫面更新之前也會先把剛加進來的元素放在動畫起點（配對三張卡曾量到 37px）。
- 全畫面儀式、只有某個工具用的大塊樣式放獨立的 css 檔，用 `js/ui/lazy-style.js` 的 `loadStyle()` 載好才打開；
  載不到就不打開、直接給結果並說明原因。新檔記得加進 `sw.js` 的快取清單。
- E2E 的字型固定用 `tests/e2e/fonts.conf` 那一套（`playwright.config.js` 設 `FONTCONFIG_FILE`），本機和 CI 折行才會一樣。沒固定時，雲端工作階段的英數字是 Inter、
  CI 是 DejaVu Sans，曾經本機全綠、推上去才紅。要看別的字型會怎樣，自己先設 `FONTCONFIG_FILE` 再跑（「測試的字型」那一條會紅，是正常的）。
- E2E 的日期：沒自己設時鐘的測試，頁面裡的「現在」固定從 2026-12-18 10:00（台北）開始、照樣會走（`tests/e2e/app.spec.js` 的 `pinDate`，
  只換 `Date`）。斷言寫死年紀、年份、輸入範圍、那一年的好壞不用另外設時鐘；要測別的日子照舊在測試裡呼叫 `page.clock`，會蓋過去。
  不要改成在 beforeEach 呼叫 `page.clock.install`：計時器、requestAnimationFrame、performance 會整套變成假的，
  量捲動的期間列測試和「換版」數載入檔案的測試會壞。`browser.newContext()` 開的第二支手機要自己設時鐘。
- E2E 驗一閃而過的效果（亮一圈、飛的數字）用 `recordAnimate(page)`：在呼叫 `element.animate()` 的當下記下影格和時間，
  不怕機器慢、測試查到時已經播完。讀螢幕軟體念了什麼用 `recordSpoken(page)`＋`said(page)`（播報區念完會清空，不要直接讀畫面上的字）。
  不要靠「每一格查一次 `getAnimations()`」確認動畫出現過。沒有 GPU 的 WebKit（CI 跑的就是）開著動畫時一格常要 0.08～0.2 秒，
  本機加 CPU 負載量到將近 1 秒；CI 上龜殼 1.7 秒的往前傾就曾整段被漏掉，`watchToss`、`watchStars`（樂透星落）因此都在 `element.animate()` 呼叫的當下就記。
  量畫布有沒有在動：至少隔 3 格、而且至少 250 毫秒。不要固定等幾毫秒，那段時間可能一格都還沒畫。
  驗「按了才動」之前，先確認按之前是靜止的：以前的樂透搖獎機沒等打開時掉下來的球落定，把攪拌的風拿掉測試照樣通過。
  等「動畫播完」只等有限長度的（`getComputedTiming().iterations !== Infinity`，見 `settleStars`）：星落的星一直在閃，全部都等會等不完。
  版面「字有沒有被蓋到」量字本身（`Range.getBoundingClientRect()`），不要量段落的框：flex 會把段落壓扁，框沒碰到、字照樣跑進按鈕底下。
  字被「…」收起來時，Range 量到的是整串字（包括看不到的那段），要和元素自己的框取交集（見 `fateFacts`）。
  「減少動態效果」時確認沒有在播的動畫：看 `getComputedTiming().endTime <= 1`，不要看 `playState`——
  WebKit 會把剛建立的 0.01 毫秒動畫報成 running，直到下一格才結束；要看最後的樣子就輪詢到那個值（配對紅線曾在 WebKit 量到 18 個「在播」）。
  配對的 E2E 用 `quickMatch(page, 人)` 開快速配對、`fateFacts(圖)` 在頁面裡量紅線牽星（環對準結、線頭在星心、線沒蓋到字、名字沒壓到星、看得到的線夠長，也回傳每個名字排成幾行）。
  紅線牽星的名字不截短：名字列在圖上方、至少佔 `FATE.nameBand`，圖用負的上邊距疊回去（% 的上下邊距照寬度算，圖等比例縮放才對得上）。改名字帶或星的位置要一起跑 `tests/fate-thread.test.js`。
  對照表（`table.compare`）表頭放人名時，人名的 `th` 要加 class `cmp-name`（可換行），不然名字一長整張表要在框裡左右滑；E2E 用 `compareFacts(框)` 量。
- 依序出現的動畫用 CSS 變數 `--i` 算延遲：`h()`／`s()` 的 style 物件會用 `setProperty` 寫 CSS 變數；
  不要自己寫 `el.style['--i'] = …`（瀏覽器會默默忽略）。
  分數環的 `--p` 要是可繼承的（進度弧畫在 `::before`）。
- 點開 `<details>` 要連帶收起或顯示隔壁的元件：用 `ontoggle` 改那個元件的 `hidden`，不要寫 `[open] + 隔壁` 的樣式。
  iPhone 核心（WebKit）點開後不會重算隔壁那個，外面那一排會一直留著（2026-12-23 在「看全部工具」遇到，Chromium 不會）。
- 函式庫輸出的簡體字經 `js/core/zh.js` 的 `tw()` 轉成台灣繁中。
- 長頁面的「跳到」（`js/ui/jump-nav.js` 的 `jumpNav()`）：把這一頁的卡依畫面順序傳進去，有標題（`.card-head h2`）的卡才列，3 張以上才出現。
  會跟著選擇重畫的卡，傳「外框」（下一層放 `section.card`），不要傳卡本身：外框換內容時「跳到」會跟著換，傳卡本身的話重畫後點了不會動。
  外框裡的卡之後會變多的（工作頁的摺疊），不到 3 張時先藏著，夠了自己出來。
  只要一排可以左右滑的標籤用同一個檔的 `slideRow()`（按鈕的 class 要有 `jump-chip`）：鍵盤移過去會把那顆整個捲進來。
- 按了頁面中間的選單、按鈕，上面的卡會跟著重畫的，用 `js/ui/in-place.js` 的 `inPlace([找按的那一塊], 動作)`：按的那一塊留在畫面上原來的位置。
  Safari 不會自己補捲動；Chrome 會補，但把整塊清空再重畫時頁面瞬間變短，捲動位置會被夾到別處。
  按的那個元件能不拆就不要拆掉重做（配對的關係按鈕只做一次、只換建議那一段），鍵盤焦點才不會掉。
  命盤工具裡換了內容要重畫的選單、勾選框，用 `destiny.js` 的 `redraw('#按的那一個')`：先算好新的卡再一次換上去，停在原位、焦點還在。
  不要用 `render()`：它先清成「排盤中…」，畫面會跑掉（瑪雅換合盤的人曾經跑掉兩千多 px）。
  E2E 用 `stayPut(page, 上面那塊)`：比對每個動作前後的位置（差 2px 以內），也要確認上面那塊的高度真的變過，不然等於沒測。
- 頁面的長度：390 寬每個畫面預設不超過 5 屏（E2E「頁長」那條，2026-12-23 起沒有例外）。結論放最上面，
  算法、逐年、逐項的細節用 `asProcess()` 標起來，會收進「看推算過程」（`js/ui/fold.js`）。
- 命盤的 19 個工具怎麼分組、怎麼排，只寫在 `js/views/destiny.js` 的 `TOOL_GROUPS`（工具格、下拉選單、第一次進來露出的那一排共用）。
  加工具要一起加 `TOOLS`（選單上的全名）、`TOOL_SHORT`（按鈕上的短名）、`TOOL_GROUPS` 和 `js/core/find-index.js` 的找功能索引。
- 命理預警（流年、流月、流日、神煞）：判斷在 `js/core/warnings.js`／`warnings-base.js`，文字在 `warning-texts.js`，
  神煞查表在 `shensha-rules.js`。加新的預警類型：在 warnings 產生一筆（給 id、type、pillar、score），文字加在 warning-texts，
  分數預設 0（只提醒）；要扣分得先問使用者（平衡提醒）。`tests/warnings.test.js` 會掃描禁用字（一定、必有、血光…）。
- 年份帶實歲：畫面上「哪一年會發生什麼」一律寫 `2030（42 歲）`，用 `js/core/age.js` 的 `yearAge()`／`spanAge()`。
  歲數用 `bazi.birthYear`（或 `input.date.y`），不要用 `pillarYear`：立春前出生的人會差一歲。大運、紫微大限是虛歲，寫「虛歲 31–40 歲」。
  只列年份、沒有個人事件的地方（風水的年、奇門）不加；家人只在「要留意的家人」那一行加。
- 照年紀講：`lifeAt()` 分四段（未滿 6 歲 `tot`、6～17 歲 `young`、18～59 歲 `work`、60 歲以上 `old`），只換講法、不換判斷。
  分界寫在 `js/core/life-stage.js`（App 一打開就要用，所以拆成小檔），`js/core/age.js` 轉出：平常從 `age.js` 拿，第一波載入的檔從 `life-stage.js` 拿。
  「是不是孩子」用 `isKid()`；有 `young` 的文字表用 `withTot({…})` 包起來，學齡前的字寫在同一張表的 `tot:`。
  查表寫的是 `表[life] || 表.work`，漏包一張，學齡前的孩子就會默默變回大人的講法，所以 `tests/tot-tables.test.js` 直接讀每一張表。
  用字規則在 `.claude/rules/life-stage.md`（改到這些檔才載入）。
- 寫「你」還是寫名字：核心用 `js/core/you-name.js` 的 `callOf(人, 年紀, 匿名)`，畫面用 `ctx.callOf(人)`，不要自己看 `self` 決定。
  未滿 6 歲的 App 主人也叫名字、匿名的叫「孩子」，因為看畫面、收到圖卡的都是大人。規則在 `.claude/rules/who-voice.md`。
- 老師卡（`masterCard`）的字照 `docs/specs/teacher-voice.md`：專業（寫依據）、明確（直接斷）、簡單（一句一件事）。
  禁用語在 `scripts/copy-rules.mjs` 的 `VOICE_RULES`（猜測語、App 腔、解說算法、「老師看你的…：」開場），
  `tests/helpers/copy-lint.js` 的 `lintMaster()` 與 `npm run qa:copy`（E 類）都會擋。改字時照算出來的寫；判斷不對就改計算（規範最後一節），不要只把話講圓。
- 老師卡的每一點（`points`）要標講的是哪段時間：`scale`（一輩子、十年、年、月、日、時辰、這件事）和 `period`（名稱、起訖日、哪天換年），
  一律用 `js/core/span.js` 的 `natalSpan()`、`yearSpan()`、`daySpan()`… 產生，不要自己組。算不出起訖日就不寫，不能猜一個。
  `lintMaster()` 會核對：結論點名的年份要在期間裡、期間不能多記卡片沒講的年份。第一層最後一行「看的是」由 `spanLine()` 從這些欄位組出來（大運、大限一律寫「這十年」，不露干支和虛歲），
  所以期間標錯，使用者看得到。標題或副標已經寫了期間的卡（老師怎麼看今天、流年、奇門、樂透、綜合解讀、工作的深入說明、精準配對）傳 `masterCard({ span: false })`。
- 每張老師卡最後都有「依據與限制」：流派、出處的代號登記在 `js/core/sources.js`（`SCHOOLS`、`CITES`；不是古書的來源加 `modern: true`），
  句子寫在 `js/core/master-basis.js`；八字、綜合解讀、奇門、塔羅、樂透、稱骨、血型、家人、姓名、時辰寫在各自的 master 檔。
  從哪天換年、幾點換日（`dates`）的代號和字都在 `js/core/date-rules.js`，交叉分析契約的 `yearRule`／`dayRule` 也從那裡拿。
  畫面用 `basisText(依據, 排盤設定)` 換成字（設定一定要傳：23 點後出生算哪一天照它寫），`js/ui/master.js` 的 `basisDetails()` 畫。
  照這個人真的用到的列（沒填血型就不列血型）。
  改了算法，限制句要一起改：`tests/tool-basis.test.js` 把今天、這個月、今年各看哪兩家、綜合推薦比哪幾項這些和句子綁在一起，
  新增流派時要先想清楚它從哪天換年（`RULE_OF`）；`tests/date-rules.test.js` 把 2026 年一天一天走過去，看程式在哪一天換年、換月，和那句話對照；
  E2E「每個工具的第二層都看得到」逐頁數，新工具要加進去。
- 老師寫的事要對得回命盤（V2 第 6 輪 6H）。`lintMaster()` 和 `npm run qa:copy` 的 J 類會擋四種錯，擋到時改字或改算法，不要放寬規則：
  - 干支、十神、太歲、紅鸞天喜、天乙貴人、四化、大運大限起訖、宮裡的星、行星星座、喜忌寫錯：`scripts/chart-facts.mjs` 從一句話裡抓出這些事，
    和命盤比。對照表另外寫一份、不拿 App 自己的（表抄錯時兩邊一起錯就抓不到）；只核對認得出來的寫法，所以另外數核對了幾件，
    太少也算錯（`FACTS_MIN`）。老師換了一種寫法、件數掉下來，要教它認新的寫法。
  - 斷語、叮嚀提到的年份和系統，重點或「為什麼」裡找不到：`copy-rules.mjs` 的 `ungrounded()`。
  - 結論和理由方向相反（標成好的、理由卻多半是要小心的）：`crossed()`。兩邊都有的寫成兩邊都講，`tone` 用 `info`。
  - 同一句混用兩派（坊間文昌和《三命通會》、扶抑和調候…）：`mixedSchools()`。明講在比較兩派的不算。
- 沒填出生時間要先講：用到時辰的頁，老師的話下面要有一行「少看了什麼」。句子都在 `js/core/data-gap.js`（白話、一句、不用術語），
  老師卡放進 `basis.gap`、「老師說」放進 `storyBody({ gap })`，畫面的 class 是 `data-gap`。新工具用到時辰就要接，
  並加進 E2E「沒填出生時間（V2 第 6 輪 6H）」那張逐頁對照表（和時間無關的頁也列在裡面，寫空的）。
- 沒填出生時間（或時辰是推測的）：`js/core/birth-variants.js` 把出生那天切成八字不同的幾段（13 個時辰含早子、晚子，
  交節氣那天在節氣交接那一分鐘再切一刀），每段排一張盤、用分鐘數當權重，結果寫成「幾成的出生時間」（`shareWord()`：
  差不到半個百分點才講「六成」，否則講「近六成」「六成多」，一整組列出來加起來才不會超過十成）。
  不要只用預設時辰那張盤下結論；它要排十幾張盤，只在工作、人生專題用到時才載入，算不出來要顯示原因、主結果照常給。
- 「今年要注意」（`warning-focus.js`）：把一年的預警歸納成 7 個生活領域、附做法和依據；預警 → 主題的對照和交叉分析共用這一份。
  文字 `FOCUS` 放在這個檔（用到才載入），不放第一次就下載的 warning-texts.js。刑、害、破、合不列；
  `tests/warning-focus.test.js` 會掃描禁用字。
- 八字的「今年」一律用 `bazi.js` 的 `liChunYear(today)`（立春換年），不要用 `today.y`。
- **同一段時間只有一個答案**：順、偏順、平、偏守、守一律從 `verdict.js`（一天）、`verdict-span.js`（一個月、一年）拿，
  不要在畫面或別的模組自己加總、自己訂門檻。以前每一頁各算各的，72 位虛構人物的同一年有 14 位一處說順、一處說要守。
  `tests/one-answer.test.js` 會把同一天、同一月、同一年在各頁的等級拿來比，一處不同就紅。
  - 一天＝八字＋占星，一個月、一年＝八字＋紫微；其他系統只列參考。要加減一家的影響，改那一家在 `verdict*.js` 的算法，所有頁一起變。
  - 等級和「把握」的判法在 `levels.js` 的 `combine()`，等級的顏色、要不要寫「平」是哪一種也在那裡，不要自己比字串。
  - 四柱、節氣用外部曆法產生的固定樣本守著（`tests/calendar-external.test.js`）：換曆法函式庫或升級 `vendor/` 時先看它。
- 交叉分析（`cross-analysis.js`）：每個系統一個轉接函式，回傳 `{id, personal, available, covers, gaps, period, views}`；
  分類（多系統一致／部分一致／觀點不同／資料不足／沒有明顯訊號）寫死在 `compareSystems`，不加總、不換算機率。
  非個人的系統（天象、農民曆）`personal: false`，只放大環境、不算票。加新系統：寫轉接函式、在 `analyzePeriod` 的清單加一行，
  `covers` 照實填（填多了會把「資料不足」講成「沒有明顯訊號」）；文字放 `cross-texts.js`，`tests/cross-analysis.test.js` 會掃描禁用字。
  主要看還是參考（`role`）登記在 `system-roles.js`，綜合解讀的排序也讀同一張表；它只決定先講誰、先照誰做，不影響分類，
  漏登記 `tests/system-roles.test.js` 會紅。
- 不得新增任何把名單、生日、紀錄送出去的請求（E2E 的隱私測試會擋）。
- `index.html` 有內容安全政策（CSP）：不要寫行內 `<script>`、`onclick="…"` 這類 HTML 屬性、`style="…"` 字串或 `eval`／`new Function`；
  樣式用 `h()` 的 style 物件（CSSOM，CSP 不管）。新功能需要別的來源時要改 CSP，而放寬 CSP 要使用者同意
  （floor-guard 的 `csp-loosened` 會擋；每個 E2E 都監聽違規事件，漏了會紅燈）。

## 解讀內容的規則由哪條測試守著（V2 驗收）

改到這些地方先跑右邊那一條；規則真的要改，期望值和 `docs/DECISIONS.md` 一起改。

| 規則 | 測試 |
|---|---|
| 不編造、不引用沒排的盤 | `tests/chart-facts.test.js`（90 位虛構人物、三個日子逐句對回命盤）、`npm run qa:copy` J 類 |
| 第一層提到的年份、系統在第二層找得到 | `lintMaster()` 的 `ungrounded()`（每張老師卡） |
| 結論和理由同一個方向 | `lintMaster()` 的 `crossed()`；`tests/topics.test.js`「結論和理由同一個方向」 |
| 同一句不混兩派 | `lintMaster()` 的 `mixedSchools()`、`npm run qa:copy` J 類 |
| 沒填出生時間要先講 | `tests/data-gap.test.js`、E2E「沒填出生時間（V2 第 6 輪 6H）」 |
| 交叉分析點名的每一家都查得到依據 | `tests/cross-analysis.test.js`「結論點名的每一家都查得到」 |
| 交叉分析的契約欄位齊全 | `tests/cross-analysis.test.js`「資料契約」兩條 |
| 今年不點票、說法不同兩邊都寫 | `tests/synthesis.test.js`「今年不點票」、`tests/sides.test.js` |
| 解惑的結論只照卦 | `tests/guidance.test.js`「結論只照卦的吉凶」 |
| 同一年哪天打開都一樣 | `tests/year-parts.test.js`「同一年哪天打開都一樣」 |
| 同一段時間只有一個答案 | `tests/one-answer.test.js`、`tests/verdict.test.js` |
| 今天的等級不看農民曆 | `tests/daily.test.js`、E2E「運勢第一屏」 |
| 四柱、節氣和外部曆法一樣 | `tests/calendar-external.test.js` |
| 短期的方位碰到年煞要提醒 | `tests/fengshui-year-sha.test.js` |
| 換年、換日寫的和程式算的一樣 | `tests/date-rules.test.js` |
| 學齡前不講功課、不叫孩子自己去做，安全的話不寫錯 | `tests/tot-tables.test.js`（每張表逐句）、`tests/tot.test.js`（36 位虛構的孩子看各頁）、E2E「學齡前（2027/1/2）」、`npm run qa:copy`（小芽） |
| 未滿 18 歲不算配對 | `tests/couple.test.js`「未滿 18 歲不算配對」、E2E「配對不算孩子（2027/1/2）」 |

## 壞掉的時候也要說話（V2 第 7 輪）

- 整個分頁、一個工具、選號這種「整塊畫不出來」：`catch` 裡用 `reloadCard(err, '這一塊的名字')`（`js/ui/fold.js`），不要自己寫一句。
  它分得出三種錯：新舊版混在一起（自動重新載入一次）、檔案下載不到（請人確認網路、給「重新整理」）、算到一半出錯（照實寫）。
- 一張卡裡的一段：用 `failureText(err, 算錯時的話, { net: 下載不到時的話 })`（`js/ui/stale-module.js`）；它回 null 代表馬上會重新載入，不用畫。
  算錯不能叫人查網路，下載不到不能印瀏覽器的英文錯誤。
- 讀手機裡存的資料一筆一筆讀（`js/ui/records-store.js` 的 `rows()`），壞掉的只略過那一筆，
  名單上寫是誰、存檔時原樣留著，不能默默不見；選項類的設定讀出來先比對允許的值再用。
  打開 App 第一件事就是讀這些，丟錯的話整個 App 打不開、連備份都匯不出來。
- 用到才下載的 `import()` 一定要接失敗；把下載結果記起來重用時，失敗的不能記（不然之後按什麼都沒反應）。
- 測法：E2E 的 `breakable()` 給函式裝開關，讓它一叫就丟錯；`page.route(檔案, abort)` 模擬下載不到。兩種都要測到畫面上的字。
- `docs/qa/states.csv`（每個畫面的載入中、沒資料、出錯…）和 `docs/qa/v2-acceptance.md`（驗收逐項對到測試）由 `tests/states.test.js` 守著：
  改了測試名稱、稽核快照或畫面的字，那一格指不到東西就會紅，兩份表要一起改。

## 自動檢查（GitHub Actions：`.github/workflows/test.yml`）

每次 push 都跑：

1. **unit**：
   - `npm run test:coverage`：單元測試＋計算核心覆蓋率＋測試數，低於 `CONSTRAINTS.md` 的門檻就紅燈（測試只跑一次）。
   - floor-guard：和這次推上來之前的版本比，刪測試、加 skip、斷言變少、放寬門檻、前端新增對外請求，沒在 commit 說明登記「底線例外」就紅燈。
   - 效能預算：第一次打開要下載的量（gzip）不能超過 `CONSTRAINTS.md` 的預算。
   - 金鑰掃描（commit-craft 的 `secret_gate.py`，只報位置不印出值）、`npm audit`（high 以上的已知漏洞）。
   - 重新打包並確認 `vendor/`、`worker/dist/`、`index.html` 和 repo 裡的一樣（防止改了原始碼忘記重打包）。
2. **code-scan**：Semgrep 程式碼弱點掃描（和 unit 平行跑）：ERROR 等級 0 個、WARNING 不能比 `CONSTRAINTS.md` 的上限多，
   有檔案沒被掃到（掃不了）也紅燈。`npm run check` 不含 Semgrep：改了工作流或 JS，推之前先跑 `npm run scan:code`。
   工作流的 `run:` 只寫 ASCII，中文放 `env:` 再用 `$變數` 印（Semgrep 會把 run 裡的中文換成亂碼再解析，有些字變成反引號，
   整段讀不懂；`tests/constraints.test.js` 檢查）。
3. **e2e**：Chromium 與 WebKit（Safari 的引擎）各跑一次 E2E（預設在「減少動態效果」下跑，另有一組開著動畫），
   再跑 design-qa；報告與快照上傳成 Actions 附件（保留 7 天）。
   E2E 分五台跑，照「時間」不照「條數」分（`PWTEST_SHARD_WEIGHTS`，每份的條數比）：WebKit 一條平均 12 秒、Chromium 4 秒，最慢的兩條各要兩分多鐘。
   加了很多測試後，各份「E2E」那一步的時間差超過 3 分鐘時，把最久那一份的權重調小、最短的調大（清單照測試檔的行號排，先 Chromium 再 WebKit）。有沒有漏掉測試由 `tests/constraints.test.js` 實際列出來數。
   WebKit 要的系統套件存在 Actions 快取，安裝前取回、測試後有新的才存（一週沒用會被 GitHub 清掉，清掉後第一次照舊從鏡像站下載）。
   記錄裡安裝那一步的 `Need to get 2400 kB/164 MB` 前面遠小於後面，就是快取有用到（前面是這次還要下載的量）。
   裝好時只存「現在裝著的那個版本」（比套件＋版本，不比架構：26.04 的檔名是 `_amd64v3.deb`、dpkg 記 `amd64`），
   超過 240 MB 不存（取回會多一段下載、可能撞到時限）；
   整理那一步印「留下的個數／apt 資料夾裡的個數」；印「和取回的那份內容一樣，不用重存」就是沒變、不存。
   快取名稱是「內容雜湊＋執行編號」，每次都不一樣：快取存了就不能改，同名的存不進去，取回時拿的是最新建立的那份。
   安裝瀏覽器每次最多 5 分鐘、共 3 次（Ubuntu 鏡像站偶爾很慢），重試前先收掉上一次留下來的 apt-get；
   3 次都失敗多半是鏡像站的問題，到那次執行的頁面按 Re-run jobs 重跑（已經下載完的套件會先存進快取，重跑時只補剩下的）。
   快取的步驟不能用「出錯照樣算過」的設定（`tests/constraints.test.js` 擋），要寫成指令本身不會失敗。

第三方 action 一律固定到 commit（後面註明版本）：標籤可以被改指到別的程式。升級時用
`git ls-remote https://github.com/actions/checkout 'refs/tags/v7*'` 查新版的 commit 再換（`tests/constraints.test.js` 檢查沒有用標籤）。

結果在 https://github.com/xin7355-collab/star/actions 。

## 檔案結構

```
index.html, manifest.webmanifest, sw.js, version.json, icons/   PWA 外殼（App 圖示由 npm run gen:icons 產生；分頁圖示是 index.html 裡的 SVG）
css/tokens.css        顏色、字級、間距、動畫時長等設計變數（全站只從這裡取；主題「星夜鎏金」）
css/app.css           樣式與動畫（手機優先，檔尾是「減少動態效果」）
js/app.js             分頁切換（運勢、命盤、占卜、我的）、分享面板、提示訊息、本機資料
js/config.js          AI Worker 網址（公開設定，不放金鑰）
js/version.js         版本號
js/core/              計算核心（不碰畫面，可在 Node 測試）
  date.js tz.js places.js     生日解析、時區與夏令時、出生地
  astro.js natal.js zodiac.js 行星位置、上升天頂、本命資料（natalPoints：沒有出生時間時取當天中間的位置，配對和行運共用）、星座
  natal-transits.js           行運對本命：行運行星對本命點的相位、找最準的時刻、靠近或遠離、白話（運勢推算過程的「我的行運」，用到才載入）
  solar-return.js solar-return-texts.js  太陽回歸盤：太陽回到出生度數的時刻、整宮制排盤、回歸上升與角宮行星的重點（運勢「今年」的推算過程、交叉分析的一年）
  levels.js                   五個等級、把握高低，和「兩家說得一不一樣」的判法（一個答案的核心，全 App 共用）
  verdict.js verdict-span.js verdict-texts.js  一天的答案（八字流日＋占星行運）；一個月、一年的答案（八字＋紫微）；加減了哪幾條寫成白話
  span-cells.js               運勢上面那排的 7 格：哪一段時間、答案、原因（這個月、今年）
  today-story.js span-story.js  「老師說今天」、「老師說這個月、今年」：合成一段白話（一句總結、三個面向、要小心、時機）
  today-master.js sky-day.js  一天的老師卡文字；占星的一天怎麼講（碰到本命的哪個點、能做什麼或要防什麼）
  day-log.js day-check.js     準度紀錄：每天問一次昨天過得怎麼樣，只存日期和評分；滿 30 天的對照（和日期錯開的 1,000 次比，看是不是碰巧）
  synastry.js                 配對（快速看星座；精準看兩張星盤的度數相位）；家人、朋友、同事的講法在 PAIR_TEXT_KIND，分數同一份
  fate-thread.js              配對結果的圖：兩人「紅線牽星」（命星、分數越低垂越多的線、星塵；家人朋友是金線）、多人「星宿圖」（星位、連線粗細、名字標籤放得下才擺）的座標（只管畫面位置，分數由 synastry.js 決定）
  tarot.js tarot-reading.js   塔羅抽牌；牌位情境、主題（感情／工作／財運）、整副牌陣分析
  tarot-master.js tarot-say.js  塔羅的老師怎麼看：整副牌一句答案、最關鍵的三張（只換講法，好壞照 tarot-reading.js）；78 張正逆位各一句白話和做法
  tarot-deck.js               自訂牌組：檔名認牌（中文、英文、常見編號；模糊的不猜）
  palm.js palm-texts.js       掌紋：掌心框座標、線形範本與描線判定、斷掌、白名單；解讀文字（兩端刻度、不論吉凶）、老師卡（palmMaster）
  calendar.js                 農曆換算、農民曆
  bazi.js ziwei.js            八字（大運流年、犯太歲）、紫微（含流月、流日：斗君起月、閏月十五日為界）
  geju.js                     八字月令格局（子平真詮的取格與成敗救應）
  ys-methods.js               喜用神三種取法（扶抑、調候、格局）並列與把握高低、改選哪一種、用過去的年份核對（附打亂順序的對照）
  ziwei-pattern.js            紫微雙主星組合、三方四正、命宮格局；大限順不順（decadeSanFang：本命的三方四正加上大限自己的四化）
  ziwei-flow.js               紫微流月、流日的白話：命宮走到哪一宮、四化落在哪、祿忌入命的順與要小心、逐日記號（流月流日本身在 ziwei.js 的 flows）
  maya.js numerology.js chenggu.js  瑪雅曆、生命靈數、稱骨
  human-design.js             人類圖排盤：輪盤、九個中心、36 條通道、設計時刻（太陽往回剛好 88 度，迭代求根）、類型和做決定的方式（把通道連成圖，找馬達到喉嚨）、
                              差幾分鐘會換什麼（hdNearby）、沒填時間時一整天都一樣的是什麼（hdAcrossDay）
  ephem-fix.js                星曆修正表（gen-ephem-fix.py 產生，請勿手改）：1900～2050 年把手機上的星曆補到和 NASA 差幾角秒，範圍外不修正
  hd-master.js hd-texts.js    人類圖的老師怎麼看、點中心和通道的說明、出生時間差幾分鐘的提醒；每一句都自己寫，不能照抄原書和別的網站（NOTICE.md）
  bodygraph.js                人體圖的座標與要畫的線、點：畫面（ui/bodygraph.js）和圖卡（ui/bodygraph-poster.js）共用一份，兩邊才不會畫得不一樣
  chenggu-master.js            稱骨的老師怎麼看：這副骨頭怎麼走、現在在哪一段（三段苦順照 chenggu.js 的歌訣）
  name.js name-texts.js zhuyin.js kangxi-data.js  姓名學（康熙筆畫、五格三才、81 數理、注音）
  name-master.js               姓名的老師怎麼看：81 個數各一句、及不及格、前後半段、跟長輩和家人怎麼相處（分數和吉凶照 name.js）
  hours.js hour-windows.js hour-guess.js  沒有出生時間：13 個時辰各排一次、比出哪些不變；用個性和人生大事推測時辰（附「比亂猜好多少」）
  hours-master.js              時辰不確定的老師怎麼看：哪些照樣看得準、哪些先別看、去哪裡查；有時間的人講離換時辰幾分鐘
  timing.js                   吉時表、擇日、近期提醒（逆行、日月食、月相、換流月）
  career.js                   工作性質（多系統投票；紫微那一票看官祿宮三方四正，ziweiNatures）、喜用行業、未來三年與十年方向
  fengshui.js                 開運佈置：財庫、八宅命卦、九宮飛星、明財位、水晶／魚／植物
  system-roles.js             哪一種問題主要看哪幾家、哪幾家當參考（個性、十年、今年、這個月、今天）
  data-gap.js                 沒填出生時間時，老師的話下面那一行「少看了什麼」（每一頁的句子集中一份）
  date-rules.js               每個系統從哪天換年、換月、幾點換日：第二層「換年換日」那一行、交叉分析的契約共用一張表
  year-sha.js                 一年的煞位（五黃、二黑、太歲、歲破）：開運佈置、宅盤、解惑「往哪裡走」、今日幸運小物、奇門順的方向、家人的房間、八字補運的方位共用；
                              新寫到方位的地方都要接這一份：一整年用的（座位、床、找工作）用 taisuiFacing、shaTimes、lifeDirNote，當天或一個時辰的用 dirShaNote
  fengshui-fix.js             格局改不了的化解（30 種形煞，能改／擋／化三段）、八宅凶方與飛星的化解原理
  xuankong.js                 玄空宅盤（下卦）：運盤、山星向星、四種格局與特殊格局、兼向提醒、建議清單（坐向和入住年只存手機）
  qimen.js qimen-texts.js     時家奇門（轉盤、拆補法、中五寄坤）：定局、地盤天盤、九星八門八神、值符值使、旬空驛馬、年命落宮、一宮順不順
  qimen-master.js             奇門的老師怎麼看：往哪走、自己順不順、哪個時辰最順（只換講法，順平卡照 qimen.js；年紀、半夜、過去的時辰各有講法）
  family.js                   家人關係：兩人互動、通關五行、六親與宮位、全家五行與房間方位
  family-master.js            家人關係的老師怎麼看：誰最幫得上、跟誰要磨合、哪一年誰要留意（照 family.js 的 pairOf、familyOverview）
  iching-hexagram.js          卦象核心（梅花、六爻、金錢卦共用）：八卦、六十四卦、本變互錯綜、爻題、考變占讀哪幾句
  iching-coins.js             金錢卦：幾個背面換成 6～9、手機代擲、六次排成一卦
  shake.js toss-path.js       搖手機偵測（開始搖、停下來）、龜殼灑出銅錢的軌跡（全畫面龜殼用）
  iching-interpret.js         起卦結果配《周易》原文與白話（照考變占讀哪幾句；只在起卦後才載入）
  iching-log.js               解惑的起卦紀錄：參數白名單（備份檔也走這裡）、照參數重算、規則版本 RULES、24 小時內重複起卦、篩選
  iching-zhouyi-data.js       《周易》64 卦的卦辭、彖傳、大象、爻辭、小象（gen-zhouyi.py 產生，請勿手改）
  iching-plain.js             卦辭、爻辭的白話（本 App 自寫，每句都是「原文在說什麼：生活裡怎麼做」）
  iching.js iching-texts.js   梅花易數起卦（時間、數字、外應：看到幾個、聽到幾聲、人或動物＋方位）、
                              應期參考（卦氣的日子、成卦之數）、六十四卦白話、體用四階段與總斷
  liuyao.js                   六爻納甲：八宮世應、六親六神、用神旺衰、動變（多動爻含伏吟反吟）、伏神、應期、
                              三合局（成局、虛一待用、等填實沖開）、原神忌神仇神（貪生貪合忘剋、雖有如無）、八宮資訊
  jiehuo.js                   解惑的困擾類型與具體步驟
  blood.js                    血型性格與相處（流行文化）
  blood-master.js             血型的老師怎麼看：四個血型 × 大人、孩子、長輩各一套
  windfall.js                 偏財指數、樂透幸運號碼
  lotto-master.js             樂透的老師怎麼看這七天：最旺、要守的一天、天生靠哪一種財（只換講法，高低照 windfall.js）；不能寫成挑日子買彩券
  star-fall.js                樂透星落：星空裡每顆號碼星的位置、道符和托盤（畫面矮時道符縮小）、光的角度、流星的關鍵影格（只管演出，號碼由 windfall.js 決定）
  daily.js                    一天的內容：等級（verdict.js）、各系統怎麼看、農民曆的凶日（只提醒、不影響等級）、幸運色與方位
  reading.js reading-texts.js 多系統綜合解讀、多胞胎、各系統白話內容
  overview.js report.js       「一張圖看完」和「整本報告」寫什麼：只整理頁面已經有的判斷，圖、報告和頁面才是同一個答案（畫在 ui/overview-poster.js、ui/report-pdf.js）
  pdf.js                      把一頁一頁的 JPEG 包成 PDF（手寫，不用套件；中文字型太大，所以每頁是一張圖）
  year-parts.js               綜合解讀的「今年」看整年：木星、土星哪天換星座、流年印記哪天換，切成幾段；滿四個月才算那一年的好壞
  sides.js                    幾個系統加成一個等級時，各家自己怎麼看（順、好壞參半、要守）；說法不同就組成一句，人生時間軸、工作時間軸、人生專題用
  cross-analysis.js cross-texts.js  交叉分析：同一段期間（一天、一個月、一年）各系統怎麼看，依 9 個主題分五類並列（判斷和文字分開）
  warnings.js warnings-base.js  流年、流月的預警與神煞；共用格式和流日（運勢一打開就要用，所以拆開）
  warning-focus.js            「今年要注意」：預警歸納成生活領域（意外與出門安全、身體健康…）、碰到的太歲（taisuiOf）＋預警的主題對照（交叉分析共用）
  records.js                  名單與紀錄的驗證、備份格式
  zh.js zh-data.js            簡轉台灣繁中
js/ui/                共用元件（生日表單、圖卡 poster.js（一張張畫、只畫重點，「一張圖看完」overview-poster.js、「整本報告」report-pdf.js 用同一套分享面板）、儲存、AI 佇列、自動更新、動畫 motion.js（含動畫強度）、圖示 icons.js、命理圖 charts.js（羅盤、飛星路線、五行生剋圖、八卦載入）、人體圖 bodygraph.js（圖用 SVG 畫，九個中心是疊在上面的真按鈕）、
                      吉時條／彩球／時間軸／擇日格／兩端刻度 widgets.js、掌紋圖 palm-chart.js、塔羅牌面與放大 tarot-art.js、
                      全畫面儀式（都用到才載入）：抽牌 tarot-ritual.js、龜殼擲銅錢 coin-shell.js、樂透星落 lotto-ritual.js，
                      背後頁面鎖住與關閉共用 ritual-layer.js、樣式表用到才下載 lazy-style.js；自訂牌圖倉庫 deck-store.js（IndexedDB））
js/views/             today（運勢的外框：今天／這個月／今年、7 格；day-panel 今天、span-panel 這個月和今年、today-process 和 process-cards 推算過程、
                      pick-day 挑日子，都是切過去或打開才載入；day-log-card 準度紀錄、day-check-card 滿 30 天的對照結果）、destiny（命盤：tool-career、tool-fengshui、tool-family、tool-blood、tool-palm、tool-cross（交叉分析）、tool-qimen（奇門遁甲）、tool-name（姓名）、
                      tool-chenggu（稱骨）、tool-human-design（人類圖）、tool-hours（時辰不確定）、tool-people（我需要的人）、tool-topics（人生專題）；ys-card 是八字「五行與喜用神」裡的三種取法和核對年份；overview、report 是綜合解讀的「一張圖看完」和「整本報告」，
                      career-of 是工作頁和整本報告共用的工作計算）、
                      oracle（占卜：jiehuo（起卦紀錄清單 jiehuo-log.js 打開才載入）、tarot、lotto、match）、me（我的）；profile.js 把一個人的各系統命盤一次算好
vendor/               打包好的第三方函式庫（來源與授權見 NOTICE.md）
worker/               Cloudflare Worker（AI 代理，選用）
scripts/              打包、產生清單與資料、本機伺服器、design-qa
tests/                單元測試；tests/e2e/ 手機尺寸端對端測試
docs/qa/              design-qa 狀態表、豁免、簽核、效能紀錄、V2 驗收對照表（每一項由哪條測試守著）
docs/diagrams/        使用說明圖解的來源（archify），匯出的 SVG 在 docs/img/
docs/specs/           還沒實作的功能規格與開發計畫（文昌兩張表並列：wenchang.md）
.claude/rules/        只在改到特定檔案時才載入的規則（開頭的 paths: 寫哪些檔案）
.claude/skills/       開發用技能（見下）
```

## 開發用技能（`.claude/skills/`，來源 skl，MIT）

最多留 15 個：每個技能的說明每一輪都會放進對話，太多反而不知道該用哪個（`python3 /tmp/skl/xin-toolkit/skills/app-bootstrap/scripts/bootstrap_app.py listing --target .` 檢查）。
前三個是建置會用到的程式，不能拿掉。

| 技能 | 在這個專案用來 |
|---|---|
| design-qa | `npm run qa:design`（CI 用它的 `rendered_audit.py` 判定）、`docs/qa/` |
| hairline-create | `node scripts/build-illos.mjs` 用它的 `kernel.js` 產生線條插圖 |
| archify | `node scripts/diagrams.mjs` 用它畫使用說明的圖解 |
| constraint-driven-development | 品質底線 `CONSTRAINTS.md` 與 `npm run check`（floor-guard 擋偷刪測試、放寬門檻） |
| app-guardrails-audit | 防禦健檢：金鑰外洩、併發、退避、OOM 等（開工作階段時自動跑） |
| commit-craft | commit 訊息格式、推送前掃金鑰（CI 也用它的 `secret_gate.py` 掃這次推上去的變更） |
| dependency-auditor | 授權與漏洞掃描（第三方只收 MIT 等相容授權） |
| idea-precheck | 選函式庫、做大功能前查現成方案、授權與維護（結論在 DECISIONS.md） |
| source-driven-development | 實作照官方文件與原始碼，不憑記憶 |
| e2e-testing | `tests/e2e/` 的寫法與 CI |
| ui-audit | 介面健檢三階段（診斷、改版、前後對照），報告在 `.ui-audit/` |
| ui-ux-pro-max | ui-audit 的診斷規則與設計資料庫 |
| design-taste-frontend | ui-audit 改版階段的設計方向（ui-audit 需要它） |
| zh-tw-humanizer | 畫面文字的台灣用語檢查 |
| ai-model-router | Worker 只寫等級（smart），模型下架自動換 |

2026-11-30 拿掉 performance-optimization（modulepreload 與量測已做完，紀錄在 `docs/qa/performance.md`）；
要做效能專案時用 app-bootstrap 的 `install --skills community/skills/performance-optimization` 裝回來。
