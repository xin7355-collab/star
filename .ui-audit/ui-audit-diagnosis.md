# UI Audit — Diagnosis Report
Generated: 2026-11-29（第二次健檢；上一次的報告在 2026-11-29-r19/）
Project: star（手機優先的星座／命理 PWA）
Stack: 純 HTML／CSS／JavaScript（ES modules，沒有框架）；設計 token 在 css/tokens.css；只有深色主題

## 怎麼量的
- `scripts/ux-measure.mjs`：Playwright 用 **iPhone 13（390×844）** 打開 5 個分頁、15 個命盤工具、4 個占卜面板、第一次打開的空白狀態，
  每一頁量：要滑幾個螢幕、最小的字、小於 12px 的字、小於 44pt 的按鈕（Apple 建議）、工具切換要等多久、摺疊數量、橫拿手機會不會超出。
  每一頁最上面一屏的截圖在 `shots/`，數字在 `shots/measure.json`。
- 首次載入：模擬 4G（9Mbps、85ms）沒有快取。
- 另外用上一輪的 design-qa（134 張快照：對比、焦點、觸控、溢出）和文案稽核（315 張卡）的結果。

## Summary
- **Total issues found:** 11
- **Critical:** 0 | **High:** 4 | **Medium:** 4 | **Low:** 3
- 這次不改程式，只診斷；建議先改的範圍在最後一節，等使用者選。
- 已經修好、不列入：使用者回報的「一次匯入很多張牌圖」全部對不到檔名（這一輪先修了，見 git 紀錄 abf10a0）。

## Design System Recommendation
上一次 `search.py --design-system` 回的是落地頁、淺色、外部字型，不採用（理由見 2026-11-29-r19/ui-audit-diagnosis.md）。
這次沿用既有的深色星空＋金色 token，不另外搜尋。

## Findings by Priority

### P1: Accessibility (CRITICAL)
| # | Rule | File | Line | 在 iPhone 上會遇到什麼 | 怎麼修 | Severity |
|---|------|------|------|----------------------|--------|----------|
| 1 | heading-hierarchy／consistent-help | js/ui/glossary-ui.js | 36 | 沒有卡片標題的卡，「看不懂的名詞？點開看白話」被放在整張卡的**最上面、標題之前**：今日的分數卡、第一次打開的「輸入你的生日」表單、命盤的工具選單、我的星盤卡，讀螢幕軟體也會先念這句再念標題 | 只放在講解型的卡（老師解盤、依據清單）；沒有卡片標題的卡放在最下面；表單、選單、分數卡不放（data-no-glossary） | HIGH（和 P4-1 同一件事） |

已通過：design-qa 對比 4.5:1、焦點看得到也走得到、焦點不被固定列擋住；`prefers-reduced-motion` 全域處理；底部分頁有 `aria-current`；刪除名單、清紀錄、取代備份、全部刪除都會先確認。

### P2: Touch & Interaction (CRITICAL)
| # | Rule | File | Line | 在 iPhone 上會遇到什麼 | 怎麼修 | Severity |
|---|------|------|------|----------------------|--------|----------|
| 1 | touch-target-size | css/app.css、js/ui/widgets.js | 377（.hours 13 欄）、722（只有 ≤379px 才換兩排）；widgets.js 44 | 今日的吉時表在 390 寬的 iPhone 13／14／15／16 上一排 13 格，**每格只有 22pt 寬**（量到 22×56），手指很容易點到隔壁的時段 | 寬度 ≤480px 都改成兩排（7＋6），每格約 44pt 寬 | HIGH |
| 2 | touch-target-size | css/app.css | 172–175（.seg label min-height 40px）、206（.btn.small 40px） | 分段選項（男／女、國曆／農曆、占卜的解惑／塔羅…）和小按鈕（搭配看的按鈕、去做測驗）高 40pt，比 Apple 建議的 44pt 矮；每頁 3～45 個 | 提到 min-height 44px（版面會長一點點，量一次 320 寬） | MEDIUM |

