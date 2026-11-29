# UI Audit — Diagnosis Report
Generated: 2026-11-29
Project: star（手機優先的星座／命理 PWA）
Stack: 純 HTML／CSS／JavaScript（ES modules，沒有框架）；設計 token 在 css/tokens.css；測試用 Playwright（E2E、design-qa）

## Summary
- **Total issues found:** 10 類（文案稽核另有逐張卡的清單）
- **Critical:** 2 | **High:** 2 | **Medium:** 3 | **Low:** 3

使用者回饋（2026-11-29，人生專題 → 財運的截圖）：「敘述都沒有講清楚，感覺在唸標題，反而還要看依據裡面才會講；
不止是這裡，把 App 都找出來。」——所以這次的診斷除了 ui-ux-pro-max 的 10 類規則，另外寫了 `scripts/copy-audit.mjs`：
用真的瀏覽器打開每一頁、每個命盤工具、每個人生專題（三個範例人物：有時間的男生、有時間的女生、不知道時間的長輩），
抓下每張卡的結論、小標、依據，找三種寫法：唸標題（A）、結論和依據重複（B）、術語沒白話（C）。

基準（改之前）：**315 張卡；A 3 處、B 48 處、C 121 張卡**；另外抓到一個真的 bug（見 P8-2）。

## Design System Recommendation
`search.py "astrology horoscope mobile app dark mystical" --design-system` 回的是「Hero＋Features＋CTA 的落地頁」、
淺色瑞士極簡風、藍橘配色、Google Fonts。**不採用**：這是一個已經上線的 App（不是落地頁），
深夜星空＋金色是既有的識別；另外載入外部字型會增加對外請求，違反專案「離線可用、不新增對外請求」的規則。
保留既有的 token（css/tokens.css），只改可讀性。

## Findings by Priority

### P1: Accessibility (CRITICAL)
| # | Rule | File | Line | Current | Required | Severity |
|---|------|------|------|---------|----------|----------|
| 1 | voiceover-sr／術語可理解（文案 C） | 全 App 121 張卡 | — | 結論、依據用「財星、喜用、化忌、三方四正…」沒有任何地方解釋 | 第一次出現就給白話；每張卡同一個位置有名詞說明 | HIGH |
| 2 | consistent-help | 全 App | — | 說明散在各卡不同位置（有的在摺疊、有的沒有） | 每張卡固定位置的「看不懂的名詞」 | MEDIUM |

已通過（design-qa 134 張快照 CLEAN）：文字對比 4.5:1、鍵盤焦點看得到且走得到、焦點不被固定列擋住；
`prefers-reduced-motion` 全域處理（css/app.css:1191）；頁首有 h1；底部分頁有 `aria-current`。

### P2: Touch & Interaction (CRITICAL)
| # | Rule | File | Line | Current | Required | Severity |
|---|------|------|------|---------|----------|----------|
| 1 | press-feedback | css/app.css | 207、324、943、1027 | 只有 .btn、.sign-btn、.palm-opt、.tc-btn 有按下的回饋；摺疊標題、分段選項、分頁列沒有 | 所有可點的東西按下去都有立即的變化 | MEDIUM |
| 2 | tap-delay（double-tap zoom） | css/app.css | — | 沒有 `touch-action: manipulation` | 按鈕、摺疊標題、選項加上，快速連點不會放大畫面 | MEDIUM |

已通過：觸控大小（design-qa 量過，摺疊標題 44px 高）、間距。

### P3: Performance (HIGH)
沒有新問題：工具都是用到才載入（dynamic import）、service worker 快取、modulepreload 清單由 scripts/gen-preload.mjs 產生；
圖片只有使用者自己的牌圖和掌紋照片（不放在網站裡）。

### P4: Style Selection (HIGH)
| # | Rule | File | Line | Current | Required | Severity |
|---|------|------|------|---------|----------|----------|
| 1 | no-emoji-icons | js/views/destiny.js、multi-picker.js、tool-family.js、ui/compass-live.js、ui/tarot-ritual.js | — | ✓ ✕ ★ ↔ 當文字符號用在句子裡（不是當結構性的圖示） | 結構性圖示用 SVG（已經是） | LOW |

### P5: Layout & Responsive (HIGH)
已通過：viewport 沒有禁止縮放、320px 寬沒有水平捲動（E2E 與 design-qa 都量）、安全區域（--safe-t／--safe-b）。

### P6: Typography & Color (MEDIUM)
| # | Rule | File | Line | Current | Required | Severity |
|---|------|------|------|---------|----------|----------|
| 1 | readable-font-size | css/app.css | 545、547、690、693、698、731 | 紫微命盤格子、瑪雅表格的小標籤 10px | 圖表標籤最少 11px（內文本來就 15～16px） | MEDIUM |
| 2 | color-semantic | js/views、js/ui | — | SVG 圖表裡有 59 個寫死的色碼 | 只有深色主題，影響小；之後做淺色主題再換成 token | LOW |

### P7: Animation (MEDIUM)
已通過：全域 reduced-motion；動畫只用 transform／opacity；有「顯示與動畫」設定可以調弱。

### P8: Forms & Feedback (MEDIUM)
| # | Rule | File | Line | Current | Required | Severity |
|---|------|------|------|---------|----------|----------|
| 1 | 結論沒有原因、和依據重複（文案 A、B） | js/core 的老師解盤：topics、synthesis、master-texts（今日、時運、時間軸、八字、紫微、生命靈數）、maya-master、couple、jobs | — | 斷語把依據的標籤串成一段（「接不接得住：財星是喜用」），依據再講一次；原因要到依據裡才看得到。48 處重複、3 處唸標題 | 斷語一句話；重點逐點寫「結論＋為什麼（白話的證據）＋怎麼做」；依據只放怎麼算的細節 | CRITICAL |
| 2 | 壞掉的字 | js/core/synthesis.js | — | 不知道出生時間的人，綜合解讀出現「2026 年undefined。」 | 修掉，並加單元測試 | CRITICAL |

### P9: Navigation Patterns (HIGH)
| # | Rule | File | Line | Current | Required | Severity |
|---|------|------|------|---------|----------|----------|
| 1 | deep-linking／back-behavior | js/app.js | — | 分頁不寫進網址 | 加到 iPhone 主畫面後沒有上一頁按鈕，影響小；之後要分享特定頁面再做 | LOW |

### P10: Charts & Data (LOW)
已通過：五行圖、羅盤、時運圖都有 aria-label 文字摘要（E2E 檢查）；好壞同時用文字標示，不只靠顏色。

## Files Scanned
- index.html、css/tokens.css、css/app.css
- js/app.js、js/ui/*.js（master.js、dom.js、motion.js…）
- js/views/*.js（today、fortune、destiny、tool-*、oracle、match、me…）
- js/core 的文案產生器：topics.js、synthesis.js、master-texts.js、maya-master.js、couple.js、jobs.js
- 真瀏覽器：scripts/copy-audit.mjs（315 張卡）、scripts/design-qa.cjs（134 張快照）
