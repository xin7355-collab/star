# UI Audit — Redesign Report
Generated: 2026-11-29（第二次健檢；使用者選「推薦的全做」）

## Aesthetic Direction
- **Tone:** 沿用既有的深色星空＋金色 token（css/tokens.css），這次的重點是**找得到、點得準、看得懂**。
- **Rationale:** 診斷量到的問題都是使用上的摩擦（頁面 8～13 屏、工具藏在下拉選單、22pt 寬的格子、11px 的字），
  不是風格。design-taste-frontend 自己寫明 Not for dashboards or app screens（它是給網站、落地頁的美術方向），
  這次不用；ui-ux-pro-max 的規則（44pt 觸控、12px 以上、progressive disclosure、consistent help）照用。

## Issues Addressed
| Diagnosis # | Rule | Action Taken |
|-------------|------|-------------|
| P4-1、P1-1 | consistency、heading-hierarchy | 名詞白話從「每張卡最上面一整行」改成卡片標題右邊的「名詞白話」小按鈕（沒有標題的卡放最下面）；生日表單、命盤工具選單不放；今日分數卡放進「這個分數怎麼來的」（data-gloss-here）。 |
| P9-1 | nav-hierarchy／discoverability | 命盤加分組工具格（整體看、生活應用、單一系統），第一次打開攤開、選過一次收起；目前的工具標出來（aria-current）。 |
| P5-1、P8-1 | content-priority、progressive-disclosure | 每頁最上面「跳到」標籤（3 張以上有標題的卡才出現），點了捲到那張、焦點移到標題；右下「回到頂端」只在往上滑時出現，頁尾多留 80px。 |
| P2-1 | touch-target-size | 吉時表 ≤480px 改 7＋6 兩排（原本只有 ≤379px）。 |
| P2-2 | touch-target-size | `.seg label`、`.btn.small` 40 → 44px；第三階段量測後再補：吉時表、熱度圖 7 欄時欄距 2px（每格 44.6pt）、文字按鈕（編輯、刪除、查看）最小 44pt 寬、勾選框 24×24。 |
| P6-1、P6-2 | readable-font-size | 稱骨小字、生命靈數 ×2、熱度圖分數、「我」標籤、九宮格小字 10.8～11px → 12px；紫微格子另加 12 宮大字地圖（點一宮捲到放大說明）。 |
| （加圖 1） | 看得懂 | 十神關係圖：八字工具一張卡、人生專題財運一個預設打開的摺疊。 |
| （加圖 2） | 看得懂 | 紫微 12 宮大字地圖（同 P6-1）。 |
| （加圖 3） | 空白畫面、看得懂 | 9 張 hairline 線條小圖：人生專題放在專題選單旁（96px，換專題就換圖，≤359px 不放）；第一次打開、塔羅還沒抽牌、還沒紀錄是「圖＋一句話」的橫排。滑到附近才載入，減少動態效果時靜止。 |
| （加圖 5） | — | 使用說明兩張 archify 圖解（docs/img），scripts/diagrams.mjs 重做。 |

## Files Changed
| File | Change Summary |
|------|---------------|
| js/ui/glossary-ui.js | 名詞白話改按鈕；放置規則（標題旁、卡片最下面、data-gloss-here）；只動屬於自己這張卡的元素 |
| js/ui/jump-nav.js（新） | 「跳到」標籤、回到頂端（往上滑才出現，24px 遲滯避免閃爍） |
| js/ui/shishen-chart.js（新） | 十神關係圖（純資料 shishenGraph 可在 Node 測試＋SVG） |
| js/views/destiny.js | 工具格、跳到、八字十神關係圖卡、紫微 12 宮大字地圖、工具選單卡不放名詞白話 |
| js/views/tool-topics.js | 財運的十神關係圖 |
| js/views/today.js、me.js | 跳到；分數卡名詞白話位置；生日表單不放名詞白話 |
| js/app.js | 掛上回到頂端 |
| js/ui/illustration.js、js/ui/illos/、vendor/hairline/、scripts/build-illos.mjs、scripts/illos/（新） | 線條插圖：載入器、9 張圖、引擎（MIT）、從技能格式產生 App 用的檔案 |
| js/views/tarot.js | 還沒抽牌的說明卡（換主題、牌陣時回到這個樣子） |
| css/tokens.css | 插圖的兩個次要線色 |
| css/app.css | 名詞白話按鈕、跳到、回到頂端、工具格、宮位地圖、十神關係圖、吉時表兩排、44pt、12px、頁尾留白 |
| sw.js、index.html | 新檔案加進離線快取與 modulepreload |
| scripts/copy-audit.mjs、ux-measure.mjs | 跟著名詞白話的新位置；量測用減少動態效果 |
| scripts/diagrams.mjs（新）、docs/diagrams、docs/img | 使用說明的圖解 |
| tests/e2e/app.spec.js、tests/shishen-chart.test.js | 新功能的 E2E 與單元測試 |

## Design Decisions
- **工具格和下拉選單並存**：下拉選單是已經熟悉的入口（E2E 和使用說明也用它），工具格解決「不知道有哪些工具」；
  選過一次就收起來，不再占第一屏。
- **回到頂端不常駐**：常駐的浮動按鈕實測會蓋住卡片右邊的字；學 iPhone Safari 工具列，往上滑（想回去）才出現。
- **「跳到」不做成黏在頂端**：黏住會再吃掉一排螢幕高度（iPhone 13 已有頁首和分頁列），回到頂端就能再用。
- **十神關係圖的喜忌也寫字**：綠框、紅框之外，方框裡寫「喜用」「忌神」「中性」（不只靠顏色）。
- **說明圖解（docs）維持橫的**：archify 的流程圖最窄 700px，改直排畫布還是 784px；手機上點圖放大，文字是主要閱讀路徑。