已通過：按下去有回饋（上一輪加的）、快速連點不放大、拖曳描線有按鈕替代（復原、重描）。

### P3: Performance (HIGH)
已通過：首次載入（模擬 4G、沒有快取）**1.2 秒出畫面、共 451KB**，沒有單檔超過 150KB；15 個命盤工具切換都在 0.6 秒內（最慢的時辰對照 589ms、人生專題 267ms）；星曆函式庫用到才載入。

### P4: Style Selection (HIGH)
| # | Rule | File | Line | 在 iPhone 上會遇到什麼 | 怎麼修 | Severity |
|---|------|------|------|----------------------|--------|----------|
| 1 | consistency／visual-hierarchy | js/ui/glossary-ui.js、css/app.css | glossary-ui.js 21–37；app.css「每張卡的看不懂的名詞」那段 | 「看不懂的名詞？點開看白話」**幾乎每張卡都有**：今日 7 次、瑪雅 8 次、姓名 7 次、時運 5 次；每張卡第一眼看到的都是同一句金色的字，搶走標題和結論的注意力（上一輪加的，副作用） | 一頁只放在講解型的卡；改成標題右邊的小「名詞」按鈕（不占一整行）；表單、選單、分數卡、星盤基本資料卡不放 | HIGH |
| 2 | no-emoji-icons | js/views/destiny.js 1251、multi-picker.js 46／61、tool-family.js 151、ui/compass-live.js 70、ui/tarot-ritual.js 44 | — | ✓ ✕ ★ ↔ 當文字符號用在句子裡（不是結構性圖示），iPhone 上顯示正常 | 不用改 | LOW |

### P5: Layout & Responsive (HIGH)
| # | Rule | File | Line | 在 iPhone 上會遇到什麼 | 怎麼修 | Severity |
|---|------|------|------|----------------------|--------|----------|
| 1 | content-priority | js/views/destiny.js（各工具組卡片的地方）、js/views/today.js | — | **頁面太長**：人生時間軸 13.4 屏、開運佈置 12.8、瑪雅 11.1、八字 10.5、工作 9.8、紫微 9.7，連「今日」都要滑 8.1 屏；想找某一段（例如八字的大運、開運佈置的財位）只能一直往下滑，滑過頭再滑回來 | 每個工具最上面加「跳到」的小標籤（點了捲到那一段），右下加「回到頂端」；次要的卡（例如原始資料、規則說明）預設收起 | HIGH |

已通過：viewport 沒有禁止縮放；直拿、橫拿（844×390）都沒有水平捲動；安全區域（瀏海、Home 條）有留空間。

### P6: Typography & Color (MEDIUM)
| # | Rule | File | Line | 在 iPhone 上會遇到什麼 | 怎麼修 | Severity |
|---|------|------|------|----------------------|--------|----------|
| 1 | readable-font-size | css/app.css | 689–698（紫微格子 11px）、426（時運熱度圖的分數 11px）、327（「我」的標籤 11px） | 紫微命盤一頁 41 處、時運 44 處是 11px 的字；iPhone 上要湊近看 | 紫微格子點一下宮位放大看（或格子內只留主星，次要星放到點開的說明）；熱度分數和「我」標籤提到 12px | MEDIUM |
| 2 | readable-font-size | js/views/destiny.js | 1045、1052（稱骨的 `<small>`）、1001（生命靈數 ×2） | 稱骨的骨重、早中晚年小字 **10.8px**（全 App 最小）；生命靈數九宮格的 ×2 是 11px | 這兩處改成 12px | MEDIUM |

### P7: Animation (MEDIUM)
| # | Rule | File | Line | 在 iPhone 上會遇到什麼 | 怎麼修 | Severity |
|---|------|------|------|----------------------|--------|----------|
| 1 | excessive-motion／電量 | css/app.css | 43（背景星星 twinkle 無限循環） | 背景一直在動，長時間開著會多耗一點電；「減少動態效果」或「顯示與動畫」調弱時已經停 | App 切到背景時暫停（visibilitychange） | LOW |

