---
paths:
  - js/core/age.js
  - js/core/*-texts.js
  - js/core/*-master.js
  - js/core/*-life.js
  - js/core/topics.js
  - js/core/synthesis.js
  - js/core/reading.js
  - js/core/geju.js
  - js/core/family.js
  - js/core/fengshui.js
  - js/core/*-story.js
  - js/core/ziwei*.js
  - js/core/warning-focus.js
  - js/core/sky-day.js
  - js/core/natal-transits.js
  - js/core/cross-analysis.js
  - js/core/career.js
  - js/core/jobs.js
  - js/core/emerging.js
  - js/core/blood.js
  - js/core/people-need.js
  - js/core/reminders.js
  - js/core/couple.js
  - js/core/overview.js
  - js/core/report.js
  - js/views/match.js
  - js/views/destiny.js
  - js/views/lotto.js
  - js/views/tool-*.js
  - js/views/career-of.js
  - js/views/person-card.js
  - js/views/today-process.js
  - tests/helpers/tot.js
---
# 照年紀講：四段年紀、學齡前

## 怎麼分
- `js/core/age.js` 的 `lifeAt(出生年, 哪一年)`：`tot` 未滿 6 歲、`young` 6～17 歲、`work` 18～59 歲、`old` 60 歲以上。逐年的文字用那一年的年紀。
- 「未滿 18 歲」的判斷用 `isKid(life)`，不要直接比 `'young'`（學齡前會漏掉）。
- 有 `young` 的文字表都用 `withTot({...})` 包起來，學齡前的字寫在同一張表的 `tot:`，只寫要換的，其他沿用 `young`。
  查表寫法是 `表[life] || 表.work`，漏包一張，學齡前的孩子就會默默變回大人的講法（談薪水、簽約）。
- 只換講法，不換判斷（等級、年份、方位、哪顆星）。6 歲以上的字不要順手改。

## 學齡前怎麼寫
1. 講給照顧的大人聽，動作的人是爸媽、大人、家人；不叫孩子自己去問、去存、去練。用名字或「孩子」，不寫他或她。
2. 用字要對 10 個月和 5 歲都成立：寫「看好」「抱好、牽好」，不寫「上幼兒園」「跑一跑」。
3. 內容是作息、吃飽睡飽、多抱多陪說話、念故事、安全、行程排鬆、新環境先帶去看過、大人講好同一套規矩、壓歲錢爸媽先存。
4. 不寫功課、作業、考試、成績、同學、學校、零用錢、上台、比賽、才藝、社團、報名。「將來適合的工作」「長大後的財運」可以留，做法改成大人現在能做的。
5. 有危險或要看月齡的不寫：餵水、曬太陽、碰水邊、小東西、植物、魚缸；一歲前床上不放枕頭、棉被、玩偶。出處在 `docs/DECISIONS.md`「學齡前的安全說法」。
   不寫病名、發展快慢，不叫人挑時辰看醫生、打疫苗。
6. 同一件事全 App 一個叫法：「學新東西」（不寫學新本事）、「最要大人陪的」（大人的圖卡是「最大的功課」）。

## 守著的測試
- `tests/tot-tables.test.js`：直接讀每一張表，學齡前那一份逐句檢查，不管畫面上看不看得到。
- `tests/tot.test.js`：36 位虛構的孩子，看各頁最後顯示的字。用字規則在 `tests/helpers/tot.js`（`totBad`）。
- 一位孩子走畫面不夠：命盤不同會走到不同的句子，有沒有填資料（想看的工作、沒填時間）也不同。新加的句子要在 `tot.test.js` 用多位虛構的孩子走真的呼叫端。
- 改了一句斷語，連「誰會在前面加字」一起看：圖卡、報告會加「長大後：」，斷語自己也寫了就變成講兩次。
- 新的表沒包 `withTot` 也會紅。真的不會顯示給學齡前看的，加進 `tot-tables.test.js` 的 `NOT_SHOWN` 並寫原因。

## 配對
有人未滿 18 歲就整個不算，只說原因和去處（`js/core/couple.js` 的 `minorNote`）：合盤的分數和句子是寫給情侶看的。
