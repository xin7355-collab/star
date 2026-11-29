# UI Audit — Redesign Report
Generated: 2026-11-29

## Aesthetic Direction
- **Tone:** 保留既有的「深夜星空＋金色」，把力氣放在**讀得懂**：每一點的原因就寫在結論底下，名詞白話固定在同一個位置。
- **Rationale:** 這是已經上線、使用者每天在 iPhone 上看的 App，問題不是不好看，是「看了還是不懂」（使用者原話：
  「感覺在唸標題，反而還要看依據裡面才會講」）。design-taste-frontend 的大膽美術方向是給網站用的
  （它自己寫明 Not for dashboards or app screens），ui-ux-pro-max 推薦的落地頁、淺色、外部字型也不適合；
  專案規則（不新增對外請求、離線可用、token 在 css/tokens.css）優先。

## Issues Addressed
| Diagnosis # | Rule | Action Taken |
|-------------|------|-------------|
| P8-1 | 結論沒有原因、和依據重複 | masterCard 加「重點：為什麼、怎麼做」：每一點＝結論（粗體）＋為什麼（白話的證據，術語第一次出現就括號解釋）＋怎麼做；斷語只留一句；依據改成「細節：怎麼看出來的」收起來。改了全部的老師解盤：人生專題六個、綜合解讀、配對、工作總評、瑪雅三張、八字、紫微、生命靈數、今日、時運、人生時間軸。 |
| P8-1 | 唸標題 | 綜合解讀的「盲點」：完整說法放進標題，底下只列做法（以前第一步就是把標題再說一次）。 |
| P8-2 | 壞掉的字 | 綜合解讀今年的判斷補上第四種結果（訊號都不明顯 calm）的文字；不知道出生時間的人不再出現「2026 年undefined」。 |
| P1-1 | 術語可理解 | js/core/glossary.js（130 個術語的白話）＋js/ui/glossary-ui.js：每張卡自動在標題下面列「看不懂的名詞？點開看白話」。 |
| P1-2 | consistent-help | 名詞白話每張卡都在同一個位置（標題正下方），預設收起來。 |
| P2-1 | press-feedback | 摺疊標題、分段選項、分頁列、熱度圖的日子、工作搜尋結果、刪除鈕按下去變透明（不動版面）。 |
| P2-2 | tap-delay | 上面這些和按鈕加 `touch-action: manipulation`，快速連點不會把畫面放大。 |
| P6-1 | readable-font-size | 紫微格子的身宮／命宮標籤、大限年齡、四化標籤、時辰小字 10px → 11px。 |

## Files Changed
| File | Change Summary |
|------|---------------|
| js/ui/master.js | 新增 points（結論＋為什麼＋怎麼做）；有重點時依據收成細節，可用呼叫端的標題 |
| js/ui/glossary-ui.js、js/core/glossary.js | 每張卡自動列名詞白話 |
| js/app.js | 開 App 時開始盯著每張卡 |
| css/app.css | 重點卡片、名詞白話、按下回饋、touch-action、11px |
| js/core/topics.js、topics-texts.js | 人生專題六個主題改逐點 |
| js/core/synthesis.js、synthesis-texts.js | 綜合解讀改逐點；calm 的文字；盲點標題 |
| js/core/couple.js、jobs.js | 配對、工作總評改逐點 |
| js/core/maya-master.js、maya-texts.js | 瑪雅三張改逐點 |
| js/core/master-texts.js、fortune-weights.js、fortune.js | 今日、時運、時間軸、八字、紫微、生命靈數改逐點；時運的權重表抽出來共用 |
| js/views/*.js | 呼叫端傳 points；拿掉用不到的標題參數 |
| scripts/copy-audit.mjs、copy-rules.mjs | 全 App 文案稽核（真瀏覽器） |
| tests/helpers/copy-lint.js、各單元測試 | 每個老師解盤都檢查文案規則 |

## Design Decisions
- **為什麼不把術語做成點一下就跳出說明**：要把文字拆成一段一段的按鈕，畫面上會多出上百個可以 Tab 到的東西
  （鍵盤和讀螢幕的人很難用），E2E 也很難維持；固定位置的名詞白話一張卡只多一個摺疊。
- **名詞白話不寫個數**：一張卡二十幾個名詞時「25 個」看起來嚇人。
- **編號圈的顏色是好壞**：但結論的文字本身就講得出好壞，不只靠顏色（color-not-only）。