### P8: Forms & Feedback (MEDIUM)
| # | Rule | File | Line | 在 iPhone 上會遇到什麼 | 怎麼修 | Severity |
|---|------|------|------|----------------------|--------|----------|
| 1 | progressive-disclosure | js/views/destiny.js（人生時間軸、工作、綜合解讀、瑪雅） | — | 一頁的摺疊很多：人生時間軸 20 個（19 個收著）、工作 17、綜合解讀 16、瑪雅 16；要點開好幾層才找得到想看的 | 和 P5-1 一起做：「跳到」標籤直接打開那一段的摺疊 | MEDIUM |

已通過：生日表單有看得到的標籤、年份是數字鍵盤（inputmode numeric）、時間用系統的時間選擇器；錯誤訊息寫原因和能做什麼。

### P9: Navigation Patterns (HIGH)
| # | Rule | File | Line | 在 iPhone 上會遇到什麼 | 怎麼修 | Severity |
|---|------|------|------|----------------------|--------|----------|
| 1 | nav-hierarchy／discoverability | js/views/destiny.js | 22–37（TOOLS 15 個）、85–99（一個下拉選單） | 命盤的 **15 個工具藏在一個下拉選單**裡，畫面上只看得到目前這一個；第一次用的人不知道有人生專題、開運佈置、掌紋這些；選單卡片本身還占了第一屏的三分之一 | 改成分組的工具格（例如「整體看」「單一系統」「生活應用」），一眼看到全部；目前的工具用標題顯示，點一下展開切換 | HIGH |
| 2 | deep-linking | js/app.js | 166 附近（切分頁只改 hidden，不寫網址） | 加到主畫面後沒有上一頁按鈕，影響小；但沒辦法把「某個工具」存成捷徑或傳給別人 | 之後要分享特定頁面再做（#destiny/topics 這種網址） | LOW |

### P10: Charts & Data (LOW)
| # | Rule | File | Line | 在 iPhone 上會遇到什麼 | 怎麼修 | Severity |
|---|------|------|------|----------------------|--------|----------|
| 1 | （併入 P6-1） | — | — | 紫微格子、熱度圖的小字 | 見 P6-1 | — |

已通過：五行圖、羅盤、時運圖都有文字摘要（aria-label）；好壞同時用文字標示，不只靠顏色。
塔羅小牌上的牌名換算後只有 6.8px，但旁邊有大字的牌名，屬於裝飾，不列。

## Files Scanned
- 真瀏覽器：scripts/ux-measure.mjs（22 個畫面＋第一次打開）、首次載入量測（模擬 4G）
- index.html、css/tokens.css、css/app.css
- js/app.js、js/ui/glossary-ui.js、js/ui/widgets.js、js/ui/master.js
- js/views/today.js、fortune.js、destiny.js、oracle.js、tarot.js、me.js、js/ui/birthform.js

## 建議先改的範圍（影響最大的排前面，等使用者選）
1. **名詞白話不要到處都是**（P4-1、P1-1）：只放講解型的卡、改成標題旁的小按鈕。影響每一頁，上一輪造成的副作用。
2. **命盤 15 個工具改成看得到的工具格**（P9-1）：第一次用的人也找得到人生專題、開運佈置、掌紋。
3. **長頁面加「跳到」標籤和回到頂端**（P5-1、P8-1）：人生時間軸、開運佈置、瑪雅、八字、工作、紫微、今日。
4. **吉時表在 390 寬的 iPhone 改兩排**（P2-1）：一行 CSS，按錯時段的問題就沒了。
5. **小字和 40pt 的按鈕**（P6-1、P6-2、P2-2）：稱骨、生命靈數、熱度圖提到 12px；分段選項和小按鈕 44pt。
6. 低優先（P4-2、P7-1、P9-2）：可以之後再做。
