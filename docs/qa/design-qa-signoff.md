# UI 完工簽核（design-qa）

依 `.claude/skills/design-qa/assets/finish_signoff.md` 填寫；貼的是腳本的判定行，不是摘要。
2026-12-22 整份重簽（今日、時運合成「運勢」）；以前的簽核在 git 歷史裡。

**畫面／流程：** 四個分頁（運勢的今天／這個月／今年、命盤的 19 個工具、占卜的解惑／塔羅／配對／樂透、我的）＋分享圖卡、一個人的卡片、AR 星空與羅盤
**版本：** 2026.12.18-83
**擷取的寬度：** 320 × 760、390 × 760、1440 × 760（`npm run qa:design`，Chromium，掃到底的整頁快照）
**設計稿：** 無（「星夜鎏金」主題；色彩、字級、間距、動畫時長集中在 `css/tokens.css`，圖形顏色在 `js/ui/palette.js`）
**審查人（要真人）：** 尚未指定（目前只有自動檢查，要真人看的列在第 4 節）

## 1. 原始碼檢查（`finish_lint.py css js index.html`）

- 判定：`design-qa finish lint: CLEAN (247 files; 0 blocker, 0 high, 0 warn; template traits 0 -> generic risk LOW)`
- 抑制：`index.html` 的分頁按鈕、「關閉」按鈕標 `design-qa: allow BUTTON_NO_ACTION`（點擊事件在 `js/app.js` 統一綁定，工具只看同一行）
- 樣板感：generic risk LOW

## 2. 狀態表（`state_matrix_checker.py --matrix docs/qa/states.csv`）

- 判定：`design-qa state matrix: COMPLETE (53 surfaces, 100% of required states covered; 0 blocker, 0 high, 0 warn)`
- 每一格的證據要指到現在的 E2E 測試、稽核快照或程式裡真的有的字；`tests/states.test.js` 核對，指不到就紅
- 標 NA 的都在表裡寫原因，主要三種：手機 App 沒有懸停、寫進手機是同步的沒有「處理中」、資料在手機裡打開就有所以沒有「載入中」
- 這次補上的出錯狀態：第一次打開有檔案沒下載到、整頁載不出來、算到一半出錯（運勢、樂透、配對、塔羅、交叉分析、奇門、行事曆）、
  解惑擲銅錢／看到聽到／紀錄下載不到。以前這些是空白、永遠轉圈，或把 App 的錯說成網路問題

## 3. 實際畫面稽核（`rendered_audit.py`，每張快照一次）

快照時開「減少動態效果」並等動畫播完，量的是使用者最後看到的畫面；推算過程的摺疊全部打開再量。

| 快照組 | 寬度 | 狀態 | 判定 |
|---|---|---|---|
| standard | 320／390 | 第一次使用（空白）、一般資料 | 84 張全部 CLEAN（0 blocker、0 high、0 warn） |
| long | 320／390 | 長內容：49 人、300 筆紀錄、20 字無空格英文名字、6 字本名、宜 30 項、AI 200 字 | 80 張全部 CLEAN（0 blocker、0 high、0 warn） |
| wide | 1440 | 長內容 | 40 張全部 CLEAN（0 blocker、0 high、0 warn） |

- 這次補了「人生時間軸」整頁（以前漏掉），補上就抓到兩個清單的量測代號重複，已修
- 豁免（`docs/qa/design-qa-waivers.csv`）只有兩類：隱藏的檔案選擇器（實際按的是旁邊 44px 的按鈕，WCAG 2.5.8 Equivalent）、
  讀螢幕軟體專用的播報區（畫面上看不到）
- 焦點資料來自真的鍵盤 Tab 走一遍：是
- CONTRAST_UNVERIFIED：0

其他自動檢查（同一份程式）：單元測試 1,570 個全過、E2E 438 條（iPhone 尺寸的 Chromium 和 WebKit）437 過、1 略過（Linux 的 WebKit 沒有 WebGL，跑不了真的手部模型）；`npm run qa:copy` 735 張卡 0 問題；`npm run scan:code` ERROR 0、WARNING 34（上限 34）、掃不了 0

## 4. 腳本量不到的（要人工）

- [ ] 螢幕閱讀器（iPhone 旁白 VoiceOver）走一次主要流程：**沒驗到**（標籤、播報的字由 E2E 檢查，沒有真的聽過）
- [ ] 真的 iPhone Safari 與主畫面 App：**沒驗到**（E2E 用 WebKit 引擎，最接近但不等於實機）
- [ ] 塔羅儀式的手指操作（滑過扇形、停留 0.6 秒）、放大看牌的拖曳：**沒驗到**（E2E 用滑鼠模擬）
- [ ] 掌紋：真的手掌照片上描線判定與自動定位準不準、iPhone 下載 22MB 辨識模型的時間和記憶體：**沒驗到**
  （repo 沒有授權乾淨的手掌照片，只用範例線形和程式畫的手掌測；所以只當建議、可以改）
- [ ] 行事曆：iPhone 按「加到行事曆」會不會跳「加入全部」：**沒驗到**（E2E 只驗下載的檔案內容）
- [ ] 手機羅盤、AR 星空：真實磁力計方向、權限詢問、相機疊圖對齊：**沒驗到**（E2E 用模擬的方向事件）
- [ ] 朗讀：iPhone 內建中文語音的聲音與斷句：**沒驗到**（E2E 用假的語音引擎檢查唸的內容）
- [ ] 一張圖看完、整本報告（2026-12-28 加）：iPhone 的字型排出來的樣子、分享到 LINE、存到「檔案」、點目錄會不會跳、從分享選單列印：
  **沒驗到**（這裡的字型是思源黑體；E2E 只驗排版、檔案內容和分享時帶的檔）
- [ ] 人類圖（2026-12-28 加）：iPhone 上人體圖的字有沒有擠在一起、中心好不好點、圖卡分享到 LINE 清不清楚：**沒驗到**（這裡用 WebKit 看過 320、390 寬）
- [x] 文案：`npm run qa:copy` 逐張卡檢查（口吻、術語、錯字、對不對得上命盤），結果見上一行
- [x] 極端資料：最長名字、最多名單與紀錄（上表 long）；慢速網路見 `docs/qa/performance.md`

## 決定

- [ ] 可上線：沒有 blocker，每個豁免都有依據
- [x] 上線但有待辦：第 4 節沒打勾的九項要用真的 iPhone 看一次
- [ ] 未完成

簽核：Claude Code（自動檢查）；真人審查待補　日期：2026-12-22
